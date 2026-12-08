"use client";

import Image from "next/image";
import { useState } from "react";

import { cn } from "@/lib/utils";

export interface ProductImageProps {
  src: string;
  alt: string;
  /** Rendered width of the box at each breakpoint, as for next/image. */
  sizes: string;
  /** Only for the one LCP image of a page. */
  preload?: boolean;
  className?: string;
  onLoad?: () => void;
}

/**
 * A product cut-out filling its positioned, sized parent (give the parent an aspect ratio and a
 * ground). A missing file leaves the ground showing instead of a broken-image icon, so a layout
 * holds while pictures are still being rendered. Give it `key={src}` when the source can change.
 */
export function ProductImage({ src, alt, sizes, preload = false, className, onLoad }: ProductImageProps) {
  const [isBroken, setIsBroken] = useState(false);

  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      preload={preload}
      draggable={false}
      onLoad={onLoad}
      onError={() => setIsBroken(true)}
      className={cn("object-contain select-none", isBroken && "invisible", className)}
    />
  );
}
