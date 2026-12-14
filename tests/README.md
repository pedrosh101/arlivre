# Testes (etapas 4 e 5)

Rodam contra um servidor que imita o Cloudinary (`fake-cloudinary.ts`), que confere a
assinatura de cada requisição. **Não falam com o Cloudinary real.**

Precisam de um Postgres de **teste** (NUNCA o banco de produção): defina `DATABASE_URL`
e `DIRECT_URL` apontando para ele, com as migrations aplicadas e o seed rodado.

    NODE_ENV=development npm test        # serviços, upload, livros, parser do CLOUDINARY_URL

O teste do painel de livros (`npm run test:livros`) roda contra o build de PRODUÇÃO,
com o cache de 1 hora ligado, para provar que o site atualiza na hora ao salvar:

    npx next build
    npm run test:livros

Os dois testes que sobem servidor exigem as portas 3111 e 3301 livres.

`certs/` guarda um certificado autoassinado usado só pelo servidor falso (o SDK do
Cloudinary só fala HTTPS). A chave ali não protege nada e não serve para mais nada.
