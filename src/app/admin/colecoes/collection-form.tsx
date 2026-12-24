"use client";

import Link from "next/link";
import { startTransition, useActionState } from "react";
import { cancelBtn, hint, inputClass, labelClass, primaryBtn } from "../ui";
import type { FormState } from "../_actions";
import { saveCollectionAction } from "./actions";

export type CollectionFormValues = {
  id?: number;
  title: string;
  description: string;
  sortOrder: string;
  inMenu: boolean;
  menuLabel: string;
};

export default function CollectionForm({ initial, slug }: { initial: CollectionFormValues; slug?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveCollectionAction, {});

  return (
    <form
      action={action}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="max-w-2xl space-y-5"
    >
      {initial.id && <input type="hidden" name="id" value={initial.id} />}

      <div className="space-y-1">
        <label htmlFor="title" className={labelClass}>Título</label>
        <input id="title" name="title" defaultValue={initial.title} maxLength={120} required className={inputClass} />
        <p className={hint}>
          {slug
            ? `Endereço no site: /colecoes/${slug} (não muda ao editar o título)`
            : "O endereço no site é criado a partir do título."}
        </p>
      </div>

      <div className="space-y-1">
        <label htmlFor="description" className={labelClass}>Descrição (texto da página da coleção)</label>
        <textarea id="description" name="description" defaultValue={initial.description} rows={10} required className={inputClass} />
      </div>

      <fieldset className="space-y-3 rounded-sm border border-white/10 p-3">
        <legend className={`${labelClass} px-1`}>Menu do site</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="inMenu" defaultChecked={initial.inMenu} /> Aparece no menu &ldquo;Coleções&rdquo;
        </label>
        <div className="space-y-1">
          <label htmlFor="menuLabel" className={labelClass}>Texto no menu (opcional)</label>
          <input
            id="menuLabel"
            name="menuLabel"
            defaultValue={initial.menuLabel}
            maxLength={120}
            placeholder="Se vazio, usa o título"
            className={inputClass}
          />
          <p className={hint}>Ex.: &ldquo;Ambulante (Escritas Performáticas)&rdquo;.</p>
        </div>
        <div className="space-y-1">
          <label htmlFor="sortOrder" className={labelClass}>Ordem no menu (menor aparece primeiro)</label>
          <input id="sortOrder" name="sortOrder" inputMode="numeric" defaultValue={initial.sortOrder} className={`${inputClass} w-32`} />
        </div>
      </fieldset>

      {state.error && <p role="alert" className="text-sm text-clr1">{state.error}</p>}
      <div className="flex gap-3">
        <button type="submit" disabled={pending} className={primaryBtn}>
          {pending ? "Salvando…" : initial.id ? "Salvar alterações" : "Cadastrar coleção"}
        </button>
        <Link href="/admin/colecoes" className={cancelBtn}>Cancelar</Link>
      </div>
    </form>
  );
}
