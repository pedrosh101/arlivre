import { z } from "zod";

/** Campo de texto opcional: "" vira undefined. */
export const emptyToUndefined = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

/** Checkbox de formulário: "on" / "true" / true => true. */
export const checkbox = z.preprocess(
  (v) => v === true || v === "on" || v === "true",
  z.boolean(),
);

/** Imagem: caminho do site (/img/x.jpg) ou URL https. */
export const imageRef = z
  .string()
  .trim()
  .min(1, "Informe a imagem")
  .refine(
    (v) => /^\/(?!\/)/.test(v) || /^https:\/\//.test(v), // "//outro-site" não vale
    "Use um caminho como /img/capa.jpg ou uma URL https",
  );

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
