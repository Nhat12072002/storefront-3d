"use client";

import Image from "next/image";
import { useState } from "react";

import { cn } from "@/lib/utils";

export interface PictureSource {
  src: string;
  alt: string;
}

export interface FallbackSource extends PictureSource {
  /** cover for opaque editorial pictures (the box has their aspect ratio), contain for cut-outs. */
  fit: "cover" | "contain";
  /** Extra classes for this source only (padding around a cut-out). */
  className?: string;
}

export interface FallbackImageProps {
  /** Tried in order: the first file that loads is shown. */
  sources: readonly FallbackSource[];
  /** next/image `sizes` of the box. */
  sizes: string;
  /** Only for the page's LCP picture; applies to the first source. */
  preload?: boolean;
  className?: string;
}

/**
 * A picture filling its positioned parent, which sets the aspect ratio and the ground. Pictures are
 * rendered in batches, so a file may not exist yet: instead of a broken-image icon the next source
 * takes its place, and when none loads the ground simply shows and the composition holds.
 */
export function FallbackImage({ sources, sizes, preload = false, className }: FallbackImageProps) {
  const [brokenSources, setBrokenSources] = useState<readonly string[]>([]);
  const markBroken = (src: string) => setBrokenSources((broken) => (broken.includes(src) ? broken : [...broken, src]));
  const source = sources.find((candidate) => !brokenSources.includes(candidate.src));
  if (!source) return null;

  return (
    <Image
      key={source.src}
      src={source.src}
      alt={source.alt}
      fill
      sizes={sizes}
      preload={preload && source === sources[0]}
      draggable={false}
      onError={() => markBroken(source.src)}
      className={cn(source.fit === "cover" ? "object-cover" : "object-contain", "select-none", source.className, className)}
    />
  );
}

export interface EditorialPictureProps {
  /** An entry of EDITORIAL_IMAGES: opaque, with the ground of the box it sits in. */
  picture: PictureSource;
  sizes: string;
  preload?: boolean;
  /**
   * A product cut-out shown while the editorial picture is not there. Cut-outs are transparent, so
   * pass one only for a stone, surface or blueprint box, never for ink.
   */
  fallback?: PictureSource | null;
  className?: string;
}

/** An editorial picture with a product cut-out standing in while the picture is being rendered. */
export function EditorialPicture({ picture, sizes, preload = false, fallback, className }: EditorialPictureProps) {
  const sources: FallbackSource[] = [
    { ...picture, fit: "cover" },
    ...(fallback ? [{ ...fallback, fit: "contain" as const, className: "p-[9%]" }] : []),
  ];
  return <FallbackImage sources={sources} sizes={sizes} preload={preload} className={className} />;
}
