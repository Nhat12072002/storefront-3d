"use client";

import { useEffect } from "react";

import "./globals.css";

interface GlobalErrorProps {
  error: unknown;
  retry: () => void;
}

/**
 * Last-resort boundary when the root layout itself fails. It renders its own document, so it keeps
 * to system fonts and the base tokens of globals.css.
 */
export default function GlobalError({ error, retry }: GlobalErrorProps) {
  useEffect(() => {
    console.error("root layout failed", error);
  }, [error]);

  return (
    <html lang="en">
      <body className="ground-stone flex min-h-dvh flex-col justify-center gap-6 px-margin">
        <p className="type-label text-error">Something went wrong</p>
        <h1 className="text-headline">The store could not be loaded.</h1>
        <button
          type="button"
          onClick={retry}
          className="min-h-13 self-start rounded-xs bg-accent-fill px-6 text-small font-medium text-on-accent"
        >
          Try again
        </button>
      </body>
    </html>
  );
}
