import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cleanCloudinaryUrl, parseCloudinaryUrl } from "../src/server/images/cloudinary-url";

const SECRET = "ZZsecretoMuitoUnico_123";
const good = `cloudinary://123456789012345:${SECRET}@minha-conta`;

describe("parseCloudinaryUrl", () => {
  it("lê chave, segredo e conta", () => {
    const r = parseCloudinaryUrl(good);
    assert.ok(r.ok);
    if (r.ok) assert.deepEqual(r.credentials, { apiKey: "123456789012345", apiSecret: SECRET, cloudName: "minha-conta" });
  });

  it("tolera espaços, quebra de linha do Windows e aspas coladas", () => {
    for (const v of [` ${good} `, `${good}\r`, `"${good}"`, `'${good}'`, `"${good}"\r\n`]) {
      assert.ok(parseCloudinaryUrl(v).ok, JSON.stringify(v));
      assert.equal(cleanCloudinaryUrl(v), good);
    }
  });

  it("não confunde um segredo verdadeiro que contém a palavra de exemplo", () => {
    for (const secret of ["meusegredoXYZ", "chaveABC123", "xxSEGREDOxx", "a-NOME_DA_CONTA-b"]) {
      assert.ok(parseCloudinaryUrl(`cloudinary://123456789012345:${secret}@minha-conta`).ok, secret);
    }
  });

  it("aceita segredo com - e _ e conta com _ e .", () => {
    assert.ok(parseCloudinaryUrl("cloudinary://1:ab-c_D@conta_x.y").ok);
  });

  const bad: [string, string, RegExp][] = [
    ["vazio", "", /começar com cloudinary/],
    ["texto de exemplo", "cloudinary://CHAVE:SEGREDO@NOME_DA_CONTA", /texto de exemplo/],
    ["sinais < >", "cloudinary://<your_api_key>:<your_api_secret>@minha-conta", /texto de exemplo/],
    ["só o segredo de exemplo", "cloudinary://123456789012345:SEGREDO@minha-conta", /texto de exemplo/],
    ["só a chave de exemplo", "cloudinary://CHAVE:abc123@minha-conta", /texto de exemplo/],
    ["com o nome da variável junto", `CLOUDINARY_URL=${good}`, /começar com cloudinary/],
    ["https em vez de cloudinary", `https://${SECRET}@x.com`, /começar com cloudinary/],
    ["sem @conta", `cloudinary://123:${SECRET}`, /@NOME_DA_CONTA/],
    ["sem segredo", "cloudinary://123@conta", /CHAVE:SEGREDO|@NOME/],
    ["segredo vazio", "cloudinary://123:@conta", /CHAVE:SEGREDO/],
    ["espaço no meio", `cloudinary://123:${SECRET} x@conta`, /espaço/],
    ["conta com caracteres estranhos", `cloudinary://123:${SECRET}@con ta!`, /espaço|estranhos/],
  ];
  for (const [name, value, re] of bad) {
    it(`recusa (${name}) com diagnóstico e sem repetir o valor`, () => {
      const r = parseCloudinaryUrl(value);
      assert.ok(!r.ok);
      if (!r.ok) {
        assert.match(r.problem, re);
        assert.ok(!r.problem.includes(SECRET), "o diagnóstico não pode conter o segredo");
        assert.ok(!r.problem.includes("123456789012345"));
      }
    });
  }
});

describe("CLOUDINARY_URL inválida não derruba o site", () => {
  it("o env.ts carrega mesmo com valor lixo, e o upload dá erro claro sem vazar nada", async () => {
    process.env.DATABASE_URL ||= "postgresql://u:p@localhost:5432/x";
    process.env.NEXTAUTH_SECRET ||= "0123456789012345678901234567890123456789";
    process.env.CLOUDINARY_URL = `cloudinary://123:${SECRET}`; // sem @conta

    const { env } = await import("../src/env"); // não pode lançar
    assert.ok(env.DATABASE_URL);

    const store = await import("../src/server/images/cloudinary");
    assert.equal(store.isConfigured(), true);
    assert.equal(store.getCloudName(), null);
    assert.equal(store.publicIdFromUrl("https://res.cloudinary.com/x/image/upload/v1/arlivre/a.webp"), null);
    await assert.rejects(store.uploadImage(Buffer.from("x")), (e: unknown) => {
      assert.ok(e instanceof store.ImageStoreError);
      assert.match(e.message, /CLOUDINARY_URL no \.env está inválida/);
      assert.ok(!e.message.includes(SECRET));
      return true;
    });
    await assert.rejects(store.listImages(), store.ImageStoreError);
  });
});
