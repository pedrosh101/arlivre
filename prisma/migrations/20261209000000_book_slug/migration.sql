-- Endereço (slug) dos livros: /livro/bebete-bezos em vez de /livro/100.
-- Preenche os livros que já existem com a mesma regra de src/lib/slug.ts:
-- sem acentos, só a-z/0-9/hífen, no máximo 80 caracteres, repetidos ganham -2, -3...
-- (as URLs antigas /livro/<id> continuam valendo: o site redireciona para o slug).

ALTER TABLE "Book" ADD COLUMN "slug" TEXT;

WITH cleaned AS (
  SELECT
    b."id",
    btrim(
      left(
        btrim(
          regexp_replace(
            lower(
              translate(
                b."title",
                'áàâãäåÁÀÂÃÄÅéèêëÉÈÊËíìîïÍÌÎÏóòôõöÓÒÔÕÖúùûüÚÙÛÜçÇñÑ',
                'aaaaaaAAAAAAeeeeEEEEiiiiIIIIoooooOOOOOuuuuUUUUcCnN'
              )
            ),
            '[^a-z0-9]+', '-', 'g'
          ),
          '-'
        ),
        80
      ),
      '-'
    ) AS s
  FROM "Book" b
),
base AS (
  SELECT
    "id",
    CASE
      WHEN s = '' THEN 'livro'
      WHEN s ~ '^[0-9]+$' THEN 'livro-' || s
      ELSE s
    END AS s
  FROM cleaned
),
numbered AS (
  SELECT "id", s, row_number() OVER (PARTITION BY s ORDER BY "id") AS rn
  FROM base
)
UPDATE "Book" b
SET "slug" = CASE WHEN n.rn > 1 THEN n.s || '-' || n.rn ELSE n.s END
FROM numbered n
WHERE b."id" = n."id";

ALTER TABLE "Book" ALTER COLUMN "slug" SET NOT NULL;

CREATE UNIQUE INDEX "Book_slug_key" ON "Book"("slug");
