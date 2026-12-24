"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { shrinkImage, UnsupportedImageError } from "@/lib/shrink-image";

type Props = {
  label: string;
  /** Se informado, cria um <input type="hidden" name=...> com a URL da imagem (para formulários). */
  name?: string;
  /** URL ou caminho já salvo (edição). */
  defaultValue?: string;
  required?: boolean;
  onUploaded?: (url: string) => void;
  /** Mostra o botão "Remover imagem" (para imagens opcionais). */
  allowRemove?: boolean;
  /** Chamado com a URL nova ao enviar, e com "" ao remover. */
  onChange?: (url: string) => void;
};

export default function ImageUploader({ label, name, defaultValue = "", required, onUploaded, allowRemove, onChange }: Props) {
  const router = useRouter();
  const inputId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(defaultValue);
  const [preview, setPreview] = useState(defaultValue);
  const [status, setStatus] = useState<"idle" | "sending" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  // Solta a miniatura local (blob:) quando ela é trocada ou o componente sai da tela.
  useEffect(() => {
    return () => {
      if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const original = e.target.files?.[0];
    if (!original) return;
    setStatus("sending");
    setMessage(null);

    try {
      const file = await shrinkImage(original);
      setPreview(URL.createObjectURL(file));

      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/admin/upload", { method: "POST", body });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };

      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (!res.ok || !data.url) throw new Error(data.error ?? "Não foi possível enviar a imagem.");

      setValue(data.url);
      setPreview(data.url);
      setStatus("idle");
      setMessage("Imagem enviada.");
      onUploaded?.(data.url);
      onChange?.(data.url);
    } catch (err) {
      setPreview(value); // volta para a imagem anterior
      setStatus("error");
      setMessage(
        err instanceof UnsupportedImageError || err instanceof Error ? err.message : "Falha ao enviar a imagem.",
      );
    } finally {
      if (fileRef.current) fileRef.current.value = ""; // permite escolher o mesmo arquivo de novo
    }
  }

  return (
    <div className="space-y-2">
      <label htmlFor={inputId} className="text-sm text-clr2">
        {label}
      </label>
      {name && <input type="hidden" name={name} value={value} required={required} />}

      {preview && (
        // eslint-disable-next-line @next/next/no-img-element -- prévia local ou do Cloudinary
        <img src={preview} alt="Prévia da imagem" className="h-40 w-auto max-w-full rounded-sm object-contain" />
      )}

      <input
        id={inputId}
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={onPick}
        disabled={status === "sending"}
        className="block w-full text-sm text-white/80 file:mr-3 file:rounded-sm file:border-0 file:bg-clr1 file:px-3 file:py-2 file:text-black hover:file:bg-pink-400"
      />
      {allowRemove && value && status !== "sending" && (
        <button
          type="button"
          onClick={() => {
            setValue("");
            setPreview("");
            setMessage(null);
            onChange?.("");
          }}
          className="rounded-sm border border-white/30 px-2 py-1 text-xs hover:border-clr1 hover:text-clr1"
        >
          Remover imagem
        </button>
      )}
      <p role={status === "error" ? "alert" : "status"} className={`text-sm ${status === "error" ? "text-clr1" : "text-white/70"}`}>
        {status === "sending" ? "Enviando…" : message}
      </p>
      <p className="text-xs text-white/50">JPG, PNG ou WebP. Fotos grandes são reduzidas automaticamente.</p>
    </div>
  );
}
