import { describe, expect, it } from "vitest";

import {
  normalizeClientAddress,
  readClientIpConfig,
  resolveClientIp,
  UNKNOWN_CLIENT_IP,
  type ClientIpConfig,
} from "@/lib/rate-limit/client-ip";

function config(trustedProxyHops: number, clientIpHeader: string | null = null): ClientIpConfig {
  return { trustedProxyHops, clientIpHeader };
}

function resolve(headerValues: Record<string, string>, settings: ClientIpConfig): string {
  return resolveClientIp(new Headers(headerValues), settings);
}

describe("client address", () => {
  it("reads the address Next.js records for a direct peer", () => {
    expect(resolve({ "x-forwarded-for": "203.0.113.7" }, config(0))).toBe("203.0.113.7");
  });

  it("reads the chain from the right, so entries a client prepends are ignored", () => {
    // A client sent "1.1.1.1, 2.2.2.2"; one proxy appended the address it saw.
    const forwarded = { "x-forwarded-for": "1.1.1.1, 2.2.2.2, 203.0.113.7" };
    expect(resolve(forwarded, config(0))).toBe("203.0.113.7");
    expect(resolve(forwarded, config(1))).toBe("203.0.113.7");
  });

  it("skips the entries written by the trusted proxies about each other", () => {
    // Client 203.0.113.7 -> CDN edge 198.51.100.9 -> nginx -> app.
    const forwarded = { "x-forwarded-for": "6.6.6.6, 203.0.113.7, 198.51.100.9" };
    expect(resolve(forwarded, config(2))).toBe("203.0.113.7");
    expect(resolve(forwarded, config(3))).toBe("6.6.6.6");
  });

  it("falls back to the first entry when the chain is shorter than the proxies", () => {
    expect(resolve({ "x-forwarded-for": "203.0.113.7" }, config(3))).toBe("203.0.113.7");
  });

  it("ignores X-Real-IP unless it is the configured header", () => {
    const spoofed = { "x-real-ip": "6.6.6.6", "x-forwarded-for": "203.0.113.7" };
    expect(resolve(spoofed, config(0))).toBe("203.0.113.7");
    expect(resolve({ "x-real-ip": "6.6.6.6" }, config(0))).toBe(UNKNOWN_CLIENT_IP);
    expect(resolve(spoofed, config(0, "x-real-ip"))).toBe("6.6.6.6");
  });

  it("falls back to X-Forwarded-For when the configured header is missing or invalid", () => {
    expect(resolve({ "x-forwarded-for": "203.0.113.7" }, config(0, "cf-connecting-ip"))).toBe("203.0.113.7");
    const invalid = { "cf-connecting-ip": "not-an-address", "x-forwarded-for": "203.0.113.7" };
    expect(resolve(invalid, config(0, "cf-connecting-ip"))).toBe("203.0.113.7");
  });

  it("answers unknown without headers, with empty entries, or with something that is not an address", () => {
    expect(resolve({}, config(0))).toBe(UNKNOWN_CLIENT_IP);
    expect(resolve({ "x-forwarded-for": " , " }, config(0))).toBe(UNKNOWN_CLIENT_IP);
    expect(resolve({ "x-forwarded-for": "203.0.113.7, unknown" }, config(1))).toBe(UNKNOWN_CLIENT_IP);
    expect(resolve({ "x-forwarded-for": "203.0.113.7, <script>" }, config(1))).toBe(UNKNOWN_CLIENT_IP);
    expect(resolve({ "x-forwarded-for": `${"9".repeat(80)}` }, config(1))).toBe(UNKNOWN_CLIENT_IP);
  });

  it("keeps one key per client: no ports, no zones, mapped IPv4 as IPv4", () => {
    expect(normalizeClientAddress("203.0.113.7:51234")).toBe("203.0.113.7");
    expect(normalizeClientAddress("[2001:db8::1]:443")).toBe("2001:db8:0:0::/64");
    expect(normalizeClientAddress("fe80::1%eth0")).toBe("fe80:0:0:0::/64");
    expect(normalizeClientAddress("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(normalizeClientAddress("::FFFF:CB00:7107")).toBe("203.0.113.7");
  });

  it("counts an IPv6 client by its /64 network", () => {
    expect(normalizeClientAddress("2001:DB8:aaaa:bbbb:1:2:3:4")).toBe("2001:db8:aaaa:bbbb::/64");
    expect(normalizeClientAddress("2001:db8:aaaa:bbbb::ffff")).toBe("2001:db8:aaaa:bbbb::/64");
    expect(normalizeClientAddress("2001:db8::")).toBe("2001:db8:0:0::/64");
    expect(normalizeClientAddress("::1")).toBe("0:0:0:0::/64");
    expect(normalizeClientAddress("64:ff9b::192.0.2.33")).toBe("64:ff9b:0:0::/64");
    expect(resolve({ "x-forwarded-for": "6.6.6.6, 2001:db8:1:2:3:4:5:6" }, config(1))).toBe("2001:db8:1:2::/64");
  });
});

describe("client address settings", () => {
  it("defaults to no proxy and no client header", () => {
    expect(readClientIpConfig({})).toEqual({ trustedProxyHops: 0, clientIpHeader: null });
    expect(readClientIpConfig({ TRUSTED_PROXY_HOPS: " ", CLIENT_IP_HEADER: "" })).toEqual({
      trustedProxyHops: 0,
      clientIpHeader: null,
    });
  });

  it("reads the proxy count and the header name", () => {
    expect(readClientIpConfig({ TRUSTED_PROXY_HOPS: "2", CLIENT_IP_HEADER: " X-Real-IP " })).toEqual({
      trustedProxyHops: 2,
      clientIpHeader: "x-real-ip",
    });
  });

  it("refuses malformed values instead of guessing", () => {
    expect(() => readClientIpConfig({ TRUSTED_PROXY_HOPS: "-1" })).toThrow(/TRUSTED_PROXY_HOPS/);
    expect(() => readClientIpConfig({ TRUSTED_PROXY_HOPS: "true" })).toThrow(/TRUSTED_PROXY_HOPS/);
    expect(() => readClientIpConfig({ CLIENT_IP_HEADER: "x real ip" })).toThrow(/CLIENT_IP_HEADER/);
  });
});
