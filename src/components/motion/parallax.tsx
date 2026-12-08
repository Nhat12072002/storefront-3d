"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { useStaticMotion } from "@/components/motion/use-static-motion";
import { useScrollProgress } from "@/hooks/use-scroll-progress";
import { cn } from "@/lib/utils";

/** Default travel in pixels to each side of the resting position. */
export const PARALLAX_DISTANCE_PX = 48;

export interface ParallaxProps {
  children: ReactNode;
  /**
   * Pixels the layer travels to each side of its resting place over one pass through the viewport.
   * Positive values make it lag behind the scroll (it reads as further away); negative ones make it lead.
   */
  distance?: number;
  /** Classes of the measured outer box (size, position, overflow). */
  className?: string;
  /** Classes of the moving inner layer. */
  layerClassName?: string;
}

/**
 * Scroll parallax for one layer. The outer box stays in the layout and is measured; the inner layer
 * moves. It rests in place under reduced motion and in automated browsers. Keep distances small:
 * this is depth, not a ride.
 */
export function Parallax({ children, distance = PARALLAX_DISTANCE_PX, className, layerClassName }: ParallaxProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const isStatic = useStaticMotion();

  useScrollProgress(
    boxRef,
    ({ progress }) => {
      const offset = (progress - 0.5) * 2 * distance;
      layerRef.current?.style.setProperty("--parallax-y", `${offset.toFixed(2)}px`);
    },
    { isEnabled: !isStatic },
  );

  useEffect(() => {
    if (isStatic) layerRef.current?.style.removeProperty("--parallax-y");
  }, [isStatic]);

  return (
    <div ref={boxRef} className={cn("relative", className)}>
      <div ref={layerRef} className={cn("[translate:0_var(--parallax-y,0px)] [will-change:translate]", layerClassName)}>
        {children}
      </div>
    </div>
  );
}
