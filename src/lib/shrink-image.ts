/** Lado máximo e limite de bytes que o navegador entrega ao servidor (a Vercel aceita ~4,5 MB). */
export const MAX_SIDE = 2000;
export const TARGET_BYTES = 3.5 * 1024 * 1024;

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export class UnsupportedImageError extends Error {}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Fotos de celular passam de 4 MB com facilidade. Esta função reduz no navegador o
 * que for grande demais; arquivos que já cabem seguem sem mexer (o servidor
 * reprocessa tudo de qualquer jeito).
 */
export async function shrinkImage(file: File): Promise<File> {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    throw new UnsupportedImageError("Formato não aceito. Envie JPG, PNG ou WebP (HEIC não funciona).");
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new UnsupportedImageError("Não consegui abrir este arquivo como imagem.");
  }

  try {
    const fits = file.size <= TARGET_BYTES && Math.max(bitmap.width, bitmap.height) <= MAX_SIDE;
    if (fits) return file;

    for (const [side, quality] of [
      [MAX_SIDE, 0.85],
      [1600, 0.75],
      [1200, 0.7],
    ] as const) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      // WebP onde o navegador sabe gerar; senão JPEG (o servidor converte para WebP).
      let blob = await toBlob(canvas, "image/webp", quality);
      if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", quality);
      if (blob && blob.size <= TARGET_BYTES) {
        const ext = blob.type === "image/webp" ? "webp" : "jpg";
        return new File([blob], `imagem.${ext}`, { type: blob.type });
      }
    }
    throw new UnsupportedImageError("A imagem continua grande demais. Tente uma foto menor.");
  } finally {
    bitmap.close();
  }
}
