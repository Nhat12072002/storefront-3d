// Vitest stub for `next/cache`: caching is a no-op under test; calls are recorded for assertions.
export const cacheCalls: Array<{ fn: string; args: unknown[] }> = [];

function record(fn: string) {
  return (...args: unknown[]): void => {
    cacheCalls.push({ fn, args });
  };
}

export const cacheTag = record("cacheTag");
export const cacheLife = record("cacheLife");
export const updateTag = record("updateTag");
export const revalidateTag = record("revalidateTag");
export const revalidatePath = record("revalidatePath");
export const refresh = record("refresh");

export function resetCacheCalls(): void {
  cacheCalls.length = 0;
}
