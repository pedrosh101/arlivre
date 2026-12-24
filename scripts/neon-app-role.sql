-- Permissões mínimas para o usuário que o SITE usa (DATABASE_URL).
--
-- Por quê: hoje o site se conecta como "neondb_owner", o dono do banco, que pode apagar tabelas,
-- criar outras e mexer em tudo. Se um dia uma falha de código ou um vazamento da senha acontecer,
-- o estrago seria total. Com este usuário o site só consegue LER e GRAVAR DADOS nas tabelas dele.
-- O dono continua existindo só para as migrations (DIRECT_URL, na sua máquina).
--
-- COMO USAR (leva uns 10 minutos; faça primeiro no branch "desenvolvimento"):
--  1. No console do Neon: Roles & Databases > New Role > nome: arlivre_app.
--     O Neon mostra a senha UMA vez: guarde-a no gerenciador de senhas. Não cole no chat.
--  2. No console do Neon, abra o SQL Editor do branch (conectado como neondb_owner) e rode TODO
--     este arquivo. Ele pode ser rodado de novo sem problema.
--  3. Monte a URL nova trocando só o usuário e a senha da DATABASE_URL (a DIRECT_URL NÃO muda).
--  4. Teste: npm run db:check  (a última seção deve dizer que a estrutura está protegida).
--  5. Só depois repita 2 a 4 no branch "main" e troque a DATABASE_URL na Netlify.
--
-- Os "roles" do Neon valem para o projeto todo, mas estas permissões valem só para o banco do
-- branch onde o arquivo for rodado. Por isso o passo 5 repete o script.

GRANT USAGE ON SCHEMA public TO arlivre_app;

-- Ler e gravar dados (nada de criar, alterar ou apagar tabelas).
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO arlivre_app;

-- Os números automáticos (IDs) usam "sequências": sem isto o INSERT falha.
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO arlivre_app;

-- Tabelas e sequências criadas por migrations futuras (rodadas pelo dono) já nascem liberadas.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO arlivre_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO arlivre_app;

-- Garantias explícitas (versões antigas do Postgres deixavam qualquer um criar tabelas no "public").
REVOKE CREATE ON SCHEMA public FROM arlivre_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- O controle de migrations do Prisma é assunto do dono; o site não precisa nem enxergar.
DO $$
BEGIN
  IF to_regclass('public."_prisma_migrations"') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON TABLE public."_prisma_migrations" FROM arlivre_app';
  END IF;
END
$$;
