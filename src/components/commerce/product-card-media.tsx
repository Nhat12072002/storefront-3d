"use client";

import { useState, type ReactNode } from "react";

import { groundClass } from "@/components/ui/layout";
import { cn } from "@/lib/utils";
import type { ProductCardDTO } from "@/types/catalog";

import { ProductImage } from "./product-image";

/**
 * Every layer follows the card's `--card-on` (0 at rest, 1 while hovered or keyboard-focused, set
 * by ProductCard): the product grows a little and the hero view cross-fades into the angle view.
 */
const LAYER_CLASSES =
  "transition-[opacity,scale] duration-slow ease-out [scale:calc(1_+_var(--card-on)_*_0.035)]";

export interface ProductCardMediaProps {
  product: ProductCardDTO;
  sizes: string;
  preload: boolean;
  ground: "stone" | "surface";
  /** The pointer or keyboard reached the card: start loading the other views. */
  hasIntent: boolean;
  /** Colour whose hero view replaces the picture while its swatch is hovered. */
  previewColorKey: string | null;
  /** Controls drawn over the picture (index, badges, wishlist, quick add). */
  children?: ReactNode;
}

function usePreviewLayers(previewColorKey: string | null) {
  const [visitedKeys, setVisitedKeys] = useState<readonly string[]>([]);
  const [loadedKeys, setLoadedKeys] = useState<readonly string[]>([]);
  // Keep every colour that was previewed mounted, so going back to it is instant.
  if (previewColorKey !== null && !visitedKeys.includes(previewColorKey)) {
    setVisitedKeys([...visitedKeys, previewColorKey]);
  }
  const markLoaded = (colorKey: string) => setLoadedKeys((keys) => (keys.includes(colorKey) ? keys : [...keys, colorKey]));
  const isPreviewing = previewColorKey !== null && loadedKeys.includes(previewColorKey);
  return { visitedKeys, loadedKeys, markLoaded, isPreviewing };
}

/**
 * The picture of a ProductCard: a square on a design-system ground with the cut-out large in it.
 * The angle view and colour previews are only fetched once the card is reached. A blueprint
 * hairline draws along the foot of the frame while the card is active.
 */
export function ProductCardMedia({
  product,
  sizes,
  preload,
  ground,
  hasIntent,
  previewColorKey,
  children,
}: ProductCardMediaProps) {
  const [isAltReady, setIsAltReady] = useState(false);
  const { visitedKeys, loadedKeys, markLoaded, isPreviewing } = usePreviewLayers(previewColorKey);
  const isSoldOut = product.stockStatus === "out_of_stock";
  const { image, hoverImage } = product;

  const heroOpacity = isPreviewing ? "opacity-0" : isAltReady ? "opacity-[calc(1_-_var(--card-on))]" : "opacity-100";
  const altOpacity = isPreviewing || !isAltReady ? "opacity-0" : "opacity-(--card-on)";

  return (
    <div className={cn("relative aspect-square overflow-hidden rounded-xs", groundClass(ground))}>
      <div className={cn("absolute inset-[5%]", isSoldOut && "opacity-55 grayscale")}>
        {image ? (
          <ProductImage key={image.url} src={image.url} alt={image.alt} sizes={sizes} preload={preload} className={cn(LAYER_CLASSES, heroOpacity)} />
        ) : null}
        {hasIntent && hoverImage ? (
          <ProductImage
            key={hoverImage.url}
            src={hoverImage.url}
            alt=""
            sizes={sizes}
            onLoad={() => setIsAltReady(true)}
            className={cn(LAYER_CLASSES, altOpacity)}
          />
        ) : null}
        {visitedKeys.map((colorKey) => {
          const src = product.colors.find((color) => color.colorKey === colorKey)?.imageUrl;
          if (!src) return null;
          const isShown = colorKey === previewColorKey && loadedKeys.includes(colorKey);
          return (
            <ProductImage
              key={src}
              src={src}
              alt=""
              sizes={sizes}
              onLoad={() => markLoaded(colorKey)}
              className={cn(LAYER_CLASSES, isShown ? "opacity-100" : "opacity-0")}
            />
          );
        })}
      </div>
      {children}
      <span
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-px origin-left bg-accent-line transition-[scale] duration-slow ease-draw [scale:var(--card-on)_1]"
      />
    </div>
  );
}
