import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Admin and per-account usage grants vs the free-tier audit cap. Mirrors the
// mocking approach in audit-free-tier-cap.test.ts.
vi.mock("server-only", () => ({}));

const mockRedirect = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT:${path}`);
});
vi.mock("next/navigation", () => ({ redirect: (p: string) => mockRedirect(p) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const BASE_USER = { id: "user-1" };
const AUDIT = {
  id: "audit-1",
  owner_id: BASE_USER.id,
  audit_type: "quick" as const,
  status: "draft" as const,
  brand_id: "brand-1",
};

function makeSupabase(opts: { freeAuditCount: number; user?: Record<string, unknown>; auditType?: "quick" | "deep" }) {
  const USER = { ...BASE_USER, ...(opts.user ?? {}) };
  const countQueryArgs: { auditType?: unknown; ownerId?: unknown; statuses?: unknown } = {};

  const auditsTable = {
    // Distinguishes the initial by-id lookup from the free-tier count
    // query by whether `{ count: "exact", head: true }` was passed —
    // matches the two real shapes submitAuditForProcessingAction uses.
    select: (_cols: string, selectOpts?: { count?: string; head?: boolean }) => {
      if (selectOpts?.count) {
        const chain = {
          eq: (col: string, val: unknown) => {
            if (col === "owner_id") countQueryArgs.ownerId = val;
            if (col === "audit_type") countQueryArgs.auditType = val;
            return chain;
          },
          in: async (col: string, vals: unknown) => {
            if (col === "status") countQueryArgs.statuses = vals;
            return { count: opts.freeAuditCount, error: null };
          },
        };
        return chain;
      }
      const chain = {
        eq: () => chain,
        maybeSingle: async () => ({ data: { ...AUDIT, audit_type: opts.auditType ?? AUDIT.audit_type }, error: null }),
      };
      return chain;
    },
    update: () => ({ eq: () => ({ eq: async () => ({ error: null }) }) }),
  };

  const responsesTable = { select: () => ({ eq: async () => ({ data: [], error: null }) }) };
  const brandsTable = { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: "brand-1", name: "Test Co" }, error: null }) }) }) };

  return {
    client: {
      auth: { getUser: async () => ({ data: { user: USER } }) },
      from: (table: string) => {
        if (table === "audits") return auditsTable;
        if (table === "audit_responses") return responsesTable;
        if (table === "brands") return brandsTable;
        throw new Error(`Unexpected table in test: ${table}`);
      },
    },
    getCountQueryArgs: () => countQueryArgs,
  };
}


async function submit(opts: Parameters<typeof makeSupabase>[0]) {
  const { client } = makeSupabase(opts);
  // Fresh module graph per call so each gets its own mocked client.
  vi.resetModules();
  vi.doMock("@/lib/supabase/server", () => ({ createClient: async () => client }));
  const { submitAuditForProcessingAction } = await import("@/lib/actions/audits");
  try {
    return await submitAuditForProcessingAction("audit-1");
  } catch (e) {
    // Passing the cap check ends in a redirect or a later validation error, never the cap message.
    return { error: String(e) };
  }
}

describe("usage grants and admin access vs the free-tier cap", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.MAX_FREE_DEEP_AUDITS_PER_ACCOUNT = "2";
    process.env.ADMIN_EMAILS = "boss@example.com";
  });
  afterEach(() => {
    delete process.env.MAX_FREE_DEEP_AUDITS_PER_ACCOUNT;
    delete process.env.ADMIN_EMAILS;
  });

  it("blocks an ordinary account at the free cap", async () => {
    const r = await submit({ freeAuditCount: 2, auditType: "deep", user: { email: "u@example.com" } });
    expect(r.error).toMatch(/all 2 free deep audits/i);
  });

  it("never applies the cap to an admin", async () => {
    const r = await submit({ freeAuditCount: 50, auditType: "deep", user: { email: "BOSS@example.com" } });
    expect(r.error ?? "").not.toMatch(/free deep audit/i);
  });

  it("never applies the cap to an account an admin marked unlimited", async () => {
    const r = await submit({
      freeAuditCount: 50,
      auditType: "deep",
      user: { email: "teammate@example.com", app_metadata: { usage_grants: { unlimited: true } } },
    });
    expect(r.error ?? "").not.toMatch(/deep audit/i);
  });

  it("adds granted bonus audits on top of the free allowance", async () => {
    const grants = { usage_grants: { deep: 10 } };
    const under = await submit({ freeAuditCount: 11, auditType: "deep", user: { email: "t@example.com", app_metadata: grants } });
    expect(under.error ?? "").not.toMatch(/deep audit/i);

    const at = await submit({ freeAuditCount: 12, auditType: "deep", user: { email: "t@example.com", app_metadata: grants } });
    expect(at.error).toMatch(/all 12 deep audits available/i);
  });

  it("applies quick grants only to quick audits", async () => {
    process.env.MAX_FREE_QUICK_AUDITS_PER_ACCOUNT = "5";
    const r = await submit({
      freeAuditCount: 5,
      auditType: "quick",
      user: { email: "t@example.com", app_metadata: { usage_grants: { deep: 50 } } },
    });
    expect(r.error).toMatch(/all 5 free quick audits/i);
    delete process.env.MAX_FREE_QUICK_AUDITS_PER_ACCOUNT;
  });
});
