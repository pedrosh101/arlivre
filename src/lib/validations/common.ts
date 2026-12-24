import { z } from "zod";

/** Campo de texto opcional: "" vira undefined. */
export const emptyToUndefined = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

/** Checkbox de formulário: "on" / "true" / true => true. */
export const checkbox = z.preprocess(
  (v) => v === true || v === "on" || v === "true",
  z.boolean(),
);

/**
 * Imagem: só dois formatos são aceitos.
 *  1. caminho do próprio site, como /img/capa.jpg (nunca "//outro-site");
 *  2. imagem enviada pelo painel, em https://res.cloudinary.com/.../image/upload/...
 * Por quê: o endereço da imagem é guardado no banco e depois vira <img src>. Se aceitasse
 * qualquer host, um erro de digitação (ou um cadastro malicioso) poderia carregar imagens
 * de sites que não controlamos, e a CSP do site só libera as origens conhecidas.
 */
export const IMAGE_REF_MAX = 500;

export function isAllowedImageRef(v: string): boolean {
  if (v.length > IMAGE_REF_MAX) return false;
  // Caminho local: começa com uma barra só e não tem "\\", espaço ou caractere de controle.
  if (/^\/(?!\/)/.test(v)) return !/[\\\s\u0000-\u001f]/.test(v) && !v.includes("..");
  try {
    const u = new URL(v);
    return (
      u.protocol === "https:" &&
      u.hostname === "res.cloudinary.com" && // hostname exato: "res.cloudinary.com.evil.com" não passa
      u.port === "" &&
      u.username === "" &&
      u.password === "" &&
      u.pathname.includes("/image/upload/")
    );
  } catch {
    return false;
  }
}

export const imageRef = z
  .string()
  .trim()
  .min(1, "Informe a imagem")
  .max(IMAGE_REF_MAX, "Endereço da imagem muito longo")
  .refine(
    isAllowedImageRef,
    "Use uma imagem enviada pelo painel ou um caminho como /img/capa.jpg",
  );

/** Número inteiro que cabe no int4 do Postgres (o Prisma devolve erro 500 se passar disso). */
export const INT4_MAX = 2_147_483_647;

/** Ordem de exibição: um limite folgado, bem abaixo do int4. */
export const SORT_ORDER_LIMIT = 100_000;

export const optionalImageRef = z.preprocess(emptyToUndefined, imageRef.optional());

/**
 * Link opcional (comprar, WhatsApp, notícia). Só aceita http e https.
 * Por quê: z.url() sozinho aceita "javascript:..." e "data:...", que viram
 * código executável se forem parar num href (XSS armazenado).
 */
export const optionalUrl = z.preprocess(
  emptyToUndefined,
  z
    .httpUrl({ error: "Link inválido. Use um endereço que comece com http:// ou https://" })
    .max(2000, "Link muito longo")
    .optional(),
);

export const optionalInt = (max: number) =>
  z.preprocess(emptyToUndefined, z.coerce.number().int().positive().max(max).optional());
