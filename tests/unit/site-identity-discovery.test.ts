import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

vi.mock("server-only", () => ({}));
// The real guard (correctly) refuses localhost, which is where this test's
// pretend website lives. Its own behaviour is covered by ssrf-guard.test.ts;
// here it is replaced so the fetch + parse + image pipeline can run end to end.
vi.mock("@/lib/evidence/ssrfGuard", () => ({
  assertSafeExternalUrl: async () => ({ ok: true, resolvedIp: "127.0.0.1" }),
}));
const { discoverSiteIdentity } = await import("@/lib/brand/siteIdentity");

let server: http.Server;
let base: string;
let iconPng: Buffer;
let tinyPng: Buffer;

beforeAll(async () => {
  iconPng = await sharp({ create: { width: 180, height: 180, channels: 3, background: { r: 16, g: 185, b: 129 } } }).png().toBuffer();
  tinyPng = await sharp({ create: { width: 32, height: 32, channels: 3, background: { r: 225, g: 29, b: 72 } } }).png().toBuffer();

  server = http.createServer((req, res) => {
    const url = req.url ?? "/";
    const html = (body: string) => {
      res.writeHead(200, { "content-type": "text/html" });
      res.end(`<html><head>${body}</head><body>hi</body></html>`);
    };
    if (url === "/full") return html('<meta name="theme-color" content="#0ea5e9"><link rel="apple-touch-icon" href="/icon.png" sizes="180x180">');
    if (url === "/theme-only") return html('<meta name="theme-color" content="#0ea5e9">');
    if (url === "/tiny-icon") return html('<link rel="icon" href="/tiny.png" sizes="32x32">');
    if (url === "/bad-icon") return html('<link rel="apple-touch-icon" href="/notimage.png">');
    if (url === "/redirect") {
      res.writeHead(302, { location: "/full" });
      return res.end();
    }
    if (url === "/icon.png") {
      res.writeHead(200, { "content-type": "image/png" });
      return res.end(iconPng);
    }
    if (url === "/tiny.png") {
      res.writeHead(200, { "content-type": "image/png" });
      return res.end(tinyPng);
    }
    if (url === "/notimage.png") {
      res.writeHead(200, { "content-type": "image/png" });
      return res.end("<svg onload='alert(1)'></svg>");
    }
    if (url === "/not-html") {
      res.writeHead(200, { "content-type": "application/json" });
      return res.end("{}");
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.close();
});

describe("discoverSiteIdentity", () => {
  it("finds the touch icon and reads its colour", async () => {
    const r = await discoverSiteIdentity(`${base}/full`);
    expect(r.logo).not.toBeNull();
    expect(r.logo!.width).toBe(180);
    expect(r.accentFrom).toBe("logo");
    expect(r.accent).toBe("#10B981");
  });

  it("follows a redirect to the real page", async () => {
    const r = await discoverSiteIdentity(`${base}/redirect`);
    expect(r.logo).not.toBeNull();
  });

  it("falls back to the declared theme colour when there is no usable icon", async () => {
    const r = await discoverSiteIdentity(`${base}/theme-only`);
    expect(r.logo).toBeNull();
    expect(r.accent).toBe("#0EA5E9");
    expect(r.accentFrom).toBe("theme");
  });

  it("uses a too-small icon only for its colour, never as the logo", async () => {
    const r = await discoverSiteIdentity(`${base}/tiny-icon`);
    expect(r.logo).toBeNull();
    expect(r.accent).toBe("#E11D48");
    expect(r.accentFrom).toBe("icon");
  });

  it("ignores an 'image' that is really an SVG or other file", async () => {
    const r = await discoverSiteIdentity(`${base}/bad-icon`);
    expect(r).toEqual({ logo: null, accent: null, accentFrom: null });
  });

  it("returns nothing for a page that is missing or not HTML", async () => {
    expect(await discoverSiteIdentity(`${base}/nope`)).toEqual({ logo: null, accent: null, accentFrom: null });
    expect(await discoverSiteIdentity(`${base}/not-html`)).toEqual({ logo: null, accent: null, accentFrom: null });
  });
});
