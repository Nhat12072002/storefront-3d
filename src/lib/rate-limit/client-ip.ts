import { isIP } from "node:net";

/**
 * Which client address the per-address rate limits count.
 *
 * What the app can see: `next start` (Next.js 16.5, server/base-server.js) sets `x-forwarded-for` to the TCP
 * peer only when the request has no such header (`??=`), and never appends the peer to a header that came
 * in. So:
 * - with no proxy, a request without the header carries its real peer, but a client that sends the header
 *   picks the address the app sees;
 * - behind proxies, the address of the proxy that connects to Next.js is in no header. The proxies write
 *   the right end of the chain; whatever is left of the first trusted proxy's entry came from the client.
 *
 * The rule: read X-Forwarded-For from the right and skip what the trusted proxies wrote about each other.
 * TRUSTED_PROXY_HOPS is the number of reverse proxies in front of the app, each of which either appends the
 * address it received the request from (nginx `$proxy_add_x_forwarded_for`) or overwrites the header:
 *   0  no proxy: the last entry, which is the peer as Next.js recorded it (spoofable, see above);
 *   1  one proxy (nginx, a load balancer, a hosting platform's edge): the last entry, which it wrote;
 *   n  the n-th entry from the right, for example 2 for a CDN in front of nginx.
 * A chain shorter than that falls back to its first entry. X-Real-IP and similar headers are ignored unless
 * CLIENT_IP_HEADER names one that the proxy overwrites on every request; that header then wins, and
 * X-Forwarded-For is the fallback for requests without it.
 *
 * One client gets one key: ports and IPv6 zones are dropped, IPv4-mapped IPv6 addresses become IPv4, and
 * IPv6 addresses are cut to their /64 network, the block a single subscriber is usually given, so a client
 * cannot reset its count by moving through its own block. Anything else becomes "unknown".
 */

export const UNKNOWN_CLIENT_IP = "unknown";

/** Longer than any address with a port, so longer values are not worth parsing. */
const MAX_ENTRY_LENGTH = 64;
const IPV6_GROUPS = 8;
const MAPPED_IPV4_MARKER = 0xffff;

export interface ClientIpConfig {
  /** Reverse proxies in front of the app (TRUSTED_PROXY_HOPS). */
  trustedProxyHops: number;
  /** Lowercase name of a header the proxy overwrites with the client address (CLIENT_IP_HEADER), or null. */
  clientIpHeader: string | null;
}

/** Read the settings from the environment. Throws on a malformed value rather than guess what was meant. */
export function readClientIpConfig(env: Record<string, string | undefined>): ClientIpConfig {
  const hops = env.TRUSTED_PROXY_HOPS?.trim() || "0";
  if (!/^\d{1,2}$/.test(hops)) {
    throw new Error(`TRUSTED_PROXY_HOPS must be how many proxies are in front of the app (0 for none), not "${hops}".`);
  }
  const header = env.CLIENT_IP_HEADER?.trim().toLowerCase() || null;
  if (header !== null && !/^[a-z0-9-]+$/.test(header)) {
    throw new Error(`CLIENT_IP_HEADER must be a header name such as "x-real-ip", not "${header}".`);
  }
  return { trustedProxyHops: Number(hops), clientIpHeader: header };
}

function splitList(value: string | null): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

/** The eight 16-bit groups of a valid IPv6 address (without zone), "::" and a dotted IPv4 tail expanded. */
function ipv6Groups(address: string): number[] {
  let text = address;
  const dottedTail = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(text);
  if (dottedTail) {
    const [a, b, c, d] = dottedTail.slice(1).map(Number);
    text = `${text.slice(0, dottedTail.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head, tail] = text.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? [] : Array<string>(IPV6_GROUPS - left.length - right.length).fill("0");
  return [...left, ...zeros, ...right].map((group) => Number.parseInt(group, 16));
}

function normalizeIPv6(address: string): string {
  const groups = ipv6Groups(address.toLowerCase());
  const isMappedIPv4 = groups.slice(0, 5).every((group) => group === 0) && groups[5] === MAPPED_IPV4_MARKER;
  if (isMappedIPv4) return [groups[6] >> 8, groups[6] & 0xff, groups[7] >> 8, groups[7] & 0xff].join(".");
  return `${groups
    .slice(0, 4)
    .map((group) => group.toString(16))
    .join(":")}::/64`;
}

/** The rate-limit form of one header entry, or null when it is not an IP address. */
export function normalizeClientAddress(entry: string | undefined): string | null {
  if (!entry || entry.length > MAX_ENTRY_LENGTH) return null;
  let text = entry.trim();
  const bracketed = /^\[([^\]]+)\](?::\d+)?$/.exec(text);
  if (bracketed) text = bracketed[1];
  else if (/^[\d.]+:\d+$/.test(text)) text = text.slice(0, text.lastIndexOf(":"));
  text = text.replace(/%.*$/, "");

  const version = isIP(text);
  if (version === 4) return text;
  if (version === 6) return normalizeIPv6(text);
  return null;
}

/** Minimal header reader, satisfied by the Web `Headers` that `next/headers` returns. */
export interface HeaderReader {
  get(name: string): string | null;
}

/** The client address of a request under `config`; see the comment at the top of this file. */
export function resolveClientIp(requestHeaders: HeaderReader, config: ClientIpConfig): string {
  if (config.clientIpHeader) {
    const fromHeader = normalizeClientAddress(splitList(requestHeaders.get(config.clientIpHeader)).at(-1));
    if (fromHeader) return fromHeader;
  }
  const chain = splitList(requestHeaders.get("x-forwarded-for"));
  if (chain.length === 0) return UNKNOWN_CLIENT_IP;
  // The proxy nearest the app is never in the chain, so n proxies put the client n - 1 entries from the end.
  const index = Math.max(chain.length - Math.max(config.trustedProxyHops, 1), 0);
  return normalizeClientAddress(chain[index]) ?? UNKNOWN_CLIENT_IP;
}
