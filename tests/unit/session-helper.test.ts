import { beforeEach, describe, expect, it, vi } from "vitest";

// isSignedIn() lets public pages (landing, How it works, Terms, Privacy) show
// "Go to dashboard" instead of "Log in" to someone who is already signed in.

vi.mock("server-only", () => ({}));

const getAll = vi.fn();
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll }) }));

const getUser = vi.fn();
const createClient = vi.fn(async () => ({ auth: { getUser } }));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => createClient() }));

const { isSignedIn } = await import("@/lib/auth/session");

beforeEach(() => {
  getAll.mockReset();
  getUser.mockReset();
  createClient.mockClear();
});

describe("isSignedIn", () => {
  it("is false, without calling Supabase, when there is no auth cookie", async () => {
    getAll.mockReturnValue([{ name: "theme", value: "dark" }]);
    expect(await isSignedIn()).toBe(false);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("is true when the auth cookie belongs to a real user", async () => {
    getAll.mockReturnValue([{ name: "sb-abc123-auth-token", value: "x" }]);
    getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    expect(await isSignedIn()).toBe(true);
  });

  it("also recognises a chunked auth cookie", async () => {
    getAll.mockReturnValue([{ name: "sb-abc123-auth-token.0", value: "x" }]);
    getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    expect(await isSignedIn()).toBe(true);
  });

  it("is false when the cookie is stale and Supabase finds no user", async () => {
    getAll.mockReturnValue([{ name: "sb-abc123-auth-token", value: "expired" }]);
    getUser.mockResolvedValue({ data: { user: null } });
    expect(await isSignedIn()).toBe(false);
  });

  it("is false, never throws, when Supabase is unreachable", async () => {
    getAll.mockReturnValue([{ name: "sb-abc123-auth-token", value: "x" }]);
    getUser.mockRejectedValue(new Error("network down"));
    expect(await isSignedIn()).toBe(false);
  });
});
