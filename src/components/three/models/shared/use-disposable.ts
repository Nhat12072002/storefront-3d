"use client";

import { useEffect, useMemo } from "react";

interface Disposable {
  dispose(): void;
}

/**
 * Builds a three.js resource (geometry, material) from plain inputs and disposes it when the
 * inputs change or the component unmounts. `key` must change whenever the factory's inputs do;
 * the models derive it from their layout numbers, so a resource is rebuilt only when its shape
 * really changes.
 */
export function useDisposable<T extends Disposable>(factory: () => T, key: string): T {
  // The factory is recreated every render; `key` is the stable identity of its inputs.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(() => factory(), [key]);
  useEffect(() => () => value.dispose(), [value]);
  return value;
}

/** Same as `useDisposable` for a record of resources built together. */
export function useDisposableRecord<T extends { [K in keyof T]: Disposable }>(factory: () => T, key: string): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(() => factory(), [key]);
  useEffect(() => () => (Object.values(value) as Disposable[]).forEach((item) => item.dispose()), [value]);
  return value;
}
