import React from "react";

/**
 * Mostra o texto com certas palavras em itálico, SEM usar HTML cru.
 *
 * Antes isso era feito trocando a palavra por "<em>palavra</em>" e injetando o
 * resultado com dangerouslySetInnerHTML. Como título e descrição agora são
 * digitados no painel, qualquer "<script>" ou "<img onerror=...>" digitado ali
 * seria executado para todo visitante (XSS armazenado). Aqui o texto continua
 * sendo texto: o React escapa tudo, e só montamos <em> por conta própria.
 */
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function ItalicizedText({ text, terms }: { text: string; terms: string[] }) {
  if (terms.length === 0) return <>{text}</>;
  // Termos mais longos primeiro ("exemplos" antes de "exemplo").
  const sorted = [...terms].sort((a, b) => b.length - a.length).map(escapeRegExp);
  // O grupo de captura faz o split() manter as palavras achadas nas posições
  // ímpares do resultado.
  const parts = text.split(new RegExp(`(${sorted.join("|")})`, "gi"));
  return (
    <>
      {parts.map((part, i) => (i % 2 === 1 ? <em key={i}>{part}</em> : part))}
    </>
  );
}
