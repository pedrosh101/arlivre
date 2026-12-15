/** Faixa de aviso (sucesso) ou erro no topo das listas do painel. */
export default function Notice({ kind, children }: { kind: "ok" | "error"; children: React.ReactNode }) {
  return (
    <p
      role={kind === "error" ? "alert" : "status"}
      className={`rounded-sm border px-3 py-2 text-sm ${
        kind === "error" ? "border-clr1 bg-clr1/10 text-clr1" : "border-white/20 bg-white/10"
      }`}
    >
      {children}
    </p>
  );
}
