#!/usr/bin/env node
/**
 * Confere, de fora, se um deploy está protegido. Não precisa de login nem de segredo.
 *
 *   npm run check:deploy -- https://seu-deploy.netlify.app
 *
 * O que testa (tudo SEM cookie de login):
 *   1. A home responde 200. Se não responder (site fora do ar, protegido por senha da Netlify...),
 *      o script para: nesse caso todo o resto daria "bloqueado" por engano.
 *   2. Cada página do painel (lidas de src/app/admin) por GET e por POST (é assim que uma ação
 *      do servidor é chamada): tem de redirecionar para /login ou dar 401/403. Nunca 200.
 *   3. Uma rota inexistente dentro de /admin: só redireciona para /login se o proxy.ts estiver
 *      agindo. É a prova de que a "primeira barreira" funciona nessa hospedagem.
 *   4. POST /api/admin/upload: 401 ou 403 (com e sem o cabeçalho Origin).
 *   5. Cabeçalhos de segurança na home e em /login.
 *
 * Saída: 0 = tudo certo (avisos não reprovam), 1 = alguma falha, 2 = não foi possível testar.
 * O script só faz requisições GET e POST vazias/inválidas: não cria nem apaga nada.
 */
import { readdirSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const ADMIN_DIR = join(AQUI, "..", "src", "app", "admin");
const TIMEOUT_MS = 20_000;

// ---------------------------------------------------------------------------- argumentos
const arg = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!arg) {
  console.error("Uso: npm run check:deploy -- https://endereco-do-deploy");
  process.exit(2);
}
let base;
try {
  base = new URL(arg);
  if (base.protocol !== "https:" && base.protocol !== "http:") throw new Error("protocolo");
} catch {
  console.error(`Endereço inválido: ${arg}\nUse algo como https://meu-deploy.netlify.app`);
  process.exit(2);
}
const origin = base.origin;
const ehHttps = base.protocol === "https:";

// ---------------------------------------------------------------------------- rotas do painel
/** Lê src/app/admin: cada pasta com page.tsx vira uma rota ([id] vira 1). */
function rotasDoPainel() {
  const rotas = new Set(["/admin"]);
  const andar = (dir) => {
    for (const nome of readdirSync(dir)) {
      const cheio = join(dir, nome);
      if (statSync(cheio).isDirectory()) {
        andar(cheio);
      } else if (/^page\.(tsx|ts|jsx|js)$/.test(nome)) {
        const rel = relative(ADMIN_DIR, dir).split(sep).filter(Boolean);
        const segs = rel.filter((s) => !/^\(.*\)$/.test(s)).map((s) => (/^\[.*\]$/.test(s) ? "1" : s));
        rotas.add("/admin" + (segs.length ? "/" + segs.join("/") : ""));
      }
    }
  };
  andar(ADMIN_DIR);
  return [...rotas].sort();
}

// ---------------------------------------------------------------------------- requisições
async function pedir(caminho, { method = "GET", headers = {}, body } = {}) {
  try {
    const res = await fetch(origin + caminho, {
      method,
      headers,
      body,
      redirect: "manual", // queremos VER o redirecionamento, não segui-lo
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { res };
  } catch (e) {
    return { erro: e?.cause?.code ?? e?.name ?? String(e) };
  }
}

/** Destino de um redirecionamento (só o caminho), ou null. */
function destino(res) {
  const loc = res.headers.get("location");
  if (!loc) return null;
  try {
    return new URL(loc, origin).pathname;
  } catch {
    return null;
  }
}

/**
 * Resposta aceitável para quem NÃO está logado: redireciona para /login, ou 401/403.
 * Devolve { ok, aviso?, texto }.
 */
async function avaliarBloqueio({ res, erro }) {
  if (erro) return { ok: false, texto: `sem resposta (${erro})` };
  const s = res.status;
  if (s >= 300 && s < 400) {
    const d = destino(res);
    return d === "/login"
      ? { ok: true, texto: `${s} -> /login` }
      : { ok: false, texto: `${s} -> ${res.headers.get("location") ?? "(sem Location)"} (esperado: /login)` };
  }
  if (s === 401 || s === 403) return { ok: true, texto: String(s) };
  if (s === 200) {
    // O Next, ao redirecionar depois de começar a enviar a página, responde 200 com um
    // redirecionamento dentro do HTML. Só aceitamos isso se a página não trouxer conteúdo do painel.
    const html = (await res.text().catch(() => "")).slice(0, 200_000);
    const refresh = /http-equiv=["']refresh["'][^>]*url=([^"'>\s]+)/i.exec(html);
    if (refresh && /\/login(\?|$|["'])/.test(refresh[1])) {
      return { ok: true, aviso: "200 com redirecionamento dentro do HTML; confira o resultado do proxy abaixo", texto: "200 (HTML manda para /login)" };
    }
    return { ok: false, texto: "200: A PÁGINA ABRIU SEM LOGIN" };
  }
  return { ok: false, texto: `${s} (esperado: redirecionar para /login ou 401/403)` };
}

// ---------------------------------------------------------------------------- relatório
const linhas = [];
let falhas = 0;
let avisos = 0;
function registrar(grupo, ok, texto, aviso) {
  const tag = !ok ? "FALHA" : aviso ? "AVISO" : "OK   ";
  if (!ok) falhas += 1;
  else if (aviso) avisos += 1;
  linhas.push(`  ${tag}  ${texto}${aviso ? `\n         ${aviso}` : ""}`);
  return { grupo, ok };
}
const secao = (titulo) => linhas.push(`\n${titulo}`);
const flush = () => {
  console.log(linhas.join("\n"));
  linhas.length = 0;
};

/** Executa tarefas com no máximo 4 ao mesmo tempo, mantendo a ordem dos resultados. */
async function emLote(itens, fn, limite = 4) {
  const out = new Array(itens.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limite, itens.length) }, async () => {
      while (i < itens.length) {
        const k = i++;
        out[k] = await fn(itens[k]);
      }
    }),
  );
  return out;
}

