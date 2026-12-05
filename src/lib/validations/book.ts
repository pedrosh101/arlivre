import { z } from "zod";
import { checkbox, imageRef, optionalInt, optionalUrl } from "./common";

export const bookAuthorSchema = z.object({
  authorId: z.coerce.number().int().positive(),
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
  collectionId: z.coerce.number().int().positive("Escolha uma coleção"),
  authors: z.array(bookAuthorSchema).min(1, "Selecione ao menos um autor"),
});

export type BookInput = z.infer<typeof bookSchema>;
