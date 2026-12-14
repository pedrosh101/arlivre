export type CloudinaryCredentials = { cloudName: string; apiKey: string; apiSecret: string };

export type ParsedCloudinaryUrl =
  | { ok: true; credentials: CloudinaryCredentials }
  | { ok: false; problem: string };

/** Tolera o que costuma sobrar ao copiar/colar: espaços, \r do Windows e aspas. */
export function cleanCloudinaryUrl(raw: string): string {
  let v = raw.trim();
  if (v.length >= 2 && /^(["'`]).*\1$/.test(v)) v = v.slice(1, -1).trim();
  return v;
}

/**
 * Lê cloudinary://CHAVE:SEGREDO@NOME_DA_CONTA. Quando não dá, devolve um diagnóstico
 * em português. O valor NUNCA é repetido na mensagem: ele contém o segredo.
 */
export function parseCloudinaryUrl(raw: string): ParsedCloudinaryUrl {
  const v = cleanCloudinaryUrl(raw);
  const fail = (problem: string): ParsedCloudinaryUrl => ({ ok: false, problem });

  if (/CHAVE|SEGREDO|NOME_DA_CONTA|your_api|<|>/i.test(v)) {
    return fail("ainda tem o texto de exemplo (ou os sinais < >); cole o valor real, sem < >");
  }
  if (!v.startsWith("cloudinary://")) {
    return fail("deve começar com cloudinary:// (copie a 'API environment variable' inteira, sem o nome CLOUDINARY_URL=)");
  }
  const rest = v.slice("cloudinary://".length);
  const at = rest.lastIndexOf("@");
  if (at < 1) return fail("falta o @NOME_DA_CONTA no final");
  const cred = rest.slice(0, at);
  const cloudName = rest.slice(at + 1);
  const colon = cred.indexOf(":");
  if (colon < 1 || colon === cred.length - 1) return fail("falta a chave ou o segredo (formato CHAVE:SEGREDO)");
  if (/\s/.test(v)) return fail("tem espaço no meio do valor");
  if (!/^[A-Za-z0-9_.-]+$/.test(cloudName)) {
    return fail("o nome da conta (depois do @) tem caracteres estranhos; deve ter só letras, números, - e _");
  }
  return { ok: true, credentials: { apiKey: cred.slice(0, colon), apiSecret: cred.slice(colon + 1), cloudName } };
}
