"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Starts its children afresh when the reader comes back to a page they had used. Next keeps a
 * visited route mounted in <Activity mode="hidden">, so a form would otherwise still show the notice
 * of its last submission (or half-typed values) on return. Hiding runs effect cleanups: if anything
 * was typed or submitted inside, the cleanup bumps a key and the children remount when the page is
 * shown again. Untouched children are left alone, which also keeps React's development double run of
 * effects from remounting them just after the first render.
 */
export function FreshOnReturn({ children }: { children: ReactNode }) {
  const [generation, setGeneration] = useState(0);
  const isUsedRef = useRef(false);

  useEffect(
    () => () => {
      if (!isUsedRef.current) return;
      isUsedRef.current = false;
      setGeneration((current) => current + 1);
    },
    [],
  );

  const markUsed = () => {
    isUsedRef.current = true;
  };

  return (
    <div key={generation} className="contents" onInputCapture={markUsed} onSubmitCapture={markUsed}>
      {children}
    </div>
  );
}
