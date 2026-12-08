"use client";

import { useRef, type ReactNode } from "react";

import { useReveal } from "@/components/motion/use-reveal";
import { cn, cssVars } from "@/lib/utils";

export type ImageRevealEdge = "bottom" | "top" | "left" | "right";

export interface ImageRevealProps {
  /** The picture: a next/image (with `fill` the wrapper needs a size or an aspect ratio). */
  children: ReactNode;
  /** The edge the picture is uncovered from. */
  from?: ImageRevealEdge;
  /** Milliseconds to wait once the picture is reached, to stagger a row of images. */
  delay?: number;
  className?: string;
}

/**
 * Clip-path reveal: a picture below the fold is uncovered from one edge while it settles from a
 * slight zoom, the first time it scrolls into view. Pictures on screen at load (the LCP image among
 * them), pages without JavaScript and reduced-motion visitors see the picture at once.
 */
export function ImageReveal({ children, from = "bottom", delay = 0, className }: ImageRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  useReveal(ref, { attribute: "data-image-reveal" });

  return (
    <div
      ref={ref}
      data-from={from}
      className={cn("relative overflow-hidden", className)}
      style={delay > 0 ? cssVars({ "--reveal-delay": `${delay}ms` }) : undefined}
    >
      <div data-image-reveal-inner="" className="relative size-full">
        {children}
      </div>
    </div>
  );
}
