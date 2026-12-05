import { z } from "zod";

export const collectionSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1, "Informe o endereço")
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use só letras minúsculas, números e hífens"),
  title: z.string().trim().min(1, "Informe o título").max(120),
  description: z.string().trim().min(1, "Informe a descrição").max(5000),
  sortOrder: z.coerce.number().int().default(0),
});

export type CollectionInput = z.infer<typeof collectionSchema>;
