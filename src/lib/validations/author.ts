import { z } from "zod";
import { checkbox, emptyToUndefined, optionalImageRef, SORT_ORDER_LIMIT } from "./common";

export const authorSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome").max(120),
  bio: z.preprocess(emptyToUndefined, z.string().trim().max(5000).optional()),
  photo: optionalImageRef,
  featured: checkbox.default(false),
  sortOrder: z.coerce.number().int().min(-SORT_ORDER_LIMIT).max(SORT_ORDER_LIMIT).default(0),
});

export type AuthorInput = z.infer<typeof authorSchema>;
