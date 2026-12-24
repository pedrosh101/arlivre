import { db } from "@/server/db";
import type { AuthorInfo } from "../../../types/index";

/** Autores em destaque, no formato usado pela página "Autores". */
export async function getFeaturedAuthorInfo(): Promise<AuthorInfo> {
  const rows = await db.author.findMany({
    where: { featured: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return Object.fromEntries(
    rows.map((a) => [a.name, { name: a.name, text: a.bio ?? "", image: a.photo ?? "" }]),
  );
}
