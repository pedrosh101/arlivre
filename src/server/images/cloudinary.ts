import { randomUUID } from "node:crypto";
import type { UploadApiResponse } from "cloudinary";
import { env } from "@/env";
import { parseCloudinaryUrl, type CloudinaryCredentials } from "./cloudinary-url";

/** Pasta das imagens do site dentro da conta do Cloudinary. */
export const FOLDER = "arlivre";

/** Erro "limpo": só tem uma mensagem em português, nunca chaves nem segredos. */
export class ImageStoreError extends Error {
  constructor(
    message: string,
    readonly code: "not_configured" | "unavailable" | "not_found" | "invalid",
  ) {
    super(message);
    this.name = "ImageStoreError";
  }
}

function credentials(): CloudinaryCredentials {
  const raw = env.CLOUDINARY_URL;
  if (!raw) {
    throw new ImageStoreError("O Cloudinary não está configurado (falta CLOUDINARY_URL no .env).", "not_configured");
  }
  const parsed = parseCloudinaryUrl(raw);
  if (!parsed.ok) {
    // A mensagem diz o que corrigir, sem repetir o valor (ele contém o segredo).
    throw new ImageStoreError(`CLOUDINARY_URL no .env está inválida: ${parsed.problem}.`, "not_configured");
  }
  return parsed.credentials;
}

/** Nome da conta, ou null se não estiver configurado ou estiver inválido. */
export function getCloudName(): string | null {
  const raw = env.CLOUDINARY_URL;
  if (!raw) return null;
  const parsed = parseCloudinaryUrl(raw);
  return parsed.ok ? parsed.credentials.cloudName : null;
}

export function isConfigured(): boolean {
  return Boolean(env.CLOUDINARY_URL);
}

/**
 * O SDK é importado só aqui, depois que o nosso parser aprovou CLOUDINARY_URL: ao ser
 * carregado ele mesmo lê essa variável e LANÇA erro se ela estiver malformada, o que
 * derrubaria qualquer tela que importasse este arquivo.
 */
async function client() {
  const c = credentials();
  const { v2: cloudinary } = await import("cloudinary");
  cloudinary.config({
    cloud_name: c.cloudName,
    api_key: c.apiKey,
    api_secret: c.apiSecret,
    secure: true,
    // Só para os testes (servidor falso); ignorado em produção.
    ...(process.env.NODE_ENV !== "production" && process.env.CLOUDINARY_TEST_PREFIX
      ? { upload_prefix: process.env.CLOUDINARY_TEST_PREFIX }
      : {}),
  });
  return cloudinary;
}

/**
 * O SDK do Cloudinary lança erros que podem carregar a URL da API (com chave:segredo)
 * e a requisição inteira. Tudo que vem dele passa por aqui: no log vai apenas o status
 * HTTP, e para quem chamou vai uma mensagem genérica.
 */
function normalize(err: unknown, action: string): ImageStoreError {
  if (err instanceof ImageStoreError) return err;
  const status =
    typeof err === "object" && err !== null && "http_code" in err
      ? Number((err as { http_code: unknown }).http_code)
      : undefined;
  console.error(`[cloudinary] falha ao ${action}${status ? ` (HTTP ${status})` : ""}`);
  if (status === 404) return new ImageStoreError("Imagem não encontrada no Cloudinary.", "not_found");
  if (status === 401 || status === 403) {
    return new ImageStoreError("O Cloudinary recusou as credenciais. Confira CLOUDINARY_URL.", "unavailable");
  }
  return new ImageStoreError("Não foi possível falar com o Cloudinary agora. Tente de novo.", "unavailable");
}

export type StoredImage = {
  publicId: string;
  url: string;
  width: number;
  height: number;
  bytes: number;
  createdAt: string;
};

function toStored(r: {
  public_id: string;
  secure_url: string;
  width: number;
  height: number;
  bytes: number;
  created_at: string;
}): StoredImage {
  return {
    publicId: r.public_id,
    url: r.secure_url,
    width: r.width,
    height: r.height,
    bytes: r.bytes,
    createdAt: r.created_at,
  };
}

/** Envia uma imagem já processada (WebP). O nome é aleatório: não vaza o nome do arquivo original. */
export async function uploadImage(buffer: Buffer): Promise<StoredImage> {
  try {
    const sdk = await client();
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = sdk.uploader.upload_stream(
        {
          folder: FOLDER,
          public_id: randomUUID(),
          resource_type: "image",
          overwrite: false,
          unique_filename: false,
        },
        (error, res) => (error || !res ? reject(error ?? new Error("sem resposta")) : resolve(res)),
      );
      stream.on("error", reject);
      stream.end(buffer);
    });
    return toStored(result);
  } catch (err) {
    throw normalize(err, "enviar imagem");
  }
}

export type ImagePage = { images: StoredImage[]; nextCursor?: string };

/** Lista as imagens da pasta do site, as mais novas primeiro. */
export async function listImages(cursor?: string): Promise<ImagePage> {
  try {
    const res = await (await client()).api.resources({
      type: "upload",
      resource_type: "image",
      prefix: `${FOLDER}/`,
      max_results: 30,
      direction: "desc",
      ...(cursor ? { next_cursor: cursor } : {}),
    });
    return { images: (res.resources as Parameters<typeof toStored>[0][]).map(toStored), nextCursor: res.next_cursor };
  } catch (err) {
    throw normalize(err, "listar imagens");
  }
}

/** Só apaga imagens da pasta do site; qualquer outro nome é recusado. */
export async function deleteImage(publicId: string): Promise<void> {
  if (!publicId.startsWith(`${FOLDER}/`) || publicId.includes("..")) {
    throw new ImageStoreError("Imagem inválida.", "invalid");
  }
  try {
    const res = await (await client()).uploader.destroy(publicId, { resource_type: "image", invalidate: true });
    if (res.result === "not found") throw new ImageStoreError("Imagem não encontrada no Cloudinary.", "not_found");
    if (res.result !== "ok") throw new Error("resposta inesperada");
  } catch (err) {
    throw normalize(err, "apagar imagem");
  }
}

/**
 * Extrai o publicId de uma URL do Cloudinary DESTA conta (null para qualquer outra
 * coisa: caminho local /img/x.jpg, outra conta, outro site).
 * https://res.cloudinary.com/<conta>/image/upload/v123/arlivre/abc.webp => "arlivre/abc"
 */
export function publicIdFromUrl(url: string, cloudName = getCloudName()): string | null {
  if (!cloudName) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.hostname !== "res.cloudinary.com") return null;
  const m = /^\/([^/]+)\/image\/upload\/(?:[^/]+\/)*?(?:v\d+\/)?((?:arlivre)\/[^/]+?)(?:\.[A-Za-z0-9]+)?$/.exec(u.pathname);
  if (!m || m[1] !== cloudName) return null;
  return decodeURIComponent(m[2]);
}

/** Versão da URL com redução, para miniaturas do painel. */
export function thumbUrl(url: string, width = 320): string {
  return url.replace("/image/upload/", `/image/upload/c_limit,w_${width},f_auto,q_auto/`);
}
