"use client";

import type { ReactNode } from "react";

import { MotionPreferences } from "@/components/providers/motion-preferences";
import { SmoothScroll } from "@/components/providers/smooth-scroll";
import { Toaster } from "@/components/providers/toaster";

/** Everything the root layout wraps around a page: motion defaults, smooth scrolling, toasts. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <MotionPreferences>
      <SmoothScroll>{children}</SmoothScroll>
      <Toaster />
    </MotionPreferences>
  );
}
