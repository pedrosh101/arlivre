# Ar Livre Edições

Site da editora Ar Livre, com catálogo de livros, coleções, autores, notícias e um painel para o cliente cadastrar o conteúdo sem depender de um desenvolvedor.

Publicado em https://arlivreeditora.com.br

## Tecnologias

- Next.js 16 (App Router), React 19, TypeScript e Tailwind CSS
- Postgres no Neon, com Prisma 6
- Login com next-auth 4 e senhas com bcrypt
- Validação com Zod
- Imagens no Cloudinary, tratadas com sharp
- Hospedagem na Netlify

## Como rodar

Requer Node 24.

1. `npm ci`
2. Crie um arquivo `.env` com as variáveis abaixo, usando um banco de **desenvolvimento**.
3. `npm run db:deploy` (cria as tabelas)
4. `npm run db:seed` (cadastra o conteúdo inicial que faltar)
5. `npm run admin:set-password` (cria o administrador)
6. `npm run dev` e abra http://localhost:3000 (painel em `/admin`)

| Variável | Para que serve |
|---|---|
| `DATABASE_URL` | Conexão com o banco usada pelo site (com pooler) |
| `DIRECT_URL` | Conexão direta, usada nas migrations |
| `NEXTAUTH_SECRET` | Assina o cookie de login; use um valor por ambiente |
| `NEXTAUTH_URL` | Endereço do site |
| `CLOUDINARY_URL` | Conta onde as imagens são guardadas |

Nunca envie o `.env` para o Git nem use dados de produção nele.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run test:seguranca` | Testes que não precisam de banco |
| `npm test` | Testes principais, incluindo os de banco |
| `npm run test:livros` / `npm run test:painel` | Testes HTTP; rode `npx next build` antes e desligue o `npm run dev` |
| `npm run lint` | Análise do código |
| `npm run db:check` | Diagnostica a conexão com o banco |
| `npm run db:inventario` | Mostra o conteúdo do banco, só leitura |
| `npm run check:deploy -- URL` | Confere a segurança de um site publicado |

Os testes usam o `.env.test` (modelo em `.env.test.example`), sempre com um banco de teste.

## Estrutura

- `src/app`: páginas públicas, painel (`admin`) e rotas de API
- `src/server`: acesso ao banco, autenticação e imagens
- `src/lib`: validações e utilitários
- `prisma`: modelo do banco, migrations e conteúdo inicial
- `scripts` e `tests`: manutenção e testes

## Publicação

A Netlify publica a branch `main` automaticamente, e cada Pull Request ganha um deploy preview. Produção usa o banco principal; previews e outras branches usam o de desenvolvimento.

## Segurança

Toda página, ação e rota do painel precisa conferir o administrador no servidor (`requireAdmin()` ou `getAdmin()`). O `proxy.ts` não substitui essa verificação.
