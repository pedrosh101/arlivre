# Testes (etapas 4, 5 e 6)

Rodam contra um servidor que imita o Cloudinary (`fake-cloudinary.ts`), que confere a
assinatura de cada requisição. **Não falam com o Cloudinary real.**

Precisam de um Postgres de **teste** (NUNCA o banco de produção): defina `DATABASE_URL`
e `DIRECT_URL` apontando para ele, com as migrations aplicadas e o seed rodado.

    NODE_ENV=development npm test        # serviços, upload, livros, parser do CLOUDINARY_URL

Os testes do painel rodam contra o build de PRODUÇÃO, com o cache de 1 hora ligado, para
provar que o site (inclusive o menu) atualiza na hora ao salvar:

    npx next build
    npm run test:livros     # painel de livros
    npm run test:painel     # autores, coleções e notícias

Os testes que sobem servidor exigem as portas 3111, 3301 e 3302 livres. Se mexer no banco de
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
