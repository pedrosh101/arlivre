/**
 * Testa tests/server-helpers.ts com processos de verdade (sem banco, sem Next).
 * Roda no Windows, Mac e Linux. Rodar: npm run test:seguranca
 */
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DETACH_SERVER, stopServer, tailOfOutput, waitForServer } from "./server-helpers";

const freePort = () =>
  new Promise<number>((ok) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => ok(port));
    });
  });

/** Sobe um processo Node do jeito que os testes sobem o Next: em grupo próprio, saída capturada. */
function subir(codigo: string, env: Record<string, string> = {}) {
  let output = "";
  const child: ChildProcess = spawn(process.execPath, ["-e", codigo], {
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
    detached: DETACH_SERVER,
    windowsHide: true,
  });
  child.stdout!.on("data", (d) => (output += d));
  child.stderr!.on("data", (d) => (output += d));
  return { child, getOutput: () => output };
}

const SERVIDOR = `require("http").createServer((q,r)=>r.end("ok")).listen(Number(process.env.P),"127.0.0.1",()=>console.log("pronto"))`;
const portaViva = (port: number) => fetch(`http://127.0.0.1:${port}/`).then(() => true, () => false);

describe("waitForServer / stopServer", () => {
  it("espera o servidor subir e stopServer encerra de verdade (a porta fica livre)", async () => {
    const port = await freePort();
    const { child, getOutput } = subir(SERVIDOR, { P: String(port) });
    try {
      await waitForServer({ url: `http://127.0.0.1:${port}/`, child, getOutput, timeoutMs: 15_000, intervalMs: 100 });
      assert.ok(await portaViva(port), "o servidor deveria estar respondendo");
    } finally {
      stopServer(child);
    }
    // o encerramento é assíncrono no sistema operacional: dá um pequeno prazo
    let viva = true;
    for (let i = 0; i < 50 && viva; i++) {
      viva = await portaViva(port);
      if (viva) await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(viva, false, "a porta continuou ocupada depois do stopServer");
  });

  it("stopServer encerra a ÁRVORE inteira, não só o processo de cima (como npx -> next -> next-server)", async () => {
    const port = await freePort();
    // O processo de cima só cria um filho (o servidor) e fica vivo, como o npx faz com o Next.
    const pai = `require("child_process").spawn(process.execPath,["-e",${JSON.stringify(SERVIDOR)}],{stdio:"inherit"}); setInterval(()=>{},1000)`;
    const { child, getOutput } = subir(pai, { P: String(port) });
    try {
      await waitForServer({ url: `http://127.0.0.1:${port}/`, child, getOutput, timeoutMs: 15_000, intervalMs: 100 });
    } finally {
      stopServer(child);
    }
    let viva = true;
    for (let i = 0; i < 50 && viva; i++) {
      viva = await portaViva(port);
      if (viva) await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(viva, false, "o processo filho (o servidor de verdade) continuou vivo");
  });

  it("servidor que responde erro 500 não conta como pronto", async () => {
    const port = await freePort();
    const { child, getOutput } = subir(
      `require("http").createServer((q,r)=>{r.statusCode=500;r.end("erro")}).listen(Number(process.env.P),"127.0.0.1")`,
      { P: String(port) },
    );
    try {
      await assert.rejects(
        waitForServer({ url: `http://127.0.0.1:${port}/`, child, getOutput, timeoutMs: 1_500, intervalMs: 100 }),
        (e: Error) => /não respondeu/.test(e.message),
      );
    } finally {
      stopServer(child);
    }
  });

  it("servidor que encerra na largada: falha NA HORA, com o código e a saída", async () => {
    const { child, getOutput } = subir(`console.error("deu ruim ao abrir"); process.exit(3)`);
    const t0 = Date.now();
    await assert.rejects(
      waitForServer({ url: "http://127.0.0.1:9/", child, getOutput, timeoutMs: 20_000, intervalMs: 100 }),
      (e: Error) => /encerrou sozinho \(código 3\)/.test(e.message) && /deu ruim ao abrir/.test(e.message),
    );
    assert.ok(Date.now() - t0 < 5_000, `demorou ${Date.now() - t0} ms: deveria falhar assim que o processo saísse`);
  });

  it("servidor vivo que nunca responde: falha no prazo, com a saída", async () => {
    const { child, getOutput } = subir(`console.log("ligado mas mudo"); setInterval(()=>{},1000)`);
    try {
      await assert.rejects(
        waitForServer({ url: "http://127.0.0.1:9/", child, getOutput, timeoutMs: 1_500, intervalMs: 100 }),
        (e: Error) => /não respondeu em 2 s/.test(e.message) && /ligado mas mudo/.test(e.message),
      );
    } finally {
      stopServer(child);
    }
  });

  it("a saída mostrada não vaza endereço de banco com senha", async () => {
    const { child, getOutput } = subir(`console.error("falha em postgresql://dono:SENHA-SECRETA@ep-x.neon.tech/db?sslmode=require"); process.exit(1)`);
    await assert.rejects(
      waitForServer({ url: "http://127.0.0.1:9/", child, getOutput, timeoutMs: 20_000, intervalMs: 100 }),
      (e: Error) => !/SENHA-SECRETA|ep-x\.neon\.tech/.test(e.message) && /postgresql:\/\/\*\*\*/.test(e.message),
    );
  });

  it("stopServer aceita processo inexistente ou já encerrado sem lançar erro", () => {
    assert.doesNotThrow(() => stopServer(undefined));
    const { child } = subir(`process.exit(0)`);
    return new Promise<void>((ok) => child.on("exit", () => { assert.doesNotThrow(() => stopServer(child)); ok(); }));
  });
});

describe("tailOfOutput", () => {
  it("corta o começo e avisa", () => {
    const r = tailOfOutput("a".repeat(5000) + "FIM", 100);
    assert.equal(r.length, 101);
    assert.ok(r.startsWith("…") && r.endsWith("FIM"));
  });
  it("troca endereços postgres/postgresql por ***", () => {
    assert.equal(tailOfOutput("x postgres://u:p@h/d y postgresql://u:p@h/d"), "x postgresql://*** y postgresql://***");
  });
  it("texto curto passa sem mudança", () => {
    assert.equal(tailOfOutput("ok"), "ok");
  });
});

describe("servidores de teste: sem detached fixo", () => {
  it("nenhum teste usa 'detached: true' (no Windows isso abre uma janela de terminal por servidor)", () => {
    for (const f of ["endpoint", "panel-http", "books-http"]) {
      const fonte = readFileSync(join(__dirname, `${f}.test.ts`), "utf8");
      assert.doesNotMatch(fonte, /detached:\s*true/, `${f}.test.ts`);
      assert.match(fonte, /detached:\s*DETACH_SERVER/, `${f}.test.ts`);
    }
  });
  it("DETACH_SERVER é falso só no Windows", () => {
    assert.equal(DETACH_SERVER, process.platform !== "win32");
  });
});
