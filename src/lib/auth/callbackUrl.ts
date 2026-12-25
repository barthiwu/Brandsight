// Pure helpers for the sign-in callback (Google, email confirmation, password
// reset), kept apart so they can be unit tested.

/**
 * Where to send the browser after the callback. The configured app address
 * wins: behind a host's proxy the request's own origin can be an internal
 * address (e.g. localhost:10000), which would strand the person on a dead
 * page right after a successful Google sign-in. Falls back to the request's
 * origin only when no app address is configured.
 */
export function callbackBaseUrl(requestOrigin: string, configured: string | undefined): string {
  const trimmed = configured?.trim().replace(/\/+$/, "");
  if (trimmed && /^https?:\/\/[^\s/]+$/i.test(trimmed)) return trimmed;
  return requestOrigin.replace(/\/+$/, "");
}

/** Only same-site paths: "/dashboard" is fine, "//evil.com", "/\\evil.com" and full URLs are not. */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || !next.startsWith("/")) return fallback;
  if (next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}

/** Error codes the login page understands, mapped to plain sentences. */
export const LOGIN_ERROR_MESSAGES: Record<string, string> = {
  google_unavailable: "Google sign-in isn't available right now. Please use email and password.",
  auth_callback_failed:
    "We couldn't sign you in automatically. If you just confirmed your email, your account is ready: log in below.",
  link_expired: "That link has expired or was already used. If you already confirmed your email, just log in below.",
  access_denied: "Google sign-in was cancelled. You can try again, or use email and password.",
};

export function loginErrorMessage(code: string | string[] | undefined): string | null {
  return typeof code === "string" ? (LOGIN_ERROR_MESSAGES[code] ?? null) : null;
}
