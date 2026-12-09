"use client";

import { useRouter } from "next/navigation";
import ImageUploader from "@/components/image-uploader";

export default function LibraryUploader() {
  const router = useRouter();
  return (
    <div className="max-w-sm">
      <ImageUploader label="Enviar nova imagem" onUploaded={() => router.refresh()} />
    </div>
  );
}
