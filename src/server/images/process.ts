import sharp from "sharp";

/** Limite do arquivo recebido pelo servidor. A Vercel recusa corpos acima de ~4,5 MB. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
/** Maior lado da imagem final, em pixels. */
export const MAX_DIMENSION = 2000;
/** Proteção contra "bombas de descompressão" (arquivo pequeno, bilhões de pixels). */
const MAX_INPUT_PIXELS = 60_000_000;

const ACCEPTED = new Set(["jpeg", "png", "webp"]);

export class ImageRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageRejectedError";
  }
}

export type ProcessedImage = {
  buffer: Buffer;
  width: number;
  height: number;
  format: "webp";
};

/**
 * Reprocessa TODA imagem recebida: confere o conteúdo de verdade (não confia em
 * extensão nem em Content-Type), corrige a rotação, reduz para no máximo 2000 px,
 * converte para WebP e descarta EXIF/GPS. SVG, GIF e qualquer outro formato são recusados.
 */
export async function processImage(input: Buffer): Promise<ProcessedImage> {
  if (input.length === 0) throw new ImageRejectedError("O arquivo está vazio.");
  if (input.length > MAX_UPLOAD_BYTES) {
    throw new ImageRejectedError("A imagem é grande demais (máximo de 4 MB).");
  }

  try {
    const meta = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" }).metadata();
    if (!meta.format || !ACCEPTED.has(meta.format)) {
      throw new ImageRejectedError("Formato não aceito. Envie JPG, PNG ou WebP.");
    }
    if ((meta.pages ?? 1) > 1) {
      throw new ImageRejectedError("Imagens animadas não são aceitas.");
    }

    const { data, info } = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" })
      .rotate() // aplica a orientação do EXIF antes de ele ser descartado
      .resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 }) // sem withMetadata(): EXIF, GPS e perfis são removidos
      .toBuffer({ resolveWithObject: true });

    return { buffer: data, width: info.width, height: info.height, format: "webp" };
  } catch (err) {
    if (err instanceof ImageRejectedError) throw err;
    // Qualquer falha do sharp significa arquivo que não é uma imagem válida.
    throw new ImageRejectedError("O arquivo não é uma imagem válida (use JPG, PNG ou WebP).");
  }
}
