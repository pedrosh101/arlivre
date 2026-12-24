-- Etapa 6: o menu do site passa a vir das coleções, e as notícias ganham endereço (slug).

-- 1) Coleções: texto e presença no menu "Coleções". Preserva os rótulos que estavam fixos no código.
ALTER TABLE "Collection" ADD COLUMN "menuLabel" TEXT;
ALTER TABLE "Collection" ADD COLUMN "inMenu" BOOLEAN NOT NULL DEFAULT true;

UPDATE "Collection" SET "menuLabel" = 'Narrar, Cartografar (Narrativas)'         WHERE "slug" = 'narrar-cartografar';
UPDATE "Collection" SET "menuLabel" = 'Mutações em Tempo Presente (Ensaios)'      WHERE "slug" = 'mutacoes-em-tempo-presente';
UPDATE "Collection" SET "menuLabel" = 'Ambulante (Escritas Performáticas)'        WHERE "slug" = 'ambulante';
UPDATE "Collection" SET "menuLabel" = 'Poesia, Vida, Linguagem'                    WHERE "slug" = 'poesia-vida-linguagem';
-- A Série Vírus continua como link próprio no topo do menu (fixo no código), fora do dropdown.
UPDATE "Collection" SET "inMenu" = false WHERE "slug" = 'virus';

-- 2) Notícias: /noticias/<slug> em vez de /noticias/<id>.
-- Mesma regra de src/lib/slug.ts (e da migration 20261209000000_book_slug).
ALTER TABLE "Article" ADD COLUMN "slug" TEXT;

WITH t AS (
  SELECT
    a."id",
    btrim(
      regexp_replace(
        lower(
          translate(
            a."title",
            'áàâãäåÁÀÂÃÄÅéèêëÉÈÊËíìîïÍÌÎÏóòôõöÓÒÔÕÖúùûüÚÙÛÜçÇñÑ',
            'aaaaaaAAAAAAeeeeEEEEiiiiIIIIoooooOOOOOuuuuUUUUcCnN'
          )
        ),
        '[^a-z0-9]+', '-', 'g'
      ),
      '-'
    ) AS t
  FROM "Article" a
),
cleaned AS (
  -- limite de 80 caracteres, cortando na última palavra inteira (como slugify() em TypeScript)
  SELECT
    "id",
    btrim(
      CASE
        WHEN length(t) > 80
         AND substr(t, 81, 1) <> '-'
         AND 80 - position('-' in reverse(left(t, 80))) >= 20
        THEN left(left(t, 80), 80 - position('-' in reverse(left(t, 80))))
        ELSE left(t, 80)
      END,
      '-'
    ) AS s
  FROM t
),
base AS (
  SELECT
    "id",
    CASE
      WHEN s = '' THEN 'noticia'
      WHEN s ~ '^[0-9]+$' THEN 'noticia-' || s
      ELSE s
    END AS s
  FROM cleaned
),
numbered AS (
  SELECT "id", s, row_number() OVER (PARTITION BY s ORDER BY "id") AS rn
  FROM base
)
UPDATE "Article" a
SET "slug" = CASE WHEN n.rn > 1 THEN n.s || '-' || n.rn ELSE n.s END
FROM numbered n
WHERE a."id" = n."id";

ALTER TABLE "Article" ALTER COLUMN "slug" SET NOT NULL;

CREATE UNIQUE INDEX "Article_slug_key" ON "Article"("slug");