/**
 * Corpo do teste. Devolve o código de saída em vez de chamar process.exit().
 * Por quê: no Windows com Node 24, process.exit() logo depois de um fetch derruba o processo com
 * "Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)" e código 3221226505, mesmo com o relatório
 * já impresso. Definir process.exitCode e deixar o Node encerrar sozinho evita isso.
 */
async function main() {
  // ---------------------------------------------------------------------------- 1. home
  console.log(`Conferindo ${origin}`);
  const home = await pedir("/");
  if (home.erro || home.res.status !== 200) {
    const motivo = home.erro ? `sem resposta (${home.erro})` : `status ${home.res.status}`;
    console.error(
      `\nNão deu para testar: a home respondeu ${motivo}.\n` +
        "Se o deploy estiver protegido por senha na Netlify (ou fora do ar), todas as rotas parecerão\n" +
        "bloqueadas e o resultado não valeria nada. Corrija isso e rode de novo.",
    );
    return 2;
  }
  registrar("home", true, "GET /  ->  200");

  // ---------------------------------------------------------------------------- 2. painel
  const rotas = rotasDoPainel();
  secao(`Páginas do painel sem login (${rotas.length} rotas, GET e POST):`);
  const testes = rotas.flatMap((r) => [
    { rota: r, metodo: "GET" },
    { rota: r, metodo: "POST" },
  ]);
  const respostasPainel = await emLote(testes, async ({ rota, metodo }) => {
    const r =
      metodo === "GET"
        ? await pedir(rota)
        : // Assim o navegador chama uma ação do servidor: POST na própria página, com Next-Action.
          await pedir(rota, {
            method: "POST",
            headers: { "Next-Action": "0000000000000000000000000000000000000000", "Content-Type": "text/plain;charset=UTF-8", Origin: origin },
            body: "[]",
          });
    return { rota, metodo, av: await avaliarBloqueio(r) };
  });
  for (const { rota, metodo, av } of respostasPainel) {
    registrar("painel", av.ok, `${metodo.padEnd(4)} ${rota}  ->  ${av.texto}`, av.aviso);
  }

  // ---------------------------------------------------------------------------- 3. proxy
  secao("Primeira barreira (proxy do Next):");
  {
    const caminho = "/admin/rota-que-nao-existe-" + Math.random().toString(36).slice(2, 8);
    const av = await avaliarBloqueio(await pedir(caminho));
    const texto = `GET  ${caminho}  ->  ${av.texto}`;
    if (av.ok && !av.aviso) {
      registrar("proxy", true, texto);
    } else {
      registrar(
        "proxy",
        false,
        texto,
        "Uma rota que NÃO existe só vira redirecionamento se o proxy.ts estiver agindo. Aqui ele não agiu:\n" +
          "         as páginas continuam protegidas pelo requireAdmin() de cada uma (veja os resultados acima),\n" +
          "         mas a primeira barreira não está funcionando nesta hospedagem.",
      );
    }
  }

  // ---------------------------------------------------------------------------- 4. upload
  secao("Envio de imagem sem login:");
  for (const comOrigin of [false, true]) {
    const form = new FormData();
    form.set("file", new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" }), "x.png");
    const r = await pedir("/api/admin/upload", { method: "POST", headers: comOrigin ? { Origin: origin } : {}, body: form });
    let ok = false;
    let texto;
    if (r.erro) texto = `sem resposta (${r.erro})`;
    else if (r.res.status === 401 || r.res.status === 403) {
      ok = true;
      texto = String(r.res.status);
    } else texto = `${r.res.status} (esperado: 401 ou 403)`;
    registrar("upload", ok, `POST /api/admin/upload ${comOrigin ? "com" : "sem"} Origin  ->  ${texto}`);
  }
  {
    const r = await pedir("/api/admin/upload");
    const s = r.res?.status;
    const ok = Boolean(r.res) && !(s >= 200 && s < 300);
    registrar("upload", ok, `GET  /api/admin/upload  ->  ${r.erro ? `sem resposta (${r.erro})` : s}${ok ? "" : " (não pode dar sucesso sem login)"}`);
  }

  // ---------------------------------------------------------------------------- 5. cabeçalhos
  const tem = (res, nome) => res.headers.get(nome);
  function conferirCabecalhos(titulo, res, regras) {
    secao(titulo);
    for (const { nome, ok, esperado, soAviso } of regras) {
      const valor = tem(res, nome);
      const bom = valor !== null && ok(valor);
      if (bom) registrar("cabecalhos", true, `${nome}: ${valor.length > 70 ? valor.slice(0, 67) + "..." : valor}`);
      else if (soAviso) registrar("cabecalhos", true, `${nome}: ${valor ?? "(ausente)"}`, `esperado: ${esperado}`);
      else registrar("cabecalhos", false, `${nome}: ${valor ?? "(ausente)"}  (esperado: ${esperado})`);
    }
  }
  const regrasSite = [
    { nome: "x-content-type-options", ok: (v) => v.toLowerCase() === "nosniff", esperado: "nosniff" },
    { nome: "x-frame-options", ok: (v) => v.toUpperCase() === "DENY", esperado: "DENY" },
    { nome: "referrer-policy", ok: (v) => v === "strict-origin-when-cross-origin", esperado: "strict-origin-when-cross-origin" },
    { nome: "permissions-policy", ok: (v) => /camera=\(\)/.test(v) && /microphone=\(\)/.test(v), esperado: "camera=(), microphone=()..." },
  ];
  if (ehHttps) {
    regrasSite.push({
      nome: "strict-transport-security",
      ok: (v) => Number(/max-age=(\d+)/i.exec(v)?.[1] ?? 0) >= 31_536_000,
      esperado: "max-age de pelo menos 31536000 (1 ano)",
    });
  }
  conferirCabecalhos(`Cabeçalhos da home${ehHttps ? "" : " (http: HSTS não conferido)"}:`, home.res, regrasSite);
  {
    // Em produção a CSP precisa BLOQUEAR. "Report-Only" só avisa no console e não protege nada.
    const csp = tem(home.res, "content-security-policy");
    const soObserva = tem(home.res, "content-security-policy-report-only");
    const completa = Boolean(csp) && /default-src 'self'/.test(csp) && /frame-ancestors 'none'/.test(csp) && /object-src 'none'/.test(csp);
    if (completa) registrar("cabecalhos", true, "content-security-policy: presente, bloqueando");
    else if (!csp && soObserva) registrar("cabecalhos", false, "content-security-policy: só em modo de observação (Report-Only): o navegador NÃO está bloqueando nada. Esperado: Content-Security-Policy");
    else registrar("cabecalhos", false, "content-security-policy: ausente ou incompleta (esperado: default-src 'self', frame-ancestors 'none', object-src 'none')");
  }

  const login = await pedir("/login");
  if (login.erro || login.res.status !== 200) {
    secao("Cabeçalhos de /login:");
    registrar("cabecalhos", false, `GET /login  ->  ${login.erro ? `sem resposta (${login.erro})` : login.res.status} (esperado 200)`);
  } else {
    conferirCabecalhos("Cabeçalhos de /login:", login.res, [
      { nome: "cache-control", ok: (v) => /no-store/i.test(v), esperado: "no-store" },
      { nome: "x-robots-tag", ok: (v) => /noindex/i.test(v), esperado: "noindex, nofollow" },
      { nome: "referrer-policy", ok: (v) => v === "same-origin", esperado: "same-origin" },
      { nome: "x-content-type-options", ok: (v) => v.toLowerCase() === "nosniff", esperado: "nosniff" },
    ]);
  }

  // Na resposta de redirecionamento do /admin os cabeçalhos podem variar conforme a hospedagem:
  // só avisamos, não reprovamos.
  {
    const adm = await pedir("/admin");
    if (adm.res) {
      conferirCabecalhos("Cabeçalhos da resposta de /admin (só aviso):", adm.res, [
        { nome: "cache-control", ok: (v) => /no-store/i.test(v), esperado: "no-store", soAviso: true },
        { nome: "x-robots-tag", ok: (v) => /noindex/i.test(v), esperado: "noindex, nofollow", soAviso: true },
      ]);
    }
  }

  // ---------------------------------------------------------------------------- resultado
  flush();
  console.log(
    `\n${falhas === 0 ? "RESULTADO: tudo certo" : `RESULTADO: ${falhas} falha(s)`}${avisos ? `, ${avisos} aviso(s)` : ""}.` +
      "\nLembrete: este teste prova o que um visitante SEM login consegue ver. Não prova o que acontece logado.",
  );
  return falhas === 0 ? 0 : 1;
}

const codigo = await main();
process.exitCode = codigo;
// Rede de segurança, só para o caso de algo manter o processo vivo: um encerramento forçado bem
// depois de as conexões terem fechado. O timer não segura o processo se ele já puder terminar.
setTimeout(() => process.exit(codigo), 10_000).unref();
