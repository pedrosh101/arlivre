/**
 * Ajudantes dos testes que sobem um servidor Next de verdade (endpoint, panel-http, books-http).
 * Existem por causa de dois problemas vistos no Windows:
 *  1. process.kill(-pid) só funciona em Linux/Mac; no Windows o servidor ficava vivo e o teste
 *     nunca terminava (ou a próxima rodada achava a porta ocupada). Aqui usamos taskkill /T.
 *  2. A espera pelo servidor ignorava que ele podia ter morrido logo na largada (porta, bloqueio
 *     .next/dev/lock, erro de banco...) e só falhava depois de 30 a 120 s, sem mostrar o motivo.
 */
import type { ChildProcess } from "node:child_process";
import { spawnSync } from "node:child_process";

/**
 * Passar em `detached` ao criar o servidor. Em Linux/Mac ele precisa de grupo próprio para
 * stopServer matar a árvore inteira. No Windows NÃO: um processo "detached" fica sem console, e os
 * filhos dele (o next-server) abrem uma janela de terminal própria; lá o taskkill /T já basta.
 */
export const DETACH_SERVER = process.platform !== "win32";

/** Encerra o servidor e todos os processos filhos dele. Nunca lança erro. */
export function stopServer(child: ChildProcess | undefined): void {
  if (!child?.pid) return;
  try {
    if (process.platform === "win32") {
      // /T = a árvore inteira (npx -> next -> next-server), /F = sem pedir licença
      spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    } else {
      process.kill(-child.pid, "SIGTERM"); // o servidor foi criado com detached: true (grupo próprio)
    }
  } catch {
    // já tinha encerrado
  }
}

/** Fim da saída do servidor, sem endereços de banco (podem ter senha). */
export function tailOfOutput(output: string, max = 2000): string {
  const limpo = output.replace(/postgres(?:ql)?:\/\/[^\s'"`]+/gi, "postgresql://***");
  return limpo.length > max ? "…" + limpo.slice(-max) : limpo;
}

/**
 * Espera `url` responder com sucesso. Falha logo, com a saída do servidor, se o processo
 * encerrar antes disso; e falha com a saída ao estourar o prazo.
 */
export async function waitForServer(opts: {
  url: string;
  child: ChildProcess;
  getOutput: () => string;
  timeoutMs: number;
  intervalMs?: number;
}): Promise<void> {
  const { url, child, getOutput, timeoutMs, intervalMs = 500 } = opts;
  const inicio = Date.now();
  while (Date.now() - inicio < timeoutMs) {
    if (!child.pid || child.exitCode !== null || child.signalCode !== null) {
      throw new Error(
        `o servidor de teste encerrou sozinho (código ${child.exitCode ?? child.signalCode ?? "não iniciou"}).\n` +
          `Saída do servidor:\n${tailOfOutput(getOutput())}`,
      );
    }
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // ainda não subiu
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(
    `o servidor de teste não respondeu em ${Math.round(timeoutMs / 1000)} s (${url}).\n` +
      `Saída do servidor:\n${tailOfOutput(getOutput())}`,
  );
}
