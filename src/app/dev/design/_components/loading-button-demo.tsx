"use client";

import { Check } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { ICON_PROPS } from "@/components/ui/icon";
import { announce } from "@/components/ui/toast-store";

/** How long the pretend request takes, long enough to see the spinner. */
const DEMO_REQUEST_MS = 1600;

/** A primary button that runs a pretend request: loading, then a short confirmation. */
export function LoadingButtonDemo() {
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle");

  useEffect(() => {
    if (status !== "loading") return;
    const timer = window.setTimeout(() => {
      setStatus("done");
      announce("Added to cart");
    }, DEMO_REQUEST_MS);
    return () => window.clearTimeout(timer);
  }, [status]);

  return (
    <Button
      isLoading={status === "loading"}
      iconStart={status === "done" ? <Check {...ICON_PROPS} className="size-4" /> : undefined}
      onClick={() => setStatus("loading")}
    >
      {status === "done" ? "Added to cart" : "Add to cart"}
    </Button>
  );
}
