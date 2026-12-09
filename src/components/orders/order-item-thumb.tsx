"use client";

import Image from "next/image";
import { useState } from "react";

export interface OrderItemThumbProps {
  /** Product cut-out URL (`OrderItemDTO.imageUrl`), or null when the line has no picture. */
  src: string | null;
  /** next/image `sizes` for the tile it fills. */
  sizes: string;
}

/**
 * The cut-out of an ordered product, filling its ground tile (the parent sets size, ground and
 * `position: relative`). Decorative: the product name beside it carries the meaning. A file that is
 * missing (pictures are rendered in a separate step) leaves the bare tile instead of a broken image.
 */
export function OrderItemThumb({ src, sizes }: OrderItemThumbProps) {
  const [hasFailed, setHasFailed] = useState(false);
  if (!src || hasFailed) return null;

  return (
    <Image
      src={src}
      alt=""
      fill
      sizes={sizes}
      className="object-contain p-[8%]"
      onError={() => setHasFailed(true)}
    />
  );
}
