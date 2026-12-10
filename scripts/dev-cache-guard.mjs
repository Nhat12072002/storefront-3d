/**
 * Clears the development cache when it belongs to another checkout. Runs before `npm run dev`
 * (the `predev` script); `npm run dev:fresh` runs it with --reset to clear the cache unconditionally.
 *
 * Why: `next dev` keeps Turbopack's work in .next/dev between runs (turbopackFileSystemCacheForDev,
 * on by default since Next.js 16.1). After switching branches, that cache has been seen to hold on
 * to an import error the new checkout no longer has, and the page then reloads in a loop. Starting
 * cold after a branch switch costs one slower first compile; nothing else is lost.
 *
 * The cache is never touched while the dev server that owns it is still running (.next/dev/lock
 * names its process), and outside a git checkout the script does nothing.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const DEV_DIR = path.resolve(".next", "dev");
const LOCK_FILE = path.join(DEV_DIR, "lock");
/**
 * Which checkout the cache was built on. It lives in the cache folder, which both `next dev` and
 * `next build` keep (a build deletes the rest of .next), and is written again after every clear.
 */
const MARKER_FILE = path.join(DEV_DIR, "cache", "sotto-checkout.txt");
const isReset = process.argv.includes("--reset");

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
}

/** The branch, or the commit when HEAD is detached; null outside a git checkout. */
function currentCheckout() {
  try {
    const branch = git("rev-parse", "--abbrev-ref", "HEAD");
    return branch === "HEAD" ? `commit ${git("rev-parse", "--short", "HEAD")}` : `branch ${branch}`;
  } catch {
    return null;
  }
}

function readText(file) {
  try {
    return readFileSync(file, "utf8").trim();
  } catch {
    return null;
  }
}

/** The pid in the dev server's lockfile, if that process is still alive. */
function runningDevServerPid() {
  const lock = readText(LOCK_FILE);
  if (!lock) return null;
  try {
    const { pid } = JSON.parse(lock);
    if (!Number.isInteger(pid)) return null;
    process.kill(pid, 0); // Signal 0 only checks that the process exists.
    return pid;
  } catch {
    return null;
  }
}

function clearCache(reason) {
  const pid = runningDevServerPid();
  if (pid !== null) {
    console.warn(`[dev-cache] Not clearing .next/dev: the dev server (pid ${pid}) is still running. Stop it first.`);
    return false;
  }
  rmSync(DEV_DIR, { recursive: true, force: true });
  console.log(`[dev-cache] Cleared .next/dev (${reason}).`);
  return true;
}

const checkout = currentCheckout();
const previous = readText(MARKER_FILE);
const hasCache = existsSync(DEV_DIR);

let isCurrent = true;
if (isReset) {
  isCurrent = hasCache ? clearCache("--reset") : true;
} else if (checkout && previous && previous !== checkout && hasCache) {
  isCurrent = clearCache(`it was built on ${previous}, this is ${checkout}`);
}

// A cache that could not be cleared still belongs to the old checkout, so the marker keeps saying so.
if (checkout && isCurrent) {
  mkdirSync(path.dirname(MARKER_FILE), { recursive: true });
  writeFileSync(MARKER_FILE, `${checkout}\n`);
}
