"use client";

import Image, { type ImageProps } from "next/image";
import { useState, type SyntheticEvent } from "react";

import { groundClass } from "@/components/ui/layout";
import { cn } from "@/lib/utils";

import type { NavImage } from "./navigation-types";

type LoadState = "loading" | "loaded" | "failed";

/**
 * next/image for the shell's cut-outs and plates. Product and editorial pictures are rendered while
 * the store runs, so a file can be missing: a picture that fails stays out of sight and the ground of
 * its box shows instead of a broken-image icon. Pictures fade in once decoded. Only use it for pictures
 * that appear after an interaction (menus, overlays): before hydration they are transparent.
 */
export function ShellImage({ alt, className, onLoad, onError, ...props }: ImageProps) {
  const [state, setState] = useState<LoadState>("loading");

  const handleLoad = (event: SyntheticEvent<HTMLImageElement>) => {
    setState("loaded");
    onLoad?.(event);
  };

  const handleError = (event: SyntheticEvent<HTMLImageElement>) => {
    setState("failed");
    onError?.(event);
  };

  return (
    <Image
      {...props}
      // Named here, not only spread: the alt-text lint rule reads the element's own attributes.
      alt={alt}
      data-state={state}
      onLoad={handleLoad}
      onError={handleError}
      className={cn(
        "transition-opacity duration-slow ease-out",
        state === "loaded" ? "opacity-100" : "opacity-0",
        className,
      )}
    />
  );
}

export interface CutoutTileProps {
  image: NavImage | null;
  /** The `sizes` of the picture: the tile's rendered width. */
  sizes: string;
  /** Cut-outs are transparent; the tile gives them a ground of the system. */
  ground?: "surface" | "stone";
  /** Pictures inside menus wait for the first sign of intent. */
  isDeferred?: boolean;
  className?: string;
}

/** A square product cut-out on a ground tile: thumbnails in menus, the mobile sheet and search. */
export function CutoutTile({ image, sizes, ground = "surface", isDeferred = false, className }: CutoutTileProps) {
  return (
    <span aria-hidden="true" className={cn("relative block aspect-square overflow-hidden", groundClass(ground), className)}>
      {image && !isDeferred ? (
        <ShellImage src={image.src} alt="" fill sizes={sizes} className="object-contain p-[8%]" />
      ) : null}
    </span>
  );
}
