# Testes da etapa 4 (imagens)

Rodam contra um servidor que imita o Cloudinary (`fake-cloudinary.ts`) e conferem a
assinatura de cada requisição. **Não falam com o Cloudinary real.**

Precisam de um Postgres de teste (NUNCA o banco de produção): defina `DATABASE_URL`
e `DIRECT_URL` apontando para ele, com as migrations aplicadas e o seed rodado.

    NODE_ENV=development npm test

`certs/` guarda um certificado autoassinado usado só pelo servidor falso (o SDK do
Cloudinary só fala HTTPS). A chave ali não protege nada e não serve para mais nada.
