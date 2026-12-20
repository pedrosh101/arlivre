import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import sharp from "sharp";
import { startFake, type Fake } from "./fake-cloudinary";

const CLOUD = "testcloud", KEY = "123456789012345", SECRET = "s3cr3t-abcDEF_ghi";

process.env.DATABASE_URL ||= "postgresql://arlivre:arlivre@localhost:5432/arlivre_test";
process.env.NEXTAUTH_SECRET ||= "0123456789012345678901234567890123456789";
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // certificado autoassinado do servidor falso (só nos testes)
process.env.CLOUDINARY_URL = `cloudinary://${KEY}:${SECRET}@${CLOUD}`;

let fake: Fake;
let proc: typeof import("../src/server/images/process");
let store: typeof import("../src/server/images/cloudinary");
let usage: typeof import("../src/server/services/image-usage");
let db: typeof import("../src/server/db").db;

before(async () => {
  fake = await startFake(CLOUD, KEY, SECRET);
  process.env.CLOUDINARY_TEST_PREFIX = fake.url;
  proc = await import("../src/server/images/process");
  store = await import("../src/server/images/cloudinary");
  usage = await import("../src/server/services/image-usage");
  db = (await import("../src/server/db")).db;
});
after(async () => {
  await fake.close();
  await db.$disconnect();
});

const jpeg = (w: number, h: number) =>
  sharp({ create: { width: w, height: h, channels: 3, background: { r: 200, g: 30, b: 90 } } }).jpeg().toBuffer();

