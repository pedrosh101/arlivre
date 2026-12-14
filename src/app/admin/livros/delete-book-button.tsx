"use client";

import { deleteBookAction } from "./actions";

export default function DeleteBookButton({ id, title }: { id: number; title: string }) {
  return (
    <form
      action={deleteBookAction}
      onSubmit={(e) => {
        if (!window.confirm(`Excluir "${title}" de vez? Não dá para desfazer. Para só tirar do site, use "Esconder".`)) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="rounded-sm border border-white/30 px-2 py-1 text-xs hover:border-clr1 hover:text-clr1">
        Excluir
      </button>
    </form>
  );
}
