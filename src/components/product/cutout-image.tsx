import Image from "next/image";

import { cn } from "@/lib/utils";

/**
 * A browser paints ::before only on an image that failed to load (a loaded image is replaced
 * content). The pseudo-element covers the broken-image icon and the alt text with the ground, so a
 * picture that is still being rendered leaves the composition intact. Pure CSS: it works before
 * hydration and without JavaScript.
 */
const MISSING_IMAGE_GUARD = "text-transparent before:absolute before:inset-0 before:bg-ground";

export interface CutoutImageProps {
  src: string;
  alt: string;
  /** Rendered width at each breakpoint, as for next/image. */
  sizes: string;
  /** Only for the one picture that is the page's largest paint. */
  preload?: boolean;
  className?: string;
}

/**
 * A transparent product cut-out filling its positioned, sized parent. The parent supplies the ground
 * (stone, surface or blueprint) so the picture sits on the page without a box.
 */
export function CutoutImage({ src, alt, sizes, preload = false, className }: CutoutImageProps) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      preload={preload}
      draggable={false}
      className={cn("object-contain select-none", MISSING_IMAGE_GUARD, className)}
    />
  );
}
