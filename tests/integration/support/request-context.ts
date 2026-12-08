/**
 * Stand-in for `next/headers` in the commerce integration tests. Wire it up in a test file with
 *   vi.mock("next/headers", () => import("./support/request-context"));
 * and run every service call inside `runInRequest(jar, ...)`. A `CookieJar` plays one browser: cookies
 * the services set are kept and sent with the next request from the same jar. Requests that run at the
 * same time keep their own cookies and headers (AsyncLocalStorage), so concurrency can be tested.
 */
import { AsyncLocalStorage } from "node:async_hooks";

interface CookieWriteOptions {
  maxAge?: number;
  expires?: Date;
}

export interface StoredCookie {
  name: string;
  value: string;
}

/** The cookies of one browser, with the subset of the Next.js cookie store API the app uses. */
export class CookieJar {
  private readonly values = new Map<string, string>();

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

  /** An expired cookie (maxAge 0 or a past `expires`) removes it, as a browser would. */
  set(name: string, value: string, options: CookieWriteOptions = {}): void {
    const isExpired =
      options.maxAge === 0 || (options.expires !== undefined && options.expires.getTime() <= Date.now());
    if (isExpired) this.values.delete(name);
    else this.values.set(name, value);
  }

  delete(name: string): void {
    this.values.delete(name);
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
const ADDRESS_POOL_SIZE = 250;
let requestCount = 0;

/** Run `work` as one request sent by the browser `jar`. */
export function runInRequest<T>(jar: CookieJar, work: () => Promise<T>, options: RequestOptions = {}): Promise<T> {
  requestCount += 1;
  const ip = options.ip ?? `198.51.100.${requestCount % ADDRESS_POOL_SIZE}`;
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
