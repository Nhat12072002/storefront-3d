"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { SheetRule } from "@/components/ui/sheet-rule";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";

interface AdminErrorProps {
  error: unknown;
  retry: () => void;
}

/**
 * Error boundary of the admin pages: the shell and its navigation stay, the page offers a retry and
 * the way to the overview. It renders inside the layout's <main>, so it adds no landmark.
 */
export default function AdminError({ error, retry }: AdminErrorProps) {
  useEffect(() => {
    console.error("[admin] page failed", error);
  }, [error]);

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <SheetRule items={[{ label: "Admin", href: routes.admin() }, { label: "Error" }]} note="Something went wrong" />
      <div className="flex flex-col gap-4">
        <h1 className="text-title">This page could not be loaded.</h1>
        <p className="max-w-[56ch] text-body text-fg-muted">
          Try again. If it keeps failing, the server log has the details.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <Button size="sm" isMagnetic={false} onClick={retry}>
          Try again
        </Button>
        <TextLink href={routes.admin()} variant="standalone">
          Back to the overview
        </TextLink>
      </div>
    </div>
  );
}
