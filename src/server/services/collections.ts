import { db } from "@/server/db";
import type { CollectionView, MenuCollection } from "../../../types/index";

export async function listCollectionSlugs(): Promise<string[]> {
  const rows = await db.collection.findMany({ select: { slug: true } });
  return rows.map((r) => r.slug);
}

export async function getCollectionBySlug(slug: string): Promise<CollectionView | null> {
  const row = await db.collection.findUnique({ where: { slug } });
  return row ? { slug: row.slug, title: row.title, texto: row.description } : null;
}

/**
 * Coleções do menu "Coleções" do site, na ordem definida no painel. Se o banco falhar,
 * devolve lista vazia: o menu fica sem coleções, mas nenhuma página (nem a de erro) cai.
 */
export async function listMenuCollections(): Promise<MenuCollection[]> {
  try {
    const rows = await db.collection.findMany({
      where: { inMenu: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { slug: true, title: true, menuLabel: true },
    });
    return rows.map((r) => ({ slug: r.slug, label: r.menuLabel?.trim() || r.title }));
  } catch {
    console.error("[menu] não foi possível ler as coleções");
    return [];
  }
}
