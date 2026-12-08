"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { MAIN_CONTENT_ID } from "@/components/ui/skip-link";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";

interface StoreErrorProps {
  error: unknown;
  retry: () => void;
}

/** Error boundary of the store pages: the shell stays, the page offers a retry and a way home. */
export default function StoreError({ error, retry }: StoreErrorProps) {
  useEffect(() => {
    console.error("store page failed", error);
  }, [error]);

  return (
    <main id={MAIN_CONTENT_ID} className="mx-auto flex w-full max-w-page flex-1 flex-col gap-8 px-margin py-section">
      <p className="type-label text-error">Something went wrong</p>
      <h1 className="max-w-[16ch] text-headline">This page could not be loaded.</h1>
      <p className="max-w-[48ch] text-lead text-fg-muted">
        It is probably a short interruption. Try again, or go back to the shop.
      </p>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <Button onClick={retry}>Try again</Button>
        <TextLink href={routes.shop()} variant="standalone">
          Browse the shop
        </TextLink>
      </div>
    </main>
  );
}
