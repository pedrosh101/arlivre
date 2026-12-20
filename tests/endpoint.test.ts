import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { after, before, describe, it } from "node:test";
import sharp from "sharp";
import { startFake, type Fake } from "./fake-cloudinary";
import { DETACH_SERVER, stopServer, waitForServer } from "./server-helpers";

const CLOUD = "testcloud", KEY = "123456789012345", SECRET = "s3cr3t-abcDEF_ghi";
const PORT = 3111, BASE = `http://localhost:${PORT}`;
const EMAIL = "teste@arlivre.test", PASS = "senha-de-teste-12345";
// Mesmo padrão dos outros testes: usa o DATABASE_URL da sessão e só cai no Postgres local se não houver.
const DB = process.env.DATABASE_URL ?? "postgresql://arlivre:arlivre@localhost:5432/arlivre_test";

let fake: Fake;
let server: ChildProcess;
let output = "";
let cookie = "";
let dbClient: { $disconnect(): Promise<void>; user: { deleteMany(a: object): Promise<unknown> } };

const jpeg = (w: number, h: number) =>
  sharp({ create: { width: w, height: h, channels: 3, background: "#c81e5a" } }).jpeg().toBuffer();

function upload(file: Buffer | null, opts: { name?: string; type?: string; headers?: Record<string, string>; cookie?: string | null } = {}) {
  const body = new FormData();
  if (file) body.append("file", new Blob([new Uint8Array(file)], { type: opts.type ?? "image/jpeg" }), opts.name ?? "foto.jpg");
  const headers: Record<string, string> = { Origin: BASE, ...opts.headers };
  const c = opts.cookie === undefined ? cookie : opts.cookie;
  if (c) headers.Cookie = c;
  return fetch(`${BASE}/api/admin/upload`, { method: "POST", body, headers });
}

async function assertPortFree() {
  const busy = await fetch(BASE).then(() => true, () => false);
  assert.ok(!busy, `a porta ${PORT} já está em uso: há um servidor antigo rodando (feche-o antes de testar)`);
}

before(async () => {
  fake = await startFake(CLOUD, KEY, SECRET);
  const env = {
    ...process.env,
    NODE_ENV: undefined,
    DATABASE_URL: DB,
    DIRECT_URL: DB,
    NEXTAUTH_SECRET: "0123456789012345678901234567890123456789",
    NEXTAUTH_URL: BASE,
    CLOUDINARY_URL: `cloudinary://${KEY}:${SECRET}@${CLOUD}`,
    CLOUDINARY_TEST_PREFIX: fake.url,
    NODE_TLS_REJECT_UNAUTHORIZED: "0",
  } as unknown as NodeJS.ProcessEnv;
  Object.assign(process.env, env);

  // cria o administrador de teste
  const { db } = await import("../src/server/db");
  const { hashPassword } = await import("../src/server/auth/password");
  dbClient = db as unknown as typeof dbClient;
  await db.user.deleteMany({ where: { email: EMAIL } });
  await db.user.create({ data: { email: EMAIL, passwordHash: await hashPassword(PASS), role: "ADMIN", active: true } });

  await assertPortFree();
  // Processo próprio (detached) para encerrar o servidor INTEIRO no fim: matar só o "npx" deixaria o
  // next-server vivo na porta, e a próxima execução falaria com um servidor antigo.
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-p", String(PORT)], {
    env,
    stdio: ["ignore", "pipe", "pipe"],
    detached: DETACH_SERVER,
    windowsHide: true,
  });
  server.stdout!.on("data", (d) => (output += d));
  server.stderr!.on("data", (d) => (output += d));
  await waitForServer({ url: `${BASE}/login`, child: server, getOutput: () => output, timeoutMs: 240_000, intervalMs: 1000 });

  // login real (fluxo do next-auth)
  const csrfRes = await fetch(`${BASE}/api/auth/csrf`);
  const jar = (csrfRes.headers.getSetCookie() ?? []).map((c) => c.split(";")[0]);
  const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
  const res = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: "POST",
    redirect: "manual",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: jar.join("; ") },
    body: new URLSearchParams({ csrfToken, email: EMAIL, password: PASS, json: "true" }),
  });
  const all = [...jar, ...res.headers.getSetCookie().map((c) => c.split(";")[0])];
  cookie = all.join("; ");
  assert.ok(/session-token/.test(cookie), "login não gerou cookie de sessão");
});

after(async () => {
  stopServer(server);
  // Cada passo roda mesmo que o anterior falhe: se o banco estiver fora do ar, o servidor falso
  // do Cloudinary ainda precisa fechar, senão o processo de teste nunca termina.
  try {
    await dbClient?.user.deleteMany({ where: { email: EMAIL } });
  } finally {
    try {
      await dbClient?.$disconnect();
    } finally {
      await fake?.close();
    }
  }
});

