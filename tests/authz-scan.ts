/**
 * Leitor estático das regras de autorização (usa o compilador do TypeScript para ler o código).
 * Quem usa: tests/authz.test.ts. Não executa nada do projeto: só lê o texto dos arquivos.
 *
 * As regras (todas valem para o código em src/):
 *  1. page.tsx e layout.tsx de src/app/admin: a função exportada por padrão precisa ser async
 *     e o PRIMEIRO await dela precisa ser `requireAdmin()`.
 *  2. Todo arquivo "use server" precisa estar em src/app/admin, e em cada função exportada dele
 *     o primeiro await precisa ser `requireAdmin()`.
 *  3. Nenhuma "use server" dentro de função (ação embutida): ela não seria vista pela regra 2.
 *  4. Rotas (route.ts) em src/app/api/admin: cada método HTTP exportado começa com
 *     `requireAdmin()` ou com `getAdmin()` seguido de `if (!admin) return ...`.
 *  5. Só existem as rotas /api conhecidas (a lista abaixo). Rota nova obriga a decidir aqui.
 */
import ts from "typescript";

export type Sources = Record<string, string>; // caminho (com "/") => texto do arquivo

/** Rotas /api que existem e não são do painel. Toda rota nova precisa entrar aqui de propósito. */
export const ROTAS_API_PUBLICAS = new Set(["src/app/api/auth/[...nextauth]/route.ts"]);

const METODOS_HTTP = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);

export type Counts = { pages: number; layouts: number; actionFiles: number; actionFunctions: number; routes: number };
export type ScanResult = { problems: string[]; counts: Counts };

type Fn = ts.FunctionDeclaration | ts.ArrowFunction | ts.FunctionExpression;

const parse = (path: string, text: string) =>
  ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

const hasExportModifier = (n: ts.Node) =>
  ts.canHaveModifiers(n) && (ts.getModifiers(n) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
const hasDefaultModifier = (n: ts.Node) =>
  ts.canHaveModifiers(n) && (ts.getModifiers(n) ?? []).some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);
const isAsync = (n: Fn) => (ts.getModifiers(n) ?? []).some((m) => m.kind === ts.SyntaxKind.AsyncKeyword);

/** Diretiva "use server" no topo do arquivo? */
function hasUseServerDirective(sf: ts.SourceFile): boolean {
  for (const st of sf.statements) {
    if (ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression)) {
      if (st.expression.text === "use server") return true;
      continue; // outras diretivas ("use client") não impedem
    }
    break;
  }
  return false;
}

/** Funções exportadas do arquivo: nome => função. O export default usa o nome "default". */
function exportedFunctions(sf: ts.SourceFile): { name: string; fn: Fn }[] {
  const out: { name: string; fn: Fn }[] = [];
  for (const st of sf.statements) {
    if (ts.isFunctionDeclaration(st) && hasExportModifier(st)) {
      out.push({ name: hasDefaultModifier(st) ? "default" : (st.name?.text ?? "default"), fn: st });
    } else if (ts.isVariableStatement(st) && hasExportModifier(st)) {
      for (const d of st.declarationList.declarations) {
        const init = d.initializer;
        if (init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) && ts.isIdentifier(d.name)) {
          out.push({ name: d.name.text, fn: init });
        }
      }
    } else if (ts.isExportAssignment(st) && !st.isExportEquals) {
      const e = st.expression;
      if (ts.isArrowFunction(e) || ts.isFunctionExpression(e)) out.push({ name: "default", fn: e });
    }
  }
  return out;
}

/** Nome da função chamada em `f(...)`, ou null. */
const calleeName = (e: ts.Expression): string | null =>
  ts.isCallExpression(e) && ts.isIdentifier(e.expression) ? e.expression.text : null;

/**
 * Acha o primeiro `await` do corpo (na ordem em que aparece no texto), sem entrar em funções
 * internas, e o comando de nível mais alto do corpo que o contém.
 */
function firstAwait(fn: Fn): { aw: ts.AwaitExpression; top: ts.Statement } | null {
  const body = fn.body;
  if (!body || !ts.isBlock(body)) return null;
  for (const top of body.statements) {
    let found: ts.AwaitExpression | null = null;
    const visit = (n: ts.Node) => {
      if (found) return;
      if (n !== top && (ts.isFunctionLike(n) || ts.isClassLike(n))) return; // await de função interna não conta
      if (ts.isAwaitExpression(n)) {
        found = n;
        return;
      }
      ts.forEachChild(n, visit);
    };
    visit(top);
    if (found) return { aw: found, top };
  }
  return null;
}

/** O primeiro await de `fn` é `await <alvo>()` num comando simples (não dentro de if/try/loop)? */
function startsWithAwaitOf(fn: Fn, targets: string[]): { ok: boolean; why?: string; varName?: string; index?: number } {
  if (!isAsync(fn)) return { ok: false, why: "a função não é async" };
  const first = firstAwait(fn);
  if (!first) return { ok: false, why: "não tem nenhum await" };
  const call = calleeName(first.aw.expression);
  if (!call || !targets.includes(call)) {
    return { ok: false, why: `o primeiro await é ${call ? `${call}()` : "outra coisa"}, e deveria ser ${targets.join("() ou ")}()` };
  }
  const top = first.top;
  let varName: string | undefined;
  if (ts.isExpressionStatement(top) && top.expression === first.aw) {
    // await requireAdmin();
  } else if (
    ts.isVariableStatement(top) &&
    top.declarationList.declarations.length === 1 &&
    top.declarationList.declarations[0].initializer === first.aw
  ) {
    const name = top.declarationList.declarations[0].name;
    if (ts.isIdentifier(name)) varName = name.text;
  } else {
    return { ok: false, why: `${call}() está dentro de um comando maior (if, try, expressão...), então pode ser pulado` };
  }
  const stmts = (fn.body as ts.Block).statements;
  return { ok: true, varName, index: stmts.indexOf(top) };
}

