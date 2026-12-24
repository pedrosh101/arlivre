"use client";

import { useActionState } from "react";
import { deleteImageAction, type DeleteImageState } from "./actions";

export default function DeleteImageButton({ publicId }: { publicId: string }) {
  const [state, action, pending] = useActionState<DeleteImageState, FormData>(deleteImageAction, {});

  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm("Apagar esta imagem de vez? Não dá para desfazer.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="publicId" value={publicId} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-sm border border-white/30 px-2 py-1 text-xs hover:border-clr1 hover:text-clr1 disabled:opacity-60"
      >
        {pending ? "Apagando…" : "Apagar"}
      </button>
      {state.error && (
        <p role="alert" className="mt-1 text-xs text-clr1">
          {state.error}
        </p>
      )}
    </form>
  );
}
