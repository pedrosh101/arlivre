import type { MetadataRoute } from "next";
import { env } from "@/env";
import { buildSitemap, siteOrigin } from "@/lib/site";
import { listPublishedArticleSlugs } from "@/server/services/articles";
import { listPublishedBookSlugs } from "@/server/services/books";
import { listCollectionSlugs } from "@/server/services/collections";

// Atualiza de hora em hora, igual às páginas do site.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin(env.NEXTAUTH_URL);
  if (!origin) return [];
  const [books, articles, collections] = await Promise.all([
    listPublishedBookSlugs(),
    listPublishedArticleSlugs(),
    listCollectionSlugs(),
  ]);
  return buildSitemap(origin, { books, articles, collections });
}
