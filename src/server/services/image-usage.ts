import { db } from "@/server/db";
import { publicIdFromUrl } from "@/server/images/cloudinary";

type Section = { img?: unknown };

/**
 * IDs (no Cloudinary) de todas as imagens que o site usa agora: capas, fotos de
 * autores, miniaturas de notícias e imagens dentro das seções das notícias.
 * Inclui itens escondidos (published = false): eles voltam ao ar um dia.
 */
export async function getUsedImagePublicIds(): Promise<Set<string>> {
  const [books, authors, articles] = await Promise.all([
    db.book.findMany({ select: { coverImage: true } }),
    db.author.findMany({ select: { photo: true } }),
    db.article.findMany({ select: { thumbnail: true, sections: true } }),
  ]);

  const urls: string[] = [];
  for (const b of books) urls.push(b.coverImage);
  for (const a of authors) if (a.photo) urls.push(a.photo);
  for (const a of articles) {
    urls.push(a.thumbnail);
    if (Array.isArray(a.sections)) {
      for (const s of a.sections as Section[]) {
        if (s && typeof s.img === "string") urls.push(s.img);
      }
    }
  }

  const ids = new Set<string>();
  for (const u of urls) {
    const id = publicIdFromUrl(u);
    if (id) ids.add(id);
  }
  return ids;
}

export async function isImageInUse(publicId: string): Promise<boolean> {
  return (await getUsedImagePublicIds()).has(publicId);
}
