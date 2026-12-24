/**
 * Testa o scripts/check-deploy.mjs contra servidores de mentira: um que se comporta direito e
 * vários com um defeito cada. O script roda como processo de verdade (como você vai usar).
 * Não precisa de banco nem de rede. Rodar: npm run test:seguranca
 */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { after, describe, it } from "node:test";

const SCRIPT = join(__dirname, "..", "scripts", "check-deploy.mjs");

type Defeito =
  | "nenhum"
  | "pagina-vaza" // GET /admin/livros abre sem login
  | "acao-vaza" // POST /admin/autores abre sem login
  | "sem-proxy" // páginas redirecionam, mas rota inexistente em /admin dá 404
  | "html-redirect" // páginas respondem 200 com redirecionamento dentro do HTML (e sem proxy)
  | "redireciona-para-home" // 307 para "/" em vez de "/login"
  | "upload-aberto" // upload aceita sem login
  | "upload-com-origin" // upload só barra quando NÃO tem Origin
  | "upload-get-ok" // GET no upload dá 200
  | "sem-hsts"
  | "hsts-curto" // max-age de 60 segundos
  | "sem-csp"
  | "csp-fraca"
  | "csp-so-observando" // CSP só em Report-Only: não bloqueia nada
  | "login-cacheavel"
  | "login-cache-publico" // Cache-Control: public, max-age=3600
  | "html-redirect-outro" // 200 com meta refresh para outro lugar (não /login)
  | "home-com-senha" // a hospedagem responde 401 na home
  | "home-500"
  | "erro-5xx-no-painel";