describe("processImage", () => {
  it("converte JPG em WebP", async () => {
    const out = await proc.processImage(await jpeg(800, 600));
    const m = await sharp(out.buffer).metadata();
    assert.equal(m.format, "webp");
    assert.equal(out.format, "webp");
  });

  it("reduz para no máximo 2000 px, sem ampliar as menores", async () => {
    const big = await proc.processImage(await jpeg(3000, 1500));
    assert.deepEqual([big.width, big.height], [2000, 1000]);
    const small = await proc.processImage(await jpeg(300, 200));
    assert.deepEqual([small.width, small.height], [300, 200]);
  });

  it("corrige a rotação do EXIF", async () => {
    // 400x200 marcado como "girar 90°" => deve virar 200x400
    const rotated = await sharp({ create: { width: 400, height: 200, channels: 3, background: "#369" } })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const out = await proc.processImage(rotated);
    assert.deepEqual([out.width, out.height], [200, 400]);
  });

  it("remove EXIF e GPS", async () => {
    const withGps = await sharp({ create: { width: 200, height: 200, channels: 3, background: "#369" } })
      .jpeg()
      .withExif({ IFD0: { Copyright: "SEGREDO-AUTOR", Make: "CAMERA-X" }, IFD3: { GPSLatitudeRef: "S", GPSLatitude: "18/1 45/1 0/1" } })
      .toBuffer();
    assert.ok((await sharp(withGps).metadata()).exif, "pré-condição: o arquivo de entrada tem EXIF");
    const out = await proc.processImage(withGps);
    const m = await sharp(out.buffer).metadata();
    assert.equal(m.exif, undefined);
    assert.ok(!out.buffer.includes(Buffer.from("SEGREDO-AUTOR")));
    assert.ok(!out.buffer.includes(Buffer.from("CAMERA-X")));
  });

  it("aceita PNG e WebP", async () => {
    const png = await sharp({ create: { width: 50, height: 50, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0.5 } } }).png().toBuffer();
    assert.equal((await sharp((await proc.processImage(png)).buffer).metadata()).format, "webp");
    const webp = await sharp({ create: { width: 50, height: 50, channels: 3, background: "#fff" } }).webp().toBuffer();
    assert.equal((await proc.processImage(webp)).width, 50);
  });

  const rejects = async (buf: Buffer) => assert.rejects(proc.processImage(buf), proc.ImageRejectedError);

  it("recusa SVG", () => rejects(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect/></svg>')));
  it("recusa GIF", async () =>
    rejects(await sharp({ create: { width: 10, height: 10, channels: 3, background: "#000" } }).gif().toBuffer()));
  it("recusa arquivo que não é imagem (mesmo chamado .jpg)", () => rejects(Buffer.from("isto é texto, não uma imagem")));
  it("recusa arquivo vazio", () => rejects(Buffer.alloc(0)));
  it("recusa JPEG truncado/corrompido", async () => rejects((await jpeg(500, 500)).subarray(0, 300)));
  it("recusa acima de 4 MB", () => rejects(Buffer.alloc(proc.MAX_UPLOAD_BYTES + 1)));
  it("recusa TIFF", async () =>
    rejects(await sharp({ create: { width: 10, height: 10, channels: 3, background: "#000" } }).tiff().toBuffer()));
});

describe("cliente do Cloudinary (servidor falso, assinatura conferida)", () => {
  let publicId: string;
  let url: string;

  it("derivação de conta e publicId", () => {
    assert.equal(store.getCloudName(), CLOUD);
    assert.equal(store.publicIdFromUrl(`https://res.cloudinary.com/${CLOUD}/image/upload/v1/arlivre/abc-1.webp`), "arlivre/abc-1");
    assert.equal(store.publicIdFromUrl(`https://res.cloudinary.com/${CLOUD}/image/upload/c_limit,w_320,f_auto/v1/arlivre/abc-1.webp`), "arlivre/abc-1");
    assert.equal(store.publicIdFromUrl(`https://res.cloudinary.com/outra/image/upload/v1/arlivre/abc.webp`), null);
    assert.equal(store.publicIdFromUrl("/img/capa.jpg"), null);
    assert.equal(store.publicIdFromUrl(`http://res.cloudinary.com/${CLOUD}/image/upload/v1/arlivre/a.webp`), null);
    assert.equal(store.publicIdFromUrl(`https://evil.com/${CLOUD}/image/upload/v1/arlivre/a.webp`), null);
    assert.equal(store.publicIdFromUrl("não é url"), null);
  });

  it("envia com assinatura válida, na pasta arlivre, com nome aleatório", async () => {
    const out = await proc.processImage(await jpeg(640, 480));
    const stored = await store.uploadImage(out.buffer);
    publicId = stored.publicId;
    url = stored.url;
    assert.match(publicId, /^arlivre\/[0-9a-f-]{36}$/);
    assert.ok(url.startsWith(`https://res.cloudinary.com/${CLOUD}/`));
    assert.equal(fake.log.at(-1)?.signed, true);
    assert.equal(stored.width, 640);
    assert.equal(store.publicIdFromUrl(url), publicId);
  });

  it("lista e pagina", async () => {
    for (let i = 0; i < 31; i++) await store.uploadImage((await proc.processImage(await jpeg(20 + i, 20))).buffer);
    const p1 = await store.listImages();
    assert.equal(p1.images.length, 30);
    assert.ok(p1.nextCursor);
    const p2 = await store.listImages(p1.nextCursor);
    assert.equal(p2.images.length, 2);
    assert.equal(p2.nextCursor, undefined);
    assert.ok(fake.log.filter((l) => l.method === "GET").every((l) => l.signed));
  });

  it("recusa apagar fora da pasta do site", async () => {
    await assert.rejects(store.deleteImage("outra-pasta/x"), store.ImageStoreError);
    await assert.rejects(store.deleteImage("arlivre/../x"), store.ImageStoreError);
  });

  it("apaga com assinatura válida; apagar de novo dá 'não encontrada'", async () => {
    await store.deleteImage(publicId);
    assert.equal(fake.store.has(publicId), false);
    await assert.rejects(store.deleteImage(publicId), (e: unknown) => e instanceof store.ImageStoreError && e.code === "not_found");
  });

  for (const status of [401, 500] as const) {
    it(`erro HTTP ${status} do Cloudinary: nada de chave/segredo na mensagem nem no log`, async () => {
      fake.mode.fail = status;
      const logged: string[] = [];
      const orig = console.error;
      console.error = (...a: unknown[]) => void logged.push(a.map((x) => (x instanceof Error ? `${x.message}\n${x.stack}` : String(x))).join(" "));
      const seen: unknown[] = [];
      try {
        const buf = (await proc.processImage(await jpeg(30, 30))).buffer;
        for (const call of [() => store.uploadImage(buf), () => store.listImages(), () => store.deleteImage("arlivre/x")]) {
          await call().then(
            () => assert.fail("deveria falhar"),
            (e) => seen.push(e),
          );
        }
      } finally {
        console.error = orig;
        fake.mode.fail = null;
      }
      assert.equal(seen.length, 3);
      for (const e of seen) {
        assert.ok(e instanceof store.ImageStoreError, "erro normalizado");
        const dump = `${(e as Error).message}${(e as Error).stack}${JSON.stringify(e)}`;
        assert.ok(!dump.includes(SECRET) && !dump.includes(KEY), "erro vaza credencial");
      }
      const all = logged.join("\n");
      assert.ok(all.length > 0, "algo é registrado");
      assert.ok(!all.includes(SECRET) && !all.includes(KEY), "log vaza credencial");
    });
  }

  it("assinatura errada (segredo trocado) é recusada pelo servidor", async () => {
    const { v2 } = await import("cloudinary");
    const wrong = await new Promise<{ http_code?: number } | undefined>((resolve) => {
      v2.config({ cloud_name: CLOUD, api_key: KEY, api_secret: "outro-segredo", upload_prefix: fake.url });
      v2.uploader.upload_stream({ folder: "arlivre" }, (err) => resolve(err)).end(Buffer.from("x"));
    });
    assert.equal(wrong?.http_code, 401);
  });
});

describe("imagens em uso (banco real de teste)", () => {
  it("encontra capa, foto de autor, miniatura e imagem de seção; ignora caminhos locais", async () => {
    const mk = (n: string) => `https://res.cloudinary.com/${CLOUD}/image/upload/v1/arlivre/${n}.webp`;
    // Só registros REAIS (o mais antigo de cada tabela). Os testes dos outros arquivos rodam em
    // paralelo e criam/apagam registros "Zz ..."; pegar um deles fazia o `finally` abaixo falhar
    // quando o outro teste o apagava no meio.
    const real = { startsWith: "Zz" };
    const byId = { id: "asc" } as const;
    const book = await db.book.findFirstOrThrow({ where: { NOT: { title: real } }, orderBy: byId });
    const author = await db.author.findFirstOrThrow({ where: { NOT: { name: real } }, orderBy: byId });
    const article = await db.article.findFirstOrThrow({ where: { NOT: { title: real } }, orderBy: byId });
    const before = { b: book.coverImage, a: author.photo, t: article.thumbnail, s: article.sections };
    try {
      await db.book.update({ where: { id: book.id }, data: { coverImage: mk("capa") } });
      await db.author.update({ where: { id: author.id }, data: { photo: mk("foto") } });
      await db.article.update({
        where: { id: article.id },
        data: { thumbnail: mk("mini"), sections: [{ texto: "a", img: mk("secao") }, { texto: "b" }, { texto: "c", img: "/img/local.jpg" }] },
      });
      const used = await usage.getUsedImagePublicIds();
      for (const n of ["capa", "foto", "mini", "secao"]) assert.ok(used.has(`arlivre/${n}`), n);
      assert.equal(await usage.isImageInUse("arlivre/capa"), true);
      assert.equal(await usage.isImageInUse("arlivre/livre"), false);
      assert.equal([...used].some((i) => i.includes("local")), false);
    } finally {
      await db.book.update({ where: { id: book.id }, data: { coverImage: before.b } });
      await db.author.update({ where: { id: author.id }, data: { photo: before.a } });
      await db.article.update({ where: { id: article.id }, data: { thumbnail: before.t, sections: before.s as object } });
    }
  });
});
