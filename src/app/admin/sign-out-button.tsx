"use client";

import { signOut } from "next-auth/react";

export default function SignOutButton() {
  return (
    <button
      onClick={() => signOut({ callbackUrl: "/" })}
      className="rounded-sm border border-white/30 px-3 py-1 text-sm hover:bg-white/10"
    >
      Sair
    </button>
  );
}