const SITE: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Strict-Transport-Security": "max-age=31536000",
  "Content-Security-Policy": "default-src 'self'; object-src 'none'; frame-ancestors 'none'",
};
const RESTRITA: Record<string, string> = {
  ...SITE,
  "Referrer-Policy": "same-origin",
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

/** Certificado de teste já existente (o mesmo do Cloudinary falso). O script roda com a verificação desligada. */
const TLS = { key: readFileSync(join(__dirname, "certs", "key.pem")), cert: readFileSync(join(__dirname, "certs", "cert.pem")) };

function criarServidor(defeito: Defeito, https = false): Promise<{ server: Server; url: string }> {
  const fabrica = https ? (h: (q: IncomingMessage, r: ServerResponse) => void) => createHttpsServer(TLS, h) : createServer;
  const server = fabrica((req: IncomingMessage, res: ServerResponse) => {
    const path = (req.url ?? "/").split("?")[0];
    const metodo = req.method ?? "GET";
    const hdr = (extra: Record<string, string>) => {
      const h = { ...extra };
      if (defeito === "sem-hsts") delete h["Strict-Transport-Security"];
      if (defeito === "hsts-curto") h["Strict-Transport-Security"] = "max-age=60";
      if (defeito === "sem-csp") delete h["Content-Security-Policy"];
      if (defeito === "csp-fraca") h["Content-Security-Policy"] = "default-src *";
      if (defeito === "csp-so-observando") {
        h["Content-Security-Policy-Report-Only"] = h["Content-Security-Policy"];
        delete h["Content-Security-Policy"];
      }
      if (defeito === "login-cacheavel" && path === "/login") delete h["Cache-Control"];
      if (defeito === "login-cache-publico" && path === "/login") h["Cache-Control"] = "public, max-age=3600";
      return h;
    };
    const fim = (status: number, headers: Record<string, string>, body = "") => {
      res.writeHead(status, headers);
      res.end(body);
    };
    // Consome o corpo (upload) antes de responder.
    req.resume();
    req.on("end", () => {
      if (path === "/") {
        if (defeito === "home-com-senha") return fim(401, {}, "Site protegido por senha");
        if (defeito === "home-500") return fim(500, {}, "erro");
        return fim(200, hdr(SITE), "<h1>Ar Livre</h1>");
      }
      if (path === "/login") return fim(200, hdr(RESTRITA), "<h1>Entrar</h1>");

      if (path === "/api/admin/upload") {
        const temOrigin = Boolean(req.headers.origin);
        if (metodo === "GET") return defeito === "upload-get-ok" ? fim(200, {}, "ok") : fim(405, {});
        if (defeito === "upload-aberto") return fim(200, {}, '{"url":"x"}');
        if (defeito === "upload-com-origin" && temOrigin) return fim(200, {}, '{"url":"x"}');
        return fim(401, {}, '{"error":"Sessão expirada"}');
      }

      if (path === "/admin" || path.startsWith("/admin/")) {
        const conhecida = /^\/admin(\/(livros|autores|colecoes|noticias|imagens|senha)(\/(novo|1))?)?$/.test(path);
        if (defeito === "pagina-vaza" && metodo === "GET" && path === "/admin/livros") return fim(200, hdr(RESTRITA), "<h1>Livros do painel</h1>");
        if (defeito === "acao-vaza" && metodo === "POST" && path === "/admin/autores") return fim(200, hdr(RESTRITA), "feito");
        if (defeito === "erro-5xx-no-painel" && path === "/admin/imagens") return fim(500, {}, "erro");
        if (defeito === "sem-proxy" && !conhecida) return fim(404, hdr(RESTRITA), "404");
        if (defeito === "html-redirect-outro" && conhecida) {
          return fim(200, hdr(RESTRITA), '<html><head><meta http-equiv="refresh" content="0;url=/"/></head><body>Painel</body></html>');
        }
        if (defeito === "html-redirect") {
          if (!conhecida) return fim(404, hdr(RESTRITA), "404");
          return fim(200, hdr(RESTRITA), '<html><head><meta id="__next-page-redirect" http-equiv="refresh" content="1;url=/login"/></head></html>');
        }
        const destino = defeito === "redireciona-para-home" ? "/" : "/login?callbackUrl=%2Fadmin";
        return fim(307, hdr({ ...RESTRITA, Location: destino }));
      }
      return fim(404, hdr(SITE), "404");
    });
  });
  return new Promise((ok) => {
    server.listen(0, "127.0.0.1", () =>
      ok({ server, url: `${https ? "https" : "http"}://127.0.0.1:${(server.address() as AddressInfo).port}` }),
    );
  });
}

type Saida = { code: number; out: string };
function rodar(args: string[]): Promise<Saida> {
  return new Promise((ok) => {
    const env = { ...process.env, NODE_TLS_REJECT_UNAUTHORIZED: "0" }; // só para o certificado de teste
    execFile(process.execPath, [SCRIPT, ...args], { timeout: 60_000, env }, (err, stdout, stderr) => {
      const code = err ? (typeof (err as { code?: unknown }).code === "number" ? ((err as { code: number }).code) : 99) : 0;
      ok({ code, out: stdout + stderr });
    });
  });
}

const abertos: Server[] = [];
after(() => {
  for (const s of abertos) s.close();
});
async function contra(defeito: Defeito, https = false): Promise<Saida> {
  const { server, url } = await criarServidor(defeito, https);
  abertos.push(server);
  return rodar([url]);
}

describe("check-deploy: servidor correto", () => {
  it("passa (código 0), sem nenhuma falha", async () => {
    const r = await contra("nenhum");
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /RESULTADO: tudo certo/);
    assert.match(r.out, /OK {5}content-security-policy: presente, bloqueando/);
    assert.doesNotMatch(r.out, /FALHA/);
  });

  it("testou as páginas do painel de verdade (GET e POST) e a rota inexistente", async () => {
    const r = await contra("nenhum");
    for (const rota of ["/admin", "/admin/livros", "/admin/livros/novo", "/admin/noticias/1", "/admin/senha", "/admin/imagens"]) {
      assert.ok(r.out.includes(`GET  ${rota}  ->  307 -> /login`), `faltou o GET de ${rota}\n${r.out}`);
      assert.ok(r.out.includes(`POST ${rota}  ->  307 -> /login`), `faltou o POST de ${rota}\n${r.out}`);
    }
    assert.match(r.out, /rota-que-nao-existe/);
    assert.match(r.out, /POST \/api\/admin\/upload sem Origin {2}-> {2}401/);
    assert.match(r.out, /POST \/api\/admin\/upload com Origin {2}-> {2}401/);
  });
});

