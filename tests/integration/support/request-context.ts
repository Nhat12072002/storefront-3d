/**
 * Stand-in for `next/headers` in the commerce integration tests. Wire it up in a test file with
 *   vi.mock("next/headers", () => import("./support/request-context"));
 * and run every service call inside `runInRequest(jar, ...)`. A `CookieJar` plays one browser: cookies
 * the services set are kept and sent with the next request from the same jar. Requests that run at the
 * same time keep their own cookies and headers (AsyncLocalStorage), so concurrency can be tested.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { randomInt } from "node:crypto";

/** The digest of the error `notFound()` throws: what a refused page, read or customer action rejects with. */
export const NOT_FOUND_DIGEST = "NEXT_HTTP_ERROR_FALLBACK;404";

interface CookieWriteOptions {
  maxAge?: number;
  expires?: Date;
  path?: string;
  domain?: string;
}

export interface StoredCookie {
  name: string;
  value: string;
}

/** A missing path is "/", as Next.js writes it. */
function scopeOf(options: CookieWriteOptions): string {
  return `${options.domain ?? ""} ${options.path ?? "/"}`;
}

/** The cookies of one browser, with the subset of the Next.js cookie store API the app uses. */
export class CookieJar {
  private readonly values = new Map<string, string>();
  /** Where each cookie lives: a browser removes a cookie only by a write with the same domain and path. */
  private readonly scopes = new Map<string, string>();

  get(name: string): StoredCookie | undefined {
    const value = this.values.get(name);
    return value === undefined ? undefined : { name, value };
  }

  getAll(): StoredCookie[] {
    return [...this.values].map(([name, value]) => ({ name, value }));
  }

  has(name: string): boolean {
    return this.values.has(name);
  }

  /**
   * An expired write (maxAge 0 or a past `expires`) removes the cookie of the same name, domain and
   * path, as a browser would; one with another path or domain leaves it in place.
   */
  set(name: string, value: string, options: CookieWriteOptions = {}): void {
    const scope = scopeOf(options);
    const isExpired =
      options.maxAge === 0 || (options.expires !== undefined && options.expires.getTime() <= Date.now());
    if (!isExpired) {
      this.values.set(name, value);
      this.scopes.set(name, scope);
    } else if (this.scopes.get(name) === scope) {
      this.values.delete(name);
      this.scopes.delete(name);
    }
  }

  delete(name: string): void {
    this.values.delete(name);
    this.scopes.delete(name);
  }
}

interface RequestContext {
  jar: CookieJar;
  headers: Headers;
}

export interface RequestOptions {
  /** Client address for rate limits; every request gets a fresh one by default. */
  ip?: string;
}

const requestStorage = new AsyncLocalStorage<RequestContext>();

/**
 * A random address in 198.18.0.0/15 (reserved for benchmarking). Rate-limit counts live in the test
 * database, which every test file of a run shares, so addresses must not repeat from file to file.
 */
function randomClientAddress(): string {
  return `198.${18 + randomInt(2)}.${randomInt(256)}.${randomInt(1, 255)}`;
}

/** Run `work` as one request sent by the browser `jar`. */
export function runInRequest<T>(jar: CookieJar, work: () => Promise<T>, options: RequestOptions = {}): Promise<T> {
  const ip = options.ip ?? randomClientAddress();
  const headerValues = new Headers({ "x-forwarded-for": ip, "user-agent": "vitest" });
  return requestStorage.run({ jar, headers: headerValues }, work);
}

function currentRequest(): RequestContext {
  const context = requestStorage.getStore();
  if (!context) throw new Error("next/headers was used outside runInRequest().");
  return context;
}

export async function cookies(): Promise<CookieJar> {
  return currentRequest().jar;
}

export async function headers(): Promise<Headers> {
  return currentRequest().headers;
}
