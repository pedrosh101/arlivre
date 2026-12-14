import { NextResponse } from "next/server";
import { getAdmin } from "@/server/auth/session";
import { ImageStoreError, isConfigured, uploadImage } from "@/server/images/cloudinary";
import { ImageRejectedError, MAX_UPLOAD_BYTES, processImage } from "@/server/images/process";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };
const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: noStore });

/** Aceita só requisições feitas pelo próprio site (defesa extra contra CSRF). */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  // 1) Quem é? A checagem vale em toda chamada, não só no proxy.
  const admin = await getAdmin();
  if (!admin) return json({ error: "Sessão expirada. Entre de novo." }, 401);
  if (!sameOrigin(req)) return json({ error: "Origem não permitida." }, 403);

  if (!isConfigured()) {
    return json({ error: "O Cloudinary não está configurado no servidor." }, 503);
  }

  // 2) Tamanho: recusa antes de ler o corpo inteiro quando o cabeçalho já entrega.
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_UPLOAD_BYTES + 64 * 1024) {
    return json({ error: "A imagem é grande demais (máximo de 4 MB)." }, 413);
  }

  let file: FormDataEntryValue | null;
  try {
    file = (await req.formData()).get("file");
  } catch {
    return json({ error: "Envio inválido." }, 400);
  }
  if (!(file instanceof File)) return json({ error: "Nenhum arquivo enviado." }, 400);
  if (file.size > MAX_UPLOAD_BYTES) {
    return json({ error: "A imagem é grande demais (máximo de 4 MB)." }, 413);
  }

  try {
    const processed = await processImage(Buffer.from(await file.arrayBuffer()));
    const stored = await uploadImage(processed.buffer);
    return json({
      url: stored.url,
      publicId: stored.publicId,
      width: stored.width,
      height: stored.height,
      bytes: stored.bytes,
    });
  } catch (err) {
    if (err instanceof ImageRejectedError) return json({ error: err.message }, 400);
    if (err instanceof ImageStoreError) return json({ error: err.message }, err.code === "not_configured" ? 503 : 502);
    console.error("[upload] erro inesperado");
    return json({ error: "Erro inesperado ao enviar a imagem." }, 500);
  }
}
