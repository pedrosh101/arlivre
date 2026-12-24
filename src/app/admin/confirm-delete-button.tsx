"use client";

import { smallBtn } from "./ui";

/** Botão "Excluir" com confirmação. `action` é uma server action que recebe o campo `id`. */
export default function ConfirmDeleteButton({
  action,
  id,
  confirmText,
}: {
  action: (formData: FormData) => Promise<void>;
  id: number;
  confirmText: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(confirmText)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className={smallBtn}>
        Excluir
      </button>
    </form>
  );
}
