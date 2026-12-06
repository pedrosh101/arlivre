import { db } from "@/server/db";
import type { CollectionView } from "../../../types/index";

export async function listCollectionSlugs(): Promise<string[]> {
  const rows = await db.collection.findMany({ select: { slug: true } });
  return rows.map((r) => r.slug);
}

export async function getCollectionBySlug(slug: string): Promise<CollectionView | null> {
  const row = await db.collection.findUnique({ where: { slug } });
  return row ? { slug: row.slug, title: row.title, texto: row.description } : null;
}
