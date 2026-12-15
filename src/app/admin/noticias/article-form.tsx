"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import ImageUploader from "@/components/image-uploader";
import { cancelBtn, hint, inputClass, labelClass, primaryBtn, smallBtn } from "../ui";
import type { FormState } from "../_actions";
import { saveArticleAction } from "./actions";

export type SectionValue = { texto: string; img: string; legenda: string };

export type ArticleFormValues = {
  id?: number;
  title: string;
  subtitle: string;
  authorName: string;
  publishedAt: string;
  thumbnail: string;
  sections: SectionValue[];
  closingText: string;
  externalUrl: string;
  inMagazine: boolean;
  published: boolean;
};

type Row = SectionValue & { uid: number };

// Chave de cada linha da lista (só para o React acertar qual é qual ao reordenar/remover).
let nextUid = 0;
const newRow = (s?: SectionValue): Row => ({ uid: nextUid++, texto: s?.texto ?? "", img: s?.img ?? "", legenda: s?.legenda ?? "" });

export default function ArticleForm({ initial, slug }: { initial: ArticleFormValues; slug?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveArticleAction, {});
  const [rows, setRows] = useState<Row[]>(() =>
    (initial.sections.length ? initial.sections : [undefined]).map((s) => newRow(s)),
  );

  const patch = (uidValue: number, p: Partial<SectionValue>) =>
    setRows((r) => r.map((row) => (row.uid === uidValue ? { ...row, ...p } : row)));
  const move = (i: number, d: -1 | 1) =>
    setRows((r) => {
      const j = i + d;
      if (j < 0 || j >= r.length) return r;
      const copy = [...r];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });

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
      <input
        type="hidden"
        name="sectionsJson"
        value={JSON.stringify(rows.map(({ texto, img, legenda }) => ({ texto, img, legenda })))}
      />

      <div className="space-y-1">
        <label htmlFor="title" className={labelClass}>Título</label>
        <input id="title" name="title" defaultValue={initial.title} maxLength={200} required className={inputClass} />
        <p className={hint}>
          {slug
            ? `Endereço no site: /noticias/${slug} (não muda ao editar o título)`
            : "O endereço no site é criado a partir do título."}
        </p>
      </div>
      <div className="space-y-1">
        <label htmlFor="subtitle" className={labelClass}>Subtítulo (opcional)</label>
        <input id="subtitle" name="subtitle" defaultValue={initial.subtitle} maxLength={300} className={inputClass} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="authorName" className={labelClass}>Autor do texto (opcional)</label>
          <input id="authorName" name="authorName" defaultValue={initial.authorName} maxLength={120} className={inputClass} />
        </div>
        <div className="space-y-1">
          <label htmlFor="publishedAt" className={labelClass}>Data</label>
          <input id="publishedAt" name="publishedAt" type="date" defaultValue={initial.publishedAt} required className={inputClass} />
          <p className={hint}>As notícias mais recentes aparecem primeiro.</p>
        </div>
      </div>

      <ImageUploader label="Miniatura (aparece nas listas)" name="thumbnail" defaultValue={initial.thumbnail} required />

      <fieldset className="space-y-4">
        <legend className={labelClass}>Seções do texto (na ordem em que aparecem)</legend>
        {rows.map((row, i) => (
          <div key={row.uid} className="space-y-3 rounded-sm border border-white/10 bg-white/5 p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">Seção {i + 1}</p>
              <div className="flex gap-2">
                <button type="button" className={smallBtn} onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Subir seção ${i + 1}`}>↑</button>
                <button type="button" className={smallBtn} onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label={`Descer seção ${i + 1}`}>↓</button>
                <button type="button" className={smallBtn} onClick={() => setRows((r) => r.filter((x) => x.uid !== row.uid))}>Remover</button>
              </div>
            </div>
            <textarea
              aria-label={`Texto da seção ${i + 1}`}
              value={row.texto}
              onChange={(e) => patch(row.uid, { texto: e.target.value })}
              rows={5}
              className={inputClass}
            />
            <ImageUploader
              label="Imagem da seção (opcional)"
              defaultValue={row.img}
              allowRemove
              onChange={(url) => patch(row.uid, { img: url })}
            />
            {row.img && (
              <input
                aria-label={`Legenda da imagem da seção ${i + 1}`}
                value={row.legenda}
                onChange={(e) => patch(row.uid, { legenda: e.target.value })}
                placeholder="Legenda da imagem (opcional)"
                className={inputClass}
              />
            )}
          </div>
        ))}
        <button type="button" className={smallBtn} onClick={() => setRows((r) => [...r, newRow()])}>+ Adicionar seção</button>
      </fieldset>

      <div className="space-y-1">
        <label htmlFor="closingText" className={labelClass}>Texto final (opcional)</label>
        <textarea id="closingText" name="closingText" defaultValue={initial.closingText} rows={3} className={inputClass} />
      </div>
      <div className="space-y-1">
        <label htmlFor="externalUrl" className={labelClass}>Link externo (opcional)</label>
        <input id="externalUrl" name="externalUrl" type="url" defaultValue={initial.externalUrl} className={inputClass} />
      </div>

      <div className="flex flex-wrap gap-6 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="published" defaultChecked={initial.published} /> Publicada no site
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="inMagazine" defaultChecked={initial.inMagazine} /> Aparece na Revista Ar Livre
        </label>
      </div>

      {state.error && <p role="alert" className="text-sm text-clr1">{state.error}</p>}
      <div className="flex gap-3">
        <button type="submit" disabled={pending} className={primaryBtn}>
          {pending ? "Salvando…" : initial.id ? "Salvar alterações" : "Cadastrar notícia"}
        </button>
        <Link href="/admin/noticias" className={cancelBtn}>Cancelar</Link>
      </div>
    </form>
  );
}
