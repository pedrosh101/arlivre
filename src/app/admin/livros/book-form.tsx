"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import ImageUploader from "@/components/image-uploader";
import { saveBookAction, type BookFormState } from "./actions";

export type BookFormValues = {
  id?: number;
  title: string;
  description: string;
  year: string;
  pages: string;
  price: string;
  coverImage: string;
  buyUrl: string;
  whatsappUrl: string;
  collectionId: string;
  soldOut: boolean;
  published: boolean;
  authors: { authorId: string; role: "AUTHOR" | "ORGANIZER" }[];
};

type Option = { id: number; name: string };

const inputClass =
  "w-full rounded-sm border border-white/20 bg-white/10 px-3 py-2 text-white focus:border-clr1 focus:outline-none";
const labelClass = "text-sm text-clr2";
const smallBtn =
  "rounded-sm border border-white/30 px-2 py-1 text-xs hover:border-clr1 hover:text-clr1 disabled:opacity-40";

export default function BookForm({
  initial,
  collections,
  authors,
  slug,
}: {
  initial: BookFormValues;
  collections: { id: number; title: string }[];
  authors: Option[];
  /** Só na edição: endereço atual (não muda ao editar). */
  slug?: string;
}) {
  const [state, action, pending] = useActionState<BookFormState, FormData>(saveBookAction, {});
  const [rows, setRows] = useState(initial.authors);

  const update = (i: number, patch: Partial<(typeof rows)[number]>) =>
    setRows((r) => r.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));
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
      <input
        type="hidden"
        name="authorsJson"
        value={JSON.stringify(rows.filter((r) => r.authorId).map((r) => ({ authorId: r.authorId, role: r.role })))}
      />

      <div className="space-y-1">
        <label htmlFor="title" className={labelClass}>Título</label>
        <input id="title" name="title" defaultValue={initial.title} maxLength={200} required className={inputClass} />
        {slug ? (
          <p className="text-xs text-white/50">{`Endereço no site: /livro/${slug} (não muda ao editar o título)`}</p>
        ) : (
          <p className="text-xs text-white/50">O endereço no site é criado a partir do título.</p>
        )}
      </div>

      <div className="space-y-1">
        <label htmlFor="description" className={labelClass}>Descrição</label>
        <textarea id="description" name="description" defaultValue={initial.description} rows={8} required className={inputClass} />
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="space-y-1">
          <label htmlFor="year" className={labelClass}>Ano</label>
          <input id="year" name="year" type="number" defaultValue={initial.year} required className={inputClass} />
        </div>
        <div className="space-y-1">
          <label htmlFor="pages" className={labelClass}>Páginas</label>
          <input id="pages" name="pages" type="number" min={1} defaultValue={initial.pages} className={inputClass} />
        </div>
        <div className="space-y-1">
          <label htmlFor="price" className={labelClass}>Preço (R$)</label>
          <input id="price" name="price" inputMode="decimal" placeholder="60,00" defaultValue={initial.price} className={inputClass} />
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="collectionId" className={labelClass}>Coleção</label>
        <select id="collectionId" name="collectionId" defaultValue={initial.collectionId} required className={inputClass}>
          <option value="">Escolha…</option>
          {collections.map((c) => (
            <option key={c.id} value={c.id} className="text-black">
              {c.title}
            </option>
          ))}
        </select>
      </div>

      <fieldset className="space-y-2">
        <legend className={labelClass}>Autores (na ordem em que aparecem)</legend>
        {rows.length === 0 && <p className="text-xs text-white/50">Nenhum autor escolhido ainda.</p>}
        {rows.map((row, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <select
              aria-label={`Autor ${i + 1}`}
              value={row.authorId}
              onChange={(e) => update(i, { authorId: e.target.value })}
              className={`${inputClass} flex-1 min-w-48`}
            >
              <option value="">Escolha o autor…</option>
              {authors.map((a) => (
                <option key={a.id} value={a.id} className="text-black">
                  {a.name}
                </option>
              ))}
            </select>
            <select
              aria-label={`Papel do autor ${i + 1}`}
              value={row.role}
              onChange={(e) => update(i, { role: e.target.value as "AUTHOR" | "ORGANIZER" })}
              className={`${inputClass} w-auto`}
            >
              <option value="AUTHOR" className="text-black">Autor</option>
              <option value="ORGANIZER" className="text-black">Organizador</option>
            </select>
            <button type="button" className={smallBtn} onClick={() => move(i, -1)} disabled={i === 0} aria-label="Subir">↑</button>
            <button type="button" className={smallBtn} onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Descer">↓</button>
            <button type="button" className={smallBtn} onClick={() => setRows((r) => r.filter((_, idx) => idx !== i))}>Remover</button>
          </div>
        ))}
        <button type="button" className={smallBtn} onClick={() => setRows((r) => [...r, { authorId: "", role: "AUTHOR" }])}>
          + Adicionar autor
        </button>
        <p className="text-xs text-white/50">Autor novo? Cadastre antes em Autores (próxima etapa do painel).</p>
      </fieldset>

      <ImageUploader label="Capa" name="coverImage" defaultValue={initial.coverImage} required />

      <div className="space-y-1">
        <label htmlFor="buyUrl" className={labelClass}>Link de compra (opcional)</label>
        <input id="buyUrl" name="buyUrl" type="url" defaultValue={initial.buyUrl} className={inputClass} />
      </div>
      <div className="space-y-1">
        <label htmlFor="whatsappUrl" className={labelClass}>Link do WhatsApp (opcional)</label>
        <input id="whatsappUrl" name="whatsappUrl" type="url" defaultValue={initial.whatsappUrl} className={inputClass} />
      </div>

      <div className="flex flex-wrap gap-6 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="published" defaultChecked={initial.published} /> Publicado no site
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="soldOut" defaultChecked={initial.soldOut} /> Esgotado
        </label>
      </div>

      {state.error && (
        <p role="alert" className="text-sm text-clr1">
          {state.error}
        </p>
      )}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-sm bg-clr1 px-4 py-2 text-black shadow-md hover:bg-pink-400 disabled:opacity-60"
        >
          {pending ? "Salvando…" : initial.id ? "Salvar alterações" : "Cadastrar livro"}
        </button>
        <Link href="/admin/livros" className="rounded-sm border border-white/30 px-4 py-2 hover:border-clr1 hover:text-clr1">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
