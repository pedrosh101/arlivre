import Link from "next/link";
import { requireAdmin } from "@/server/auth/session";
import { ImageStoreError, isConfigured, listImages, thumbUrl, type ImagePage } from "@/server/images/cloudinary";
import { getUsedImagePublicIds } from "@/server/services/image-usage";
import DeleteImageButton from "./delete-button";
import LibraryUploader from "./library-uploader";

export const metadata = { title: "Imagens · Painel · Ar Livre" };
export const dynamic = "force-dynamic";

export default async function ImagesPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  await requireAdmin();
  const { c } = await searchParams;

  if (!isConfigured()) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl">Imagens</h1>
        <p role="alert" className="text-clr1">
          O Cloudinary ainda não foi configurado: falta a variável CLOUDINARY_URL no servidor.
        </p>
      </div>
    );
  }

  let page: ImagePage = { images: [] };
  let loadError: string | null = null;
  try {
    page = await listImages(typeof c === "string" && c.length < 200 ? c : undefined);
  } catch (err) {
    loadError = err instanceof ImageStoreError ? err.message : "Não foi possível carregar as imagens.";
  }
  const used = await getUsedImagePublicIds();

  return (
    <div className="space-y-8">
      <h1 className="text-3xl">Imagens</h1>
      <LibraryUploader />

      {loadError && (
        <p role="alert" className="text-clr1">
          {loadError}
        </p>
      )}

      {!loadError && page.images.length === 0 && <p className="text-white/70">Nenhuma imagem enviada ainda.</p>}

      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {page.images.map((img) => {
          const inUse = used.has(img.publicId);
          return (
            <li key={img.publicId} className="space-y-2 rounded-sm border border-white/10 bg-white/5 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- miniatura já reduzida pelo Cloudinary */}
              <img
                src={thumbUrl(img.url)}
                alt=""
                width={img.width}
                height={img.height}
                loading="lazy"
                className="h-36 w-full object-contain"
              />
              <p className="text-xs text-white/60">
                {img.width}×{img.height} · {Math.max(1, Math.round(img.bytes / 1024))} KB
              </p>
              {inUse ? (
                <p className="text-xs text-clr1">Em uso no site</p>
              ) : (
                <DeleteImageButton publicId={img.publicId} />
              )}
              <a
                href={img.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-xs text-white/60 underline hover:text-clr1"
              >
                Abrir
              </a>
            </li>
          );
        })}
      </ul>

      {page.nextCursor && (
        <Link
          href={`/admin/imagens?c=${encodeURIComponent(page.nextCursor)}`}
          className="inline-block rounded-sm border border-white/30 px-3 py-1 text-sm hover:border-clr1 hover:text-clr1"
        >
          Próxima página
        </Link>
      )}
    </div>
  );
}
