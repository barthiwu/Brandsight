import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
const notify = vi.fn(async () => {});
vi.mock("@/lib/notifications/adminAlert", () => ({ notifyAdminOfPipelineFailure: notify }));

const { STALE_AUDIT_ERROR, computeStaleCutoff, parseStaleMinutes, sweepStaleAudits, touchProcessingHeartbeat } =
  await import("@/lib/audits/staleSweep");

// Hand-built Supabase chain: update(...).eq(...).or(...).select(...) for the
// sweep and update(...).eq(...).eq(...) for the heartbeat.
function sweepClient(result: { data: { id: string }[] | null; error: { code?: string; message: string } | null }) {
  const calls: { update?: unknown; eq?: unknown[]; or?: string } = { eq: [] };
  const chain = {
    update: (v: unknown) => {
      calls.update = v;
      return chain;
    },
    eq: (...a: unknown[]) => {
      calls.eq!.push(a);
      return chain;
    },
    or: (f: string) => {
      calls.or = f;
      return chain;
    },
    select: async () => result,
  };
  return { client: { from: vi.fn(() => chain) } as never, calls };
}

describe("parseStaleMinutes", () => {
  it("defaults to 20 when unset, empty or not a number", () => {
    expect(parseStaleMinutes(undefined)).toBe(20);
    expect(parseStaleMinutes("")).toBe(20);
    expect(parseStaleMinutes("abc")).toBe(20);
  });
  it("accepts a sensible value", () => {
    expect(parseStaleMinutes("30")).toBe(30);
  });
  it("clamps to 5-240 so a typo can't sweep healthy runs", () => {
    expect(parseStaleMinutes("0")).toBe(5);
    expect(parseStaleMinutes("1")).toBe(5);
    expect(parseStaleMinutes("99999")).toBe(240);
  });
});

describe("computeStaleCutoff", () => {
  it("subtracts the window from now", () => {
    const now = new Date("2026-12-22T10:00:00.000Z");
    expect(computeStaleCutoff(now, 20)).toBe("2026-12-22T09:40:00.000Z");
  });
});

describe("sweepStaleAudits", () => {
  beforeEach(() => {
    notify.mockClear();
    delete process.env.STALE_AUDIT_MINUTES;
  });
  afterEach(() => vi.restoreAllMocks());

  it("marks stale processing audits failed, returns their ids and alerts", async () => {
    const { client, calls } = sweepClient({ data: [{ id: "a1" }, { id: "a2" }], error: null });
    const ids = await sweepStaleAudits(client, new Date("2026-12-22T10:00:00.000Z"));

    expect(ids).toEqual(["a1", "a2"]);
    expect(calls.update).toEqual({ status: "failed", processing_error: STALE_AUDIT_ERROR });
    expect(calls.eq).toEqual([["status", "processing"]]);
    expect(calls.or).toContain("processing_locked_at.lt.2026-12-22T09:40:00.000Z");
    expect(calls.or).toContain("and(processing_locked_at.is.null,updated_at.lt.2026-12-22T09:40:00.000Z)");
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it("honours STALE_AUDIT_MINUTES", async () => {
    process.env.STALE_AUDIT_MINUTES = "60";
    const { client, calls } = sweepClient({ data: [], error: null });
    await sweepStaleAudits(client, new Date("2026-12-22T10:00:00.000Z"));
    expect(calls.or).toContain("2026-12-22T09:00:00.000Z");
  });

  it("returns [] and does not alert when nothing is stale", async () => {
    const { client } = sweepClient({ data: [], error: null });
    expect(await sweepStaleAudits(client)).toEqual([]);
    expect(notify).not.toHaveBeenCalled();
  });

  it("never throws on a database error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = sweepClient({ data: null, error: { code: "500", message: "boom" } });
    expect(await sweepStaleAudits(client)).toEqual([]);
  });

  it("never throws if the client itself blows up", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const client = {
      from: () => {
        throw new Error("network down");
      },
    } as never;
    expect(await sweepStaleAudits(client)).toEqual([]);
  });
});

describe("touchProcessingHeartbeat", () => {
  it("only updates rows still in processing", async () => {
    const update = vi.fn();
    const eq = vi.fn();
    const client = {
      from: () => ({
        update: (v: unknown) => {
          update(v);
          return {
            eq: (...a1: unknown[]) => {
              eq(...a1);
              return {
                eq: async (...a2: unknown[]) => {
                  eq(...a2);
                  return { error: null };
                },
              };
            },
          };
        },
      }),
    } as never;

    await touchProcessingHeartbeat(client, "a1");
    expect(update).toHaveBeenCalledWith({ processing_locked_at: expect.any(String) });
    expect(eq).toHaveBeenCalledWith("id", "a1");
    expect(eq).toHaveBeenCalledWith("status", "processing");
  });

  it("swallows errors", async () => {
    const client = {
      from: () => {
        throw new Error("down");
      },
    } as never;
    await expect(touchProcessingHeartbeat(client, "a1")).resolves.toBeUndefined();
  });
});