describe("POST /api/admin/upload", () => {
  it("sem login: 401 e nada vai ao Cloudinary", async () => {
    const n = fake.log.length;
    const r = await upload(await jpeg(100, 100), { cookie: null });
    assert.equal(r.status, 401);
    assert.equal(fake.log.length, n);
  });

  it("com cookie lixo: 401", async () => {
    const r = await upload(await jpeg(100, 100), { cookie: "next-auth.session-token=lixo" });
    assert.equal(r.status, 401);
  });

  it("origem de outro site: 403", async () => {
    const r = await upload(await jpeg(100, 100), { headers: { Origin: "https://evil.example" } });
    assert.equal(r.status, 403);
  });

  it("sem Origin: 403", async () => {
    const body = new FormData();
    body.append("file", new Blob([new Uint8Array(await jpeg(50, 50))]), "a.jpg");
    const r = await fetch(`${BASE}/api/admin/upload`, { method: "POST", body, headers: { Cookie: cookie } });
    assert.equal(r.status, 403);
  });

  it("envio válido: 200, URL do Cloudinary da conta, WebP reduzido, assinatura conferida", async () => {
    const r = await upload(await jpeg(3200, 1800));
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("cache-control"), "no-store");
    const j = (await r.json()) as { url: string; publicId: string; width: number; height: number };
    assert.ok(j.url.startsWith(`https://res.cloudinary.com/${CLOUD}/`), j.url);
    assert.match(j.publicId, /^arlivre\//);
    assert.deepEqual([j.width, j.height], [2000, 1125]);
    const stored = fake.store.get(j.publicId)!;
    assert.equal((await sharp(stored.bytes).metadata()).format, "webp");
    assert.equal(fake.log.filter((l) => l.method === "POST").at(-1)?.signed, true);
  });

  it("o nome original do arquivo não vai para o Cloudinary", async () => {
    const r = await upload(await jpeg(100, 100), { name: "minha-foto-pessoal-IMG_0001.jpg" });
    const j = (await r.json()) as { publicId: string };
    assert.ok(!j.publicId.includes("IMG_0001"));
  });

  it("SVG (mesmo declarado image/jpeg): 400", async () => {
    const r = await upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), { name: "a.jpg", type: "image/jpeg" });
    assert.equal(r.status, 400);
  });

  it("GIF: 400", async () => {
    const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: "#000" } }).gif().toBuffer();
    assert.equal((await upload(gif, { name: "a.gif", type: "image/gif" })).status, 400);
  });

  it("texto disfarçado de .jpg: 400", async () => {
    assert.equal((await upload(Buffer.from("não sou imagem"), { name: "a.jpg" })).status, 400);
  });

  it("sem arquivo: 400", async () => {
    assert.equal((await upload(null)).status, 400);
  });

  it("acima de 4 MB: 413 e nada vai ao Cloudinary", async () => {
    const n = fake.log.length;
    const r = await upload(Buffer.alloc(5 * 1024 * 1024, 1));
    assert.equal(r.status, 413);
    assert.equal(fake.log.length, n);
  });

  it("falha do Cloudinary: 502 com mensagem limpa, sem chave/segredo na resposta nem nos logs do servidor", async () => {
    fake.mode.fail = 401;
    try {
      const r = await upload(await jpeg(100, 100));
      assert.equal(r.status, 502);
      const text = await r.text();
      assert.ok(!text.includes(SECRET) && !text.includes(KEY));
    } finally {
      fake.mode.fail = null;
    }
    await new Promise((r) => setTimeout(r, 500));
    assert.ok(!output.includes(SECRET), "log do servidor vaza o segredo");
    assert.ok(!output.includes(KEY), "log do servidor vaza a chave");
  });

  it("GET não é permitido: 405", async () => {
    assert.equal((await fetch(`${BASE}/api/admin/upload`, { headers: { Cookie: cookie } })).status, 405);
  });
});

describe("painel de imagens", () => {
  it("sem login, /admin/imagens redireciona para o login", async () => {
    const r = await fetch(`${BASE}/admin/imagens`, { redirect: "manual" });
    assert.ok([302, 307].includes(r.status));
    assert.match(r.headers.get("location") ?? "", /\/login/);
  });

  it("logado, lista as imagens enviadas", async () => {
    const r = await fetch(`${BASE}/admin/imagens`, { headers: { Cookie: cookie } });
    assert.equal(r.status, 200);
    const html = await r.text();
    assert.match(html, /Imagens/);
    assert.ok(html.includes(`res.cloudinary.com/${CLOUD}/image/upload/`));
    assert.match(html, /Apagar/);
  });
});
