import { z } from "zod";
import { checkbox, emptyToUndefined, imageRef, optionalImageRef, optionalUrl } from "./common";

export const ARTICLE_TEXT_MAX = 20_000;
export const ARTICLE_SECTIONS_MAX = 60;

/** Cada seção tem texto, imagem (com legenda opcional) ou os dois. */
export const articleSectionSchema = z
  .object({
    texto: z.string().trim().max(ARTICLE_TEXT_MAX, "Texto da seção muito longo").default(""),
    img: optionalImageRef,
    legenda: z.preprocess(
      emptyToUndefined,
      z.string().trim().max(500, "Legenda muito longa (máximo de 500 caracteres)").optional(),
    ),
  })
  .refine((s) => s.texto !== "" || Boolean(s.img), {
    message: "Cada seção precisa de texto ou de uma imagem",
    path: ["texto"],
  });

export const articleSchema = z.object({
  title: z.string().trim().min(1, "Informe o título").max(200),
  subtitle: z.preprocess(emptyToUndefined, z.string().trim().max(300).optional()),
  authorName: z.preprocess(emptyToUndefined, z.string().trim().max(120).optional()),
  sections: z
    .array(articleSectionSchema)
    .min(1, "Escreva ao menos uma seção")
    .max(ARTICLE_SECTIONS_MAX, `Muitas seções (máximo de ${ARTICLE_SECTIONS_MAX})`),
  closingText: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(10_000, "Texto final muito longo (máximo de 10.000 caracteres)").optional(),
  ),
  externalUrl: optionalUrl,
  inMagazine: checkbox.default(false),
  thumbnail: imageRef,
  published: checkbox.default(true),
});

export type ArticleInput = z.infer<typeof articleSchema>;
