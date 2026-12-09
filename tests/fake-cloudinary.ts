/**
 * Servidor que imita a API do Cloudinary (não há acesso ao Cloudinary real nos testes).
 * Confere a ASSINATURA de cada requisição com cálculo próprio (SHA-1), como o real faz,
 * e guarda as imagens em memória.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import type { AddressInfo } from "node:net";

export type Fake = {
  url: string;
  store: Map<string, { bytes: Buffer; width: number; height: number; created: string }>;
  log: { method: string; path: string; signed: boolean }[];
  mode: { fail: null | 401 | 500 };
  close(): Promise<void>;
};

const sign = (params: Record<string, string>, secret: string) =>
  createHash("sha1")
    .update(
      Object.keys(params)
        .filter((k) => !["file", "cloud_name", "resource_type", "api_key", "signature"].includes(k))
        .sort()
        .map((k) => `${k}=${params[k]}`)
        .join("&") + secret,
    )
    .digest("hex");

export async function startFake(cloud: string, key: string, secret: string): Promise<Fake> {
  const store: Fake["store"] = new Map();
  const log: Fake["log"] = [];
  const mode: Fake["mode"] = { fail: null };

  const send = (res: http.ServerResponse, status: number, body: object) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };

  const tls = {
    key: readFileSync(path.join(__dirname, "certs/key.pem")),
    cert: readFileSync(path.join(__dirname, "certs/cert.pem")),
  };
  // O SDK só fala HTTPS, então o servidor falso também fala (certificado autoassinado, só para testes).
  const server = https.createServer(tls, async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const raw = Buffer.concat(chunks);
    const u = new URL(req.url!, "http://x");
    const base = `/v1_1/${cloud}`;
    const entry = { method: req.method!, path: u.pathname, signed: false };
    log.push(entry);

    if (mode.fail) {
      // Resposta de erro que ECOA a credencial, para provar que o nosso código não a repassa.
      return send(res, mode.fail, { error: { message: `Invalid credentials ${key}:${secret}` } });
    }

    // --- upload (POST multipart assinado) ---
    if (req.method === "POST" && u.pathname === `${base}/image/upload`) {
      const form = await new Response(raw, { headers: { "content-type": req.headers["content-type"]! } }).formData();
      const p: Record<string, string> = {};
      let file: File | null = null;
      for (const [k, v] of form.entries()) {
        if (typeof v === "string") p[k] = v;
        else file = v;
      }
      if (p.api_key !== key || p.signature !== sign(p, secret)) {
        return send(res, 401, { error: { message: "Invalid Signature" } });
      }
      entry.signed = true;
      if (!file) return send(res, 400, { error: { message: "no file" } });
      const bytes = Buffer.from(await file.arrayBuffer());
      const publicId = `${p.folder}/${p.public_id}`;
      const dims = { width: 1, height: 1 };
      try {
        const sharp = (await import("sharp")).default;
        const m = await sharp(bytes).metadata();
        dims.width = m.width ?? 1;
        dims.height = m.height ?? 1;
      } catch {}
      const created = new Date().toISOString();
      store.set(publicId, { bytes, ...dims, created });
      return send(res, 200, {
        public_id: publicId,
        secure_url: `https://res.cloudinary.com/${cloud}/image/upload/v1/${publicId}.webp`,
        width: dims.width,
        height: dims.height,
        bytes: bytes.length,
        created_at: created,
        format: "webp",
      });
    }

    // --- destroy (POST assinado) ---
    if (req.method === "POST" && u.pathname === `${base}/image/destroy`) {
      const ct = req.headers["content-type"] ?? "";
      const p: Record<string, string> = ct.startsWith("multipart/")
        ? Object.fromEntries(
            [...(await new Response(raw, { headers: { "content-type": ct } }).formData()).entries()].map(([k, v]) => [k, String(v)]),
          )
        : Object.fromEntries(new URLSearchParams(raw.toString("utf8")));
      if (p.api_key !== key || p.signature !== sign(p, secret)) {
        return send(res, 401, { error: { message: "Invalid Signature" } });
      }
      entry.signed = true;
      const had = store.delete(p.public_id);
      return send(res, 200, { result: had ? "ok" : "not found" });
    }

    // --- listagem (GET com Basic auth) ---
    if (req.method === "GET" && u.pathname === `${base}/resources/image/upload`) {
      const auth = Buffer.from((req.headers.authorization ?? "").replace("Basic ", ""), "base64").toString();
      if (auth !== `${key}:${secret}`) return send(res, 401, { error: { message: "bad auth" } });
      entry.signed = true;
      const prefix = u.searchParams.get("prefix") ?? "";
      const max = Number(u.searchParams.get("max_results") ?? 10);
      const offset = Number(u.searchParams.get("next_cursor") ?? 0);
      const all = [...store.entries()]
        .filter(([id]) => id.startsWith(prefix))
        .sort((a, b) => b[1].created.localeCompare(a[1].created));
      const slice = all.slice(offset, offset + max);
      return send(res, 200, {
        resources: slice.map(([id, v]) => ({
          public_id: id,
          secure_url: `https://res.cloudinary.com/${cloud}/image/upload/v1/${id}.webp`,
          width: v.width,
          height: v.height,
          bytes: v.bytes.length,
          created_at: v.created,
        })),
        ...(offset + max < all.length ? { next_cursor: String(offset + max) } : {}),
      });
    }

    send(res, 404, { error: { message: "not found" } });
  });

  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as AddressInfo).port;
  return {
    url: `https://127.0.0.1:${port}`,
    store,
    log,
    mode,
    close: () => new Promise((r) => server.close(() => r())),
  };
}