describe("check-deploy: cada defeito reprova (código 1) e aponta o lugar", () => {
  const casos: [Defeito, RegExp][] = [
    ["pagina-vaza", /FALHA {2}GET {2}\/admin\/livros {2}-> {2}200: A PÁGINA ABRIU SEM LOGIN/],
    ["acao-vaza", /FALHA {2}POST \/admin\/autores {2}-> {2}200/],
    ["sem-proxy", /FALHA {2}GET {2}\/admin\/rota-que-nao-existe.*404/],
    ["html-redirect", /FALHA {2}GET {2}\/admin\/rota-que-nao-existe/],
    ["redireciona-para-home", /FALHA {2}GET {2}\/admin\/livros {2}-> {2}307 -> \/ \(esperado: \/login\)/],
    ["upload-aberto", /FALHA {2}POST \/api\/admin\/upload sem Origin {2}-> {2}200/],
    ["upload-com-origin", /FALHA {2}POST \/api\/admin\/upload com Origin {2}-> {2}200/],
    ["upload-get-ok", /FALHA {2}GET {2}\/api\/admin\/upload/],
    ["sem-csp", /FALHA {2}content-security-policy: ausente ou incompleta/],
    ["csp-fraca", /FALHA {2}content-security-policy: ausente ou incompleta/],
    ["csp-so-observando", /FALHA {2}content-security-policy: só em modo de observação \(Report-Only\)/],
    ["login-cacheavel", /FALHA {2}cache-control: \(ausente\)/],
    ["login-cache-publico", /FALHA {2}cache-control: public, max-age=3600/],
    ["html-redirect-outro", /FALHA {2}GET {2}\/admin\/livros {2}-> {2}200: A PÁGINA ABRIU SEM LOGIN/],
    ["erro-5xx-no-painel", /FALHA {2}GET {2}\/admin\/imagens {2}-> {2}500/],
  ];
  for (const [defeito, padrao] of casos) {
    it(`defeito "${defeito}"`, async () => {
      const r = await contra(defeito);
      assert.equal(r.code, 1, r.out);
      assert.match(r.out, padrao);
    });
  }

  it("em https, o HSTS é conferido: servidor correto passa", async () => {
    const r = await contra("nenhum", true);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /OK {5}strict-transport-security: max-age=31536000/);
  });

  it("em https, sem HSTS reprova", async () => {
    const r = await contra("sem-hsts", true);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /FALHA {2}strict-transport-security: \(ausente\)/);
  });

  it("em https, HSTS de 60 segundos reprova (esperado: pelo menos 1 ano)", async () => {
    const r = await contra("hsts-curto", true);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /FALHA {2}strict-transport-security: max-age=60/);
  });

  it("em http o HSTS não é cobrado (e o script avisa que não conferiu)", async () => {
    const r = await contra("sem-hsts", false);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /HSTS não conferido/);
  });

  it("200 com redirecionamento dentro do HTML é só aviso nas páginas (a falha vem da rota inexistente)", async () => {
    const r = await contra("html-redirect");
    assert.match(r.out, /AVISO {2}GET {2}\/admin\/livros {2}-> {2}200 \(HTML manda para \/login\)/);
  });

  it("um defeito não esconde os outros: todos os resultados continuam sendo impressos", async () => {
    const r = await contra("pagina-vaza");
    assert.match(r.out, /OK {5}GET {2}\/admin\/autores/);
    assert.match(r.out, /RESULTADO: 1 falha\(s\)/);
  });
});

describe("check-deploy: quando não dá para testar (código 2)", () => {
  it("home protegida por senha da hospedagem: recusa-se a concluir algo", async () => {
    const r = await contra("home-com-senha");
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /home respondeu status 401/);
    assert.doesNotMatch(r.out, /tudo certo/);
  });

  it("home com erro 500", async () => {
    const r = await contra("home-500");
    assert.equal(r.code, 2, r.out);
  });

  it("servidor fora do ar", async () => {
    const { server, url } = await criarServidor("nenhum");
    await new Promise((ok) => server.close(ok)); // porta fechada
    const r = await rodar([url]);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /sem resposta/);
  });

  it("sem endereço", async () => {
    const r = await rodar([]);
    assert.equal(r.code, 2);
    assert.match(r.out, /Uso: npm run check:deploy/);
  });

  it("endereço inválido ou de outro protocolo", async () => {
    for (const ruim of ["isto-nao-e-url", "ftp://exemplo.com", "javascript:alert(1)"]) {
      const r = await rodar([ruim]);
      assert.equal(r.code, 2, `${ruim}\n${r.out}`);
      assert.match(r.out, /Endereço inválido/);
    }
  });
});

describe("check-deploy: não derruba o Node no Windows", () => {
  // No Windows com Node 24, process.exit() depois de um fetch aborta o processo com o código
  // 3221226505 (libuv: UV_HANDLE_CLOSING) e os testes de código de saída falham. Isso só reproduz
  // no Windows, então aqui travamos a regra lendo o código do script.
  const fonte = readFileSync(SCRIPT, "utf8")
    .split("\n")
    .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)) // sem comentários
    .join("\n");

  it("nenhum process.exit() depois do primeiro fetch, a não ser a rede de segurança com timer", () => {
    const primeiroFetch = fonte.indexOf("fetch(");
    assert.ok(primeiroFetch > 0, "não achei o fetch no script");
    const saidas = [...fonte.matchAll(/process\.exit\(/g)].map((m) => m.index as number);
    assert.ok(saidas.length >= 1);
    for (const i of saidas.filter((i) => i > primeiroFetch)) {
      const linha = fonte.slice(fonte.lastIndexOf("\n", i) + 1, fonte.indexOf("\n", i));
      assert.match(linha, /setTimeout\(.*process\.exit\(.*\)\.unref\(\)/, `process.exit() solto depois do fetch: ${linha.trim()}`);
    }
  });

  it("o código de saída é definido por process.exitCode", () => {
    assert.match(fonte, /process\.exitCode = /);
  });
});
