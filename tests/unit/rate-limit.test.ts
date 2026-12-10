import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

const request = vi.hoisted(() => ({ headers: {} as Record<string, string> }));
// A database whose rate-limit table always fails, to exercise the error policy.
const failingBuckets = vi.hoisted(() => ({
  findUnique: vi.fn(),
  create: vi.fn(),
  updateMany: vi.fn(),
  deleteMany: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers(request.headers) }));
vi.mock("@/lib/db", () => ({ db: { rateLimitBucket: failingBuckets } }));

import { getClientIp, rateLimit } from "@/lib/rate-limit";

const OPTIONS = { limit: 1, windowMs: 60_000 };

describe("rateLimit", () => {
  let consoleError: MockInstance<typeof console.error>;

  beforeEach(() => {
    for (const method of Object.values(failingBuckets)) method.mockRejectedValue(new Error("database is down"));
    consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
    consoleError.mockRestore();
  });

  it("fails closed by default: a store error reaches the caller", async () => {
    await expect(rateLimit("account:signInPerIp:203.0.113.7", OPTIONS)).rejects.toThrow("database is down");
  });

  it("fails open when asked, and logs the scope but not the address", async () => {
    expect(await rateLimit("contact:203.0.113.7", { ...OPTIONS, failOpen: true })).toEqual({ ok: true, retryAfterMs: 0 });
    const messages = consoleError.mock.calls.map((call) => String(call[0]));
    expect(messages.some((message) => message.includes('"contact"'))).toBe(true);
    expect(messages.some((message) => message.includes("203.0.113.7"))).toBe(false);
  });

  it("refuses a limit below one without asking the store", async () => {
    expect(await rateLimit("contact:203.0.113.7", { limit: 0, windowMs: 5_000 })).toEqual({ ok: false, retryAfterMs: 5_000 });
    expect(failingBuckets.findUnique).not.toHaveBeenCalled();
  });

  it("keeps the counts in the process with RATE_LIMIT_STORE=memory", async () => {
    vi.stubEnv("RATE_LIMIT_STORE", "memory");
    expect((await rateLimit("memory-test:203.0.113.7", OPTIONS)).ok).toBe(true);
    expect((await rateLimit("memory-test:203.0.113.7", OPTIONS)).ok).toBe(false);
    expect(failingBuckets.findUnique).not.toHaveBeenCalled();
  });

  it("counts keys longer than 200 characters by their first 200", async () => {
    vi.stubEnv("RATE_LIMIT_STORE", "memory");
    const prefix = `long-key:${"x".repeat(200)}`;
    expect((await rateLimit(`${prefix}a`, OPTIONS)).ok).toBe(true);
    expect((await rateLimit(`${prefix}b`, OPTIONS)).ok).toBe(false);
  });

  it("refuses an unknown store instead of silently picking one", async () => {
    vi.stubEnv("RATE_LIMIT_STORE", "redis");
    await expect(rateLimit("contact:203.0.113.7", { ...OPTIONS, failOpen: true })).rejects.toThrow(/RATE_LIMIT_STORE/);
  });
});

describe("getClientIp", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reads the request headers with the settings from the environment", async () => {
    request.headers = { "x-forwarded-for": "6.6.6.6, 203.0.113.7, 198.51.100.9", "x-real-ip": "6.6.6.6" };
    expect(await getClientIp()).toBe("198.51.100.9");
    vi.stubEnv("TRUSTED_PROXY_HOPS", "2");
    expect(await getClientIp()).toBe("203.0.113.7");
    vi.stubEnv("CLIENT_IP_HEADER", "x-real-ip");
    expect(await getClientIp()).toBe("6.6.6.6");
  });
});
