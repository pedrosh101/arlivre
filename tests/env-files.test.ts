/**
 * Garante que o arquivo de variáveis dos testes (.env.test) nunca vá parar no git e que os
 * scripts de banco o carreguem. Sem banco, sem rede. Rodar: npm run test:seguranca
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

const raiz = join(__dirname, "..");
const ler = (f: string) => readFileSync(join(raiz, f), "utf8");

describe(".env.test", () => {
  it("o .gitignore ignora .env.test (a URL do banco de teste não pode ser commitada)", () => {
    const linhas = ler(".gitignore").split(/\r?\n/).map((l) => l.trim());
    assert.ok(linhas.includes(".env.test"), ".env.test não está no .gitignore");
  });

  it("o .env.test.example existe, só com valores de exemplo e o aviso sobre produção", () => {
    assert.ok(existsSync(join(raiz, ".env.test.example")));
    const t = ler(".env.test.example");
    assert.match(t, /^DATABASE_URL="SUBSTITUA/m);
    assert.match(t, /^DIRECT_URL="SUBSTITUA/m);
    assert.match(t, /NUNCA o "main"/);
    assert.doesNotMatch(t, /postgres(ql)?:\/\/[^\s"]+:[^\s"]+@/i, "o exemplo não pode ter uma URL de banco com senha");
  });

  it("test, test:painel, test:livros e db:check carregam o .env.test; test:seguranca não precisa", () => {
    const { scripts } = JSON.parse(ler("package.json")) as { scripts: Record<string, string> };
    for (const nome of ["test", "test:painel", "test:livros", "db:check"]) {
      assert.match(scripts[nome], /--env-file-if-exists=\.env\.test/, nome);
    }
    assert.doesNotMatch(scripts["test:seguranca"], /--env-file/);
  });

  describe("como o Node carrega o arquivo (--env-file-if-exists)", () => {
    const dir = mkdtempSync(join(tmpdir(), "arlivre-env-"));
    const arquivo = join(dir, ".env.test");
    writeFileSync(arquivo, 'ARLIVRE_X="do-arquivo"\nARLIVRE_Y=so-no-arquivo\n# comentario\n');
    const rodar = (flag: string, env: Record<string, string> = {}) =>
      spawnSync(process.execPath, [flag, "-e", "console.log(process.env.ARLIVRE_X + '|' + process.env.ARLIVRE_Y)"], {
        encoding: "utf8",
        env: { ...process.env, ARLIVRE_X: "", ARLIVRE_Y: "", ...env },
      });

    it("lê as variáveis do arquivo (com aspas e sem)", () => {
      // as variáveis vazias do ambiente não contam como "definidas" para o teste abaixo
      const r = spawnSync(process.execPath, [`--env-file-if-exists=${arquivo}`, "-e", "console.log(process.env.ARLIVRE_X + '|' + process.env.ARLIVRE_Y)"], {
        encoding: "utf8",
        env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("ARLIVRE_"))) as NodeJS.ProcessEnv,
      });
      assert.equal(r.stdout.trim(), "do-arquivo|so-no-arquivo");
    });

    it("uma variável já definida na sessão vence a do arquivo", () => {
      const r = spawnSync(process.execPath, [`--env-file-if-exists=${arquivo}`, "-e", "console.log(process.env.ARLIVRE_X)"], {
        encoding: "utf8",
        env: { ...process.env, ARLIVRE_X: "da-sessao" },
      });
      assert.equal(r.stdout.trim(), "da-sessao");
    });

    it("sem o arquivo, não dá erro (quem não criou o .env.test só perde o atalho)", () => {
      const r = rodar(`--env-file-if-exists=${join(dir, "nao-existe")}`);
      assert.equal(r.status, 0);
    });
  });
});
