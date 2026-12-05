import { z } from "zod";
import { checkbox, emptyToUndefined, imageRef, optionalImageRef, optionalUrl } from "./common";

/** Cada seção tem texto, imagem (com legenda opcional) ou os dois. */
export const articleSectionSchema = z
  .object({
    texto: z.string().trim().default(""),
    img: optionalImageRef,
    legenda: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  })
  .refine((s) => s.texto !== "" || Boolean(s.img), {
    message: "Cada seção precisa de texto ou de uma imagem",
    path: ["texto"],
  });

export const articleSchema = z.object({
  title: z.string().trim().min(1, "Informe o título").max(200),
  subtitle: z.preprocess(emptyToUndefined, z.string().trim().max(300).optional()),
  authorName: z.preprocess(emptyToUndefined, z.string().trim().max(120).optional()),
  sections: z.array(articleSectionSchema).min(1, "Escreva ao menos uma seção"),
  closingText: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  externalUrl: optionalUrl,
  inMagazine: checkbox.default(false),
  thumbnail: imageRef,
  published: checkbox.default(true),
});

export type ArticleInput = z.infer<typeof articleSchema>;