/** `if (!admin) return ...;` logo depois do getAdmin(). */
function guardsNull(fn: Fn, varName: string, index: number): boolean {
  const next = (fn.body as ts.Block).statements[index + 1];
  if (!next || !ts.isIfStatement(next) || next.elseStatement) return false;
  const c = next.expression;
  const negated =
    ts.isPrefixUnaryExpression(c) && c.operator === ts.SyntaxKind.ExclamationToken && ts.isIdentifier(c.operand) && c.operand.text === varName;
  if (!negated) return false;
  const t = next.thenStatement;
  if (ts.isReturnStatement(t)) return true;
  return ts.isBlock(t) && t.statements.some((s) => ts.isReturnStatement(s) || ts.isThrowStatement(s));
}

/** Procura "use server" dentro de funções (ações embutidas). */
function inlineUseServer(sf: ts.SourceFile): number {
  let n = 0;
  const visit = (node: ts.Node) => {
    if (ts.isFunctionLike(node) && "body" in node && node.body && ts.isBlock(node.body)) {
      for (const st of node.body.statements) {
        if (ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression)) {
          if (st.expression.text === "use server") n += 1;
          continue;
        }
        break;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return n;
}

export function scanAuthorization(files: Sources): ScanResult {
  const problems: string[] = [];
  const counts: Counts = { pages: 0, layouts: 0, actionFiles: 0, actionFunctions: 0, routes: 0 };
  const paths = Object.keys(files).sort();

  for (const path of paths) {
    if (!/^src\/.*\.(ts|tsx)$/.test(path)) continue;
    const sf = parse(path, files[path]);
    const emAdmin = path.startsWith("src/app/admin/");
    const base = path.slice(path.lastIndexOf("/") + 1);

    // Regra 3: ação embutida
    const embutidas = inlineUseServer(sf);
    if (embutidas > 0) {
      problems.push(`${path}: tem "use server" dentro de uma função (ação embutida). Mova para um arquivo actions.ts em src/app/admin.`);
    }

    // Regra 2: arquivos "use server"
    if (hasUseServerDirective(sf)) {
      if (!emAdmin) {
        problems.push(`${path}: arquivo "use server" fora de src/app/admin. Toda ação do servidor precisa ficar no painel, com requireAdmin().`);
      } else {
        counts.actionFiles += 1;
        const fns = exportedFunctions(sf);
        if (fns.length === 0) problems.push(`${path}: arquivo "use server" sem nenhuma função exportada que eu consiga ler.`);
        for (const { name, fn } of fns) {
          counts.actionFunctions += 1;
          const r = startsWithAwaitOf(fn, ["requireAdmin"]);
          if (!r.ok) problems.push(`${path}: ação ${name}: ${r.why}.`);
        }
        // Qualquer outro tipo de export (const não-função, re-export) escaparia da regra.
        for (const st of sf.statements) {
          if (ts.isExportDeclaration(st)) {
            const tipoSo = st.isTypeOnly;
            if (!tipoSo) problems.push(`${path}: "export { ... }" em arquivo "use server" não é verificado. Exporte as funções direto.`);
          }
        }
      }
    }

    // Regra 1: páginas e layouts do painel
    if (emAdmin && (base === "page.tsx" || base === "layout.tsx")) {
      if (base === "page.tsx") counts.pages += 1;
      else counts.layouts += 1;
      const padrao = exportedFunctions(sf).find((f) => f.name === "default");
      if (!padrao) {
        problems.push(`${path}: não achei a função exportada por padrão.`);
      } else {
        const r = startsWithAwaitOf(padrao.fn, ["requireAdmin"]);
        if (!r.ok) problems.push(`${path}: ${r.why}.`);
      }
    }

    // Regras 4 e 5: rotas
    if (/^src\/app\/api\/.*\/route\.ts$/.test(path)) {
      counts.routes += 1;
      if (path.startsWith("src/app/api/admin/")) {
        const metodos = exportedFunctions(sf).filter((f) => METODOS_HTTP.has(f.name));
        if (metodos.length === 0) problems.push(`${path}: rota do painel sem método HTTP exportado que eu consiga ler.`);
        for (const { name, fn } of metodos) {
          const r = startsWithAwaitOf(fn, ["requireAdmin", "getAdmin"]);
          if (!r.ok) {
            problems.push(`${path}: ${name}: ${r.why}.`);
          } else if (calleeName((firstAwait(fn) as { aw: ts.AwaitExpression }).aw.expression) === "getAdmin") {
            if (!r.varName || !guardsNull(fn, r.varName, r.index as number)) {
              problems.push(`${path}: ${name}: depois de getAdmin() o próximo comando precisa ser "if (!admin) return ...".`);
            }
          }
        }
      } else if (!ROTAS_API_PUBLICAS.has(path)) {
        problems.push(`${path}: rota /api nova e fora de src/app/api/admin. Mova para api/admin (com login) ou, se for pública de propósito, acrescente em ROTAS_API_PUBLICAS.`);
      }
    }
  }
  return { problems, counts };
}
