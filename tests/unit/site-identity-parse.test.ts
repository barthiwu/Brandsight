import { describe, expect, it } from "vitest";
import { extractIdentityHints } from "@/lib/brand/siteIdentityParse";

const BASE = "https://example.com/en/home";

describe("extractIdentityHints", () => {
  it("prefers apple-touch-icon, then the largest declared size, and resolves relative links", () => {
    const html = `<html><head>
      <link rel="icon" href="/favicon-32.png" sizes="32x32">
      <link rel="apple-touch-icon" href="/touch-180.png" sizes="180x180">
      <link rel="icon" href="/icon-192.png" sizes="192x192">
    </head></html>`;
    const urls = extractIdentityHints(html, BASE).icons.map((i) => i.url);
    expect(urls[0]).toBe("https://example.com/touch-180.png");
    expect(urls[1]).toBe("https://example.com/icon-192.png");
    expect(urls[2]).toBe("https://example.com/favicon-32.png");
  });

  it("skips svg, ico, gif, data: and javascript: icons", () => {
    const html = `<head>
      <link rel="icon" href="/logo.svg">
      <link rel="icon" type="image/svg+xml" href="/logo2">
      <link rel="shortcut icon" href="/favicon.ico">
      <link rel="icon" type="image/x-icon" href="/fav">
      <link rel="icon" href="data:image/png;base64,AAAA">
      <link rel="icon" href="javascript:alert(1)">
    </head>`;
    const urls = extractIdentityHints(html, BASE).icons.map((i) => i.url);
    expect(urls.every((u) => u.startsWith("https://example.com/apple-touch-icon"))).toBe(true);
  });

  it("always offers the standard apple-touch-icon paths as a last resort", () => {
    const { icons } = extractIdentityHints("<html></html>", BASE);
    expect(icons.map((i) => i.url)).toEqual([
      "https://example.com/apple-touch-icon.png",
      "https://example.com/apple-touch-icon-precomposed.png",
    ]);
  });

  it("limits the number of candidates", () => {
    const links = Array.from({ length: 10 }, (_, i) => `<link rel="icon" href="/i${i}.png" sizes="${i + 1}x${i + 1}">`).join("");
    expect(extractIdentityHints(`<head>${links}</head>`, BASE).icons.length).toBeLessThanOrEqual(4);
  });

  it("reads a colourful theme-color and ignores white, black and grey", () => {
    expect(extractIdentityHints('<meta name="theme-color" content="#e11d48">', BASE).themeColor).toBe("#E11D48");
    expect(extractIdentityHints('<meta name="theme-color" content="#fff">', BASE).themeColor).toBeNull();
    expect(extractIdentityHints('<meta name="theme-color" content="#000000">', BASE).themeColor).toBeNull();
    expect(extractIdentityHints('<meta name="theme-color" content="#888888">', BASE).themeColor).toBeNull();
    expect(extractIdentityHints('<meta name="theme-color" content="rebeccapurple">', BASE).themeColor).toBeNull();
  });

  it("uses the first usable theme-color when several are declared", () => {
    const html = `<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
      <meta name="theme-color" content="#0ea5e9" media="(prefers-color-scheme: dark)">`;
    expect(extractIdentityHints(html, BASE).themeColor).toBe("#0EA5E9");
  });
});
