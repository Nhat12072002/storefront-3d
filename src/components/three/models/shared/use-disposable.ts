"use client";

import { useEffect, useMemo } from "react";

import { holdPrebuilt, peekPrebuilt } from "./geometry-prebuild";

interface Disposable {
  dispose(): void;
}

/**
 * Builds a three.js resource (geometry, material) from plain inputs and disposes it when the
 * inputs change or the component unmounts. `key` must change whenever the factory's inputs do;
 * the models derive it from their layout numbers, so a resource is rebuilt only when its shape
 * really changes.
 *
 * A piece the model's geometry plan prebuilt under the same key (geometry-prebuild.ts) stands in
 * for the factory: the mount only takes it, and shares it with any other mount of the key (the
 * store disposes it after the last one lets go). The value is read while rendering and held once
 * mounted, so a render React discards leaves it for the next one. A value the factory built is
 * the component's own and is disposed on unmount.
 */
export function useDisposable<T extends Disposable>(factory: () => T, key: string): T {
  // The factory is recreated every render; `key` is the stable identity of its inputs.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(() => peekPrebuilt<T>(key) ?? factory(), [key]);
  useEffect(() => holdPrebuilt(key, value), [key, value]);
  return value;
}

/** Same as `useDisposable` for a record of resources built together (each member is disposed). */
export function useDisposableRecord<T extends { [K in keyof T]: Disposable }>(factory: () => T, key: string): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(() => peekPrebuilt<T>(key) ?? factory(), [key]);
  useEffect(() => holdPrebuilt(key, value), [key, value]);
  return value;
}
