import "server-only";
import { assertSafeExternalUrl } from "@/lib/evidence/ssrfGuard";
import { pinnedDispatcher } from "@/lib/evidence/websiteFetcher";

/**
 * Fetches bytes from a public URL with the same protections the website
 * evidence fetcher uses: the address is checked against private and
 * reserved ranges before connecting AND on every redirect hop, the
 * connection is pinned to the address that was checked (so DNS cannot be
 * switched to an internal address in between), and the size and time are
 * capped. Used for the brand's home page and its icon files.
 */

const USER_AGENT = "BrandSightBot/1.0 (+marketing-audit; reads the page icon and theme colour)";

export type GuardedFetchResult =
  | { ok: true; bytes: Buffer; contentType: string; finalUrl: string }
  | { ok: false; reason: string };

export interface GuardedFetchOptions {
  accept: string;
  maxBytes: number;
  timeoutMs?: number;
  maxRedirects?: number;
}

export async function guardedFetchBytes(rawUrl: string, options: GuardedFetchOptions): Promise<GuardedFetchResult> {
  const { accept, maxBytes, timeoutMs = 6000, maxRedirects = 3 } = options;
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const safety = await assertSafeExternalUrl(currentUrl);
    if (!safety.ok || !safety.resolvedIp) return { ok: false, reason: safety.reason ?? "Blocked by SSRF policy." };

    let response: Response;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      response = await fetch(currentUrl, {
        redirect: "manual",
        signal: controller.signal,
        headers: { "User-Agent": USER_AGENT, Accept: accept },
        // @ts-expect-error -- `dispatcher` is an undici extension to RequestInit (see websiteFetcher.ts)
        dispatcher: pinnedDispatcher(safety.resolvedIp),
      });
    } catch (err) {
      clearTimeout(timeout);
      return { ok: false, reason: `Could not reach the address (${(err as Error).message}).` };
    }

    if (response.status >= 300 && response.status < 400) {
      clearTimeout(timeout);
      const location = response.headers.get("location");
      if (!location) return { ok: false, reason: "Redirected without a destination." };
      try {
        currentUrl = new URL(location, currentUrl).toString();
      } catch {
        return { ok: false, reason: "Invalid redirect." };
      }
      continue;
    }

    if (!response.ok) {
      clearTimeout(timeout);
      return { ok: false, reason: `Responded with status ${response.status}.` };
    }

    const declared = Number(response.headers.get("content-length") ?? "0");
    if (declared > maxBytes) {
      clearTimeout(timeout);
      await response.body?.cancel();
      return { ok: false, reason: "Response exceeded the size limit." };
    }

    try {
      const reader = response.body?.getReader();
      if (!reader) {
        const buffer = Buffer.from(await response.arrayBuffer());
        if (buffer.length > maxBytes) return { ok: false, reason: "Response exceeded the size limit." };
        return { ok: true, bytes: buffer, contentType: response.headers.get("content-type") ?? "", finalUrl: currentUrl };
      }
      const chunks: Buffer[] = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          return { ok: false, reason: "Response exceeded the size limit." };
        }
        chunks.push(Buffer.from(value));
      }
      return {
        ok: true,
        bytes: Buffer.concat(chunks),
        contentType: response.headers.get("content-type") ?? "",
        finalUrl: currentUrl,
      };
    } catch (err) {
      return { ok: false, reason: `Could not read the response (${(err as Error).message}).` };
    } finally {
      clearTimeout(timeout);
    }
  }

  return { ok: false, reason: "Too many redirects." };
}
