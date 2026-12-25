import { beforeEach, describe, expect, it, vi } from "vitest";

// /auth/confirm verifies the one-time token from an email link, so confirming
// an account or resetting a password works from any browser or device.

const verifyOtp = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { verifyOtp } }) }));

const { GET } = await import("@/app/auth/confirm/route");

const call = (query: string) => GET(new Request(`https://brandsight.blitzsma.com/auth/confirm?${query}`));

beforeEach(() => {
  verifyOtp.mockReset();
  process.env.NEXT_PUBLIC_APP_URL = "https://brandsight.blitzsma.com";
});

describe("/auth/confirm", () => {
  it("signs a new account in and sends it to the dashboard with the welcome note", async () => {
    verifyOtp.mockResolvedValue({ error: null });
    const res = await call("token_hash=abc&type=email");
    expect(verifyOtp).toHaveBeenCalledWith({ type: "email", token_hash: "abc" });
    expect(res.headers.get("location")).toBe("https://brandsight.blitzsma.com/dashboard?welcome=1");
  });

  it("sends a recovery link straight to choosing a new password", async () => {
    verifyOtp.mockResolvedValue({ error: null });
    const res = await call("token_hash=abc&type=recovery");
    expect(res.headers.get("location")).toBe("https://brandsight.blitzsma.com/reset-password");
  });

  it("only follows a same-site next path", async () => {
    verifyOtp.mockResolvedValue({ error: null });
    const ok = await call("token_hash=abc&type=email&next=/audits");
    expect(ok.headers.get("location")).toBe("https://brandsight.blitzsma.com/audits");
    const bad = await call("token_hash=abc&type=email&next=//evil.com");
    expect(bad.headers.get("location")).toBe("https://brandsight.blitzsma.com/dashboard?welcome=1");
  });

  it("sends an expired or already-used link to log in with a clear message", async () => {
    verifyOtp.mockResolvedValue({ error: { message: "Token has expired", status: 403 } });
    const res = await call("token_hash=abc&type=email");
    expect(res.headers.get("location")).toBe("https://brandsight.blitzsma.com/login?error=link_expired");
  });

  it("rejects a missing token or an unknown type without calling Supabase", async () => {
    for (const q of ["type=email", "token_hash=abc", "token_hash=abc&type=admin"]) {
      const res = await call(q);
      expect(res.headers.get("location")).toBe("https://brandsight.blitzsma.com/login?error=link_expired");
    }
    expect(verifyOtp).not.toHaveBeenCalled();
  });
});
