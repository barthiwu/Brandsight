import { describe, expect, it } from "vitest";
import { callbackBaseUrl, loginErrorMessage, safeNextPath } from "@/lib/auth/callbackUrl";

describe("callback base URL", () => {
  it("prefers the configured app address over an internal request origin", () => {
    expect(callbackBaseUrl("http://localhost:10000", "https://blitz-brandsight.onrender.com")).toBe("https://blitz-brandsight.onrender.com");
    expect(callbackBaseUrl("http://localhost:10000", "https://blitz-brandsight.onrender.com/")).toBe("https://blitz-brandsight.onrender.com");
  });

  it("falls back to the request origin when nothing valid is configured", () => {
    expect(callbackBaseUrl("http://localhost:3000", undefined)).toBe("http://localhost:3000");
    expect(callbackBaseUrl("http://localhost:3000", "  ")).toBe("http://localhost:3000");
    expect(callbackBaseUrl("http://localhost:3000", "not a url")).toBe("http://localhost:3000");
  });
});

describe("safe next path", () => {
  it("allows same-site paths and refuses anything that could leave the site", () => {
    expect(safeNextPath("/reset-password")).toBe("/reset-password");
    expect(safeNextPath("/audits/abc?x=1")).toBe("/audits/abc?x=1");
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "evil.com", "", null, undefined]) {
      expect(safeNextPath(bad)).toBe("/dashboard");
    }
  });
});

describe("login error messages", () => {
  it("explains the codes the callback can send", () => {
    expect(loginErrorMessage("google_unavailable")).toContain("isn't available");
    expect(loginErrorMessage("auth_callback_failed")).toContain("account is ready");
    expect(loginErrorMessage("link_expired")).toContain("expired or was already used");
    expect(loginErrorMessage("access_denied")).toContain("cancelled");
    expect(loginErrorMessage("whatever")).toBeNull();
    expect(loginErrorMessage(undefined)).toBeNull();
  });
});
