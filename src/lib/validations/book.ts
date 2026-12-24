import { z } from "zod";
import { checkbox, imageRef, INT4_MAX, optionalInt, optionalUrl } from "./common";

export const bookAuthorSchema = z.object({
  authorId: z.coerce.number().int().positive().max(INT4_MAX),
  role: z.enum(["AUTHOR", "ORGANIZER"]).default("AUTHOR"),
});

export const bookSchema = z.object({
  title: z.string().trim().min(1, "Informe o título").max(200),
  description: z.string().trim().min(1, "Informe a descrição").max(10000),
  year: z.coerce
    .number()
    .int()
    .min(1400, "Ano inválido")
    .max(new Date().getFullYear() + 1, "Ano inválido"),
  pages: optionalInt(5000),
  priceCents: optionalInt(10_000_000),
  coverImage: imageRef,
  buyUrl: optionalUrl,
  whatsappUrl: optionalUrl,
  soldOut: checkbox.default(false),
  published: checkbox.default(true),
  collectionId: z.coerce.number().int().positive("Escolha uma coleção").max(INT4_MAX),
  authors: z
    .array(bookAuthorSchema)
    .min(1, "Selecione ao menos um autor")
    .max(30, "Autores demais (máximo de 30)")
    .refine(
      (list) => new Set(list.map((a) => a.authorId)).size === list.length,
      "O mesmo autor foi escolhido mais de uma vez",
    ),
});

export type BookInput = z.infer<typeof bookSchema>;
