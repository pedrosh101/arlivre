"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth/session";
import { deleteImage, ImageStoreError } from "@/server/images/cloudinary";
import { isImageInUse } from "@/server/services/image-usage";

export type DeleteImageState = { error?: string; ok?: boolean };

export async function deleteImageAction(
  _prev: DeleteImageState,
  formData: FormData,
): Promise<DeleteImageState> {
  await requireAdmin(); // toda ação do painel confere o login de novo

  const publicId = String(formData.get("publicId") ?? "");
  if (!publicId) return { error: "Imagem inválida." };

  // A checagem é refeita aqui, no servidor: o botão desabilitado na tela não protege nada.
  if (await isImageInUse(publicId)) {
    return { error: "Esta imagem está em uso no site. Troque-a antes de apagar." };
  }

  try {
    await deleteImage(publicId);
  } catch (err) {
    return { error: err instanceof ImageStoreError ? err.message : "Não foi possível apagar a imagem." };
  }
  revalidatePath("/admin/imagens");
  return { ok: true };
}
