# Testes (etapas 4, 5 e 6)

Rodam contra um servidor que imita o Cloudinary (`fake-cloudinary.ts`), que confere a
assinatura de cada requisição. **Não falam com o Cloudinary real.**

Precisam de um Postgres de **teste** (NUNCA o banco de produção): defina `DATABASE_URL`
e `DIRECT_URL` apontando para ele, com as migrations aplicadas e o seed rodado.

    NODE_ENV=development npm test        # serviços, upload, livros, parser do CLOUDINARY_URL

**Os testes NÃO leem o arquivo `.env`** (de propósito: assim não tocam, sem querer, no banco que o
site usa). Eles leem o `.env.test`, um arquivo só seu que o git ignora. Crie-o uma vez:

    Copy-Item .env.test.example .env.test      # depois abra e preencha DATABASE_URL e DIRECT_URL

Use um banco de TESTE (o branch `desenvolvimento` do Neon), nunca a produção: os testes criam e
apagam linhas. Os scripts `npm test`, `test:painel`, `test:livros` e `db:check` carregam o arquivo
sozinhos; uma variável já definida na janela do terminal vence a do arquivo. Sem `.env.test` e sem
`DATABASE_URL`, os testes tentam um Postgres local (`localhost:5432/arlivre_test`) que
normalmente não existe: o sintoma é `PrismaClientKnownRequestError` (`ECONNREFUSED`) logo no
começo. `npm run db:check` mostra qual banco está sendo usado e abre o erro.

Alternativa, sem arquivo (vale só para a janela atual), no PowerShell:

    Get-Content .env | ForEach-Object { if ($_ -match '^\s*(DATABASE_URL|DIRECT_URL)\s*=\s*"?([^"]*)"?\s*$') { Set-Item -Path "env:$($Matches[1])" -Value $Matches[2] } }
    $env:NODE_ENV = "development"
    ([uri]$env:DATABASE_URL).Host

Os testes de servidor (`endpoint`, `test:painel`, `test:livros`)
também exigem que o `npm run dev` esteja desligado: o Next 16 não aceita dois servidores de
desenvolvimento (nem um `next build` junto com um `next dev`) na mesma pasta.

Os testes do painel rodam contra o build de PRODUÇÃO, com o cache de 1 hora ligado, para
provar que o site (inclusive o menu) atualiza na hora ao salvar:

    npx next build
    npm run test:livros     # painel de livros
    npm run test:painel     # autores, coleções e notícias

Os testes que sobem servidor exigem as portas 3111, 3301 e 3302 livres. Se uma execução for
interrompida, libere-as no PowerShell:

    Get-NetTCPConnection -LocalPort 3111,3301,3302 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }

Se algum teste de servidor falhar logo na largada, a mensagem inclui a saída do servidor
(`server-helpers.ts`), sem endereços de banco. Se mexer no banco de
teste direto (fora do painel), refaça o `next build`: o cache em disco não sabe da mudança.

`certs/` guarda um certificado autoassinado usado só pelo servidor falso (o SDK do
Cloudinary só fala HTTPS). A chave ali não protege nada e não serve para mais nada.

## Testes de segurança (não precisam de banco nem de rede)

    npm run test:seguranca

- `security.test.ts`: links, HTML cru, cabeçalhos de segurança.
- `validations.test.ts`: formatos e limites dos formulários (imagens, textos, ids, ordem).
- `authz.test.ts`: lê o código e confirma que toda página, ação e rota do painel começa com
  `requireAdmin()` (ou `getAdmin()`). Se você criar uma ação nova e esquecer a checagem, falha.
  Se criar uma rota `/api` fora do painel, o teste pede que você decida de propósito
  (`ROTAS_API_PUBLICAS` em `authz-scan.ts`).
- `check-deploy.test.ts`: testa o `scripts/check-deploy.mjs` contra servidores de mentira.

## Conferir um deploy de verdade

    npm run check:deploy -- https://endereco-do-deploy

Faz requisições SEM login ao painel, ao upload e à home, e confere os cabeçalhos. Código de
saída 0 = tudo certo, 1 = falha, 2 = não deu para testar (site fora do ar ou com senha da Netlify).
