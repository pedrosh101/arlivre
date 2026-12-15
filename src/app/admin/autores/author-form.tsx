"use client";

import Link from "next/link";
import { startTransition, useActionState } from "react";
import ImageUploader from "@/components/image-uploader";
import { cancelBtn, hint, inputClass, labelClass, primaryBtn } from "../ui";
import type { FormState } from "../_actions";
import { saveAuthorAction } from "./actions";

export type AuthorFormValues = {
  id?: number;
  name: string;
  bio: string;
  photo: string;
  featured: boolean;
  sortOrder: string;
};

export default function AuthorForm({ initial }: { initial: AuthorFormValues }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveAuthorAction, {});

  return (
    <form
      action={action}
      // Com JavaScript, enviamos por onSubmit (e cancelamos o envio padrão) para o React
      // não limpar o formulário quando há erro. Sem JavaScript, vale o action acima.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="max-w-2xl space-y-5"
    >
      {initial.id && <input type="hidden" name="id" value={initial.id} />}

      <div className="space-y-1">
        <label htmlFor="name" className={labelClass}>Nome</label>
        <input id="name" name="name" defaultValue={initial.name} maxLength={120} required className={inputClass} />
        <p className={hint}>O nome aparece nos livros e na página Autores. Mudá-lo aqui muda em todos os lugares.</p>
      </div>

      <div className="space-y-1">
        <label htmlFor="bio" className={labelClass}>Biografia (opcional)</label>
        <textarea id="bio" name="bio" defaultValue={initial.bio} rows={8} className={inputClass} />
      </div>

      <ImageUploader label="Foto (opcional)" name="photo" defaultValue={initial.photo} allowRemove />

      <fieldset className="space-y-3 rounded-sm border border-white/10 p-3">
        <legend className={`${labelClass} px-1`}>Página &ldquo;Autores&rdquo;</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="featured" defaultChecked={initial.featured} /> Aparece na página Autores
        </label>
        <div className="space-y-1">
          <label htmlFor="sortOrder" className={labelClass}>Ordem (menor aparece primeiro)</label>
          <input id="sortOrder" name="sortOrder" inputMode="numeric" defaultValue={initial.sortOrder} className={`${inputClass} w-32`} />
        </div>
        <p className={hint}>Só autores marcados aparecem na página Autores; os demais aparecem apenas nos livros.</p>
      </fieldset>

      {state.error && (
        <p role="alert" className="text-sm text-clr1">{state.error}</p>
      )}
      <div className="flex gap-3">
        <button type="submit" disabled={pending} className={primaryBtn}>
          {pending ? "Salvando…" : initial.id ? "Salvar alterações" : "Cadastrar autor"}
        </button>
        <Link href="/admin/autores" className={cancelBtn}>Cancelar</Link>
      </div>
    </form>
  );
}
