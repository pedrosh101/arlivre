import { z } from "zod";
import { checkbox, emptyToUndefined, SORT_ORDER_LIMIT } from "./common";

export const collectionSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1, "Informe o endereço")
    .max(80, "Endereço muito longo (máximo de 80 caracteres)")
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use só letras minúsculas, números e hífens"),
  title: z.string().trim().min(1, "Informe o título").max(120),
  description: z.string().trim().min(1, "Informe a descrição").max(5000),
  sortOrder: z.coerce.number().int().min(-SORT_ORDER_LIMIT).max(SORT_ORDER_LIMIT).default(0),
  menuLabel: z.preprocess(emptyToUndefined, z.string().trim().max(120).optional()),
  inMenu: checkbox.default(true),
});

/** No painel o endereço (slug) é gerado a partir do título, então não vem do formulário. */
export const collectionFormSchema = collectionSchema.omit({ slug: true });
export type CollectionFormInput = z.infer<typeof collectionFormSchema>;

export type CollectionInput = z.infer<typeof collectionSchema>;
