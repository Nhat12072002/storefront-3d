"use client";

import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { Grid } from "@/components/ui/layout";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";

import { indexNumber, productCountLabel } from "../home-format";
import { BROKEN_IMAGE_COVER } from "../home-images";
import { CategoryIndexPane, type PaneState } from "./category-index-pane";

export interface CategoryIndexItem {
  slug: string;
  name: string;
  productCount: number;
  /**
   * Portrait picture on the stone ground; null when there is none. `isCutout` marks the fallback
   * used while the editorial picture is not rendered: the best seller's cut-out on a surface plate.
   */
  picture: { src: string; width: number; height: number; isCutout?: boolean } | null;
}

interface IndexRowProps {
  item: CategoryIndexItem;
  position: number;
  isActive: boolean;
  isDimmed: boolean;
  onActivate: () => void;
}

/** Thumbnail for phones and tablets, where nothing can be hovered. */
function RowThumbnail({ picture }: { picture: CategoryIndexItem["picture"] }) {
  return (
    <span className="relative aspect-4/5 w-14 shrink-0 bg-stone md:w-20 lg:hidden">
      {picture ? <Image src={picture.src} alt="" fill sizes="80px" className={cn("object-cover", BROKEN_IMAGE_COVER.stone)} /> : null}
    </span>
  );
}

function IndexRow({ item, position, isActive, isDimmed, onActivate }: IndexRowProps) {
  return (
    <li className="border-t border-line last:border-b">
      <Link
        href={routes.category(item.slug)}
        onPointerEnter={onActivate}
        onFocus={onActivate}
        data-active={isActive ? "" : undefined}
        data-dimmed={isDimmed ? "" : undefined}
        className="group/row relative grid min-h-24 grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 py-3 transition-colors duration-slow ease-out data-dimmed:text-fg-muted md:min-h-32 md:grid-cols-[4.5rem_minmax(0,1fr)_auto] md:gap-x-6 lg:min-h-28 lg:grid-cols-[4rem_minmax(0,1fr)_auto]"
      >
        <span className="self-start pt-3 type-label type-figure text-fg-muted transition-colors duration-slow group-data-active/row:text-accent md:pt-5">
          {indexNumber(position)}
        </span>
        <span className="flex min-w-0 items-start gap-2 transition-transform duration-slow ease-out group-hover/row:translate-x-2 md:gap-3">
          <span className="text-title md:text-headline">{item.name}</span>
          <span className="mt-[0.35em] type-label type-figure text-fg-muted md:mt-[0.9em]">
            <span aria-hidden="true">{indexNumber(item.productCount)}</span>
            <span className="sr-only">, {productCountLabel(item.productCount)}</span>
          </span>
        </span>
        <RowThumbnail picture={item.picture} />
        <ArrowRight
          {...ICON_PROPS}
          className="hidden size-6 text-fg-muted transition-[translate,color] duration-base ease-out group-hover/row:translate-x-1 group-hover/row:text-accent lg:block"
        />
        {/* The leader of a callout: joins the active row to the picture across the empty eighth column. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-full hidden h-px w-[calc((100%-6*var(--spacing-gutter))/7+2*var(--spacing-gutter))] origin-left scale-x-0 bg-accent-line transition-transform duration-slow ease-draw group-data-active/row:scale-x-100 lg:block"
        >
          <span className="absolute top-1/2 right-0 size-1.25 -translate-y-1/2 rounded-full bg-accent-line" />
        </span>
      </Link>
    </li>
  );
}

/**
 * The category index. Hovering or focusing a row makes it the active one: its number takes the
 * blueprint, the other rows step back to muted, and on wide screens its picture wipes up in the
 * pane on the right. Touch screens get a thumbnail in every row instead.
 */
export function CategoryIndexList({ items, className }: { items: CategoryIndexItem[]; className?: string }) {
  const [pane, setPane] = useState<PaneState>({ active: 0, previous: null });
  const [isPointing, setIsPointing] = useState(false);

  const activate = (index: number) => {
    setPane((current) => (current.active === index ? current : { active: index, previous: current.active }));
  };

  return (
    <Grid className={cn("items-start", className)}>
      <ol
        aria-label="Categories"
        className="col-span-4 md:col-span-8 lg:col-span-7"
        onPointerEnter={() => setIsPointing(true)}
        onPointerLeave={() => setIsPointing(false)}
      >
        {items.map((item, index) => (
          <IndexRow
            key={item.slug}
            item={item}
            position={index + 1}
            isActive={index === pane.active}
            isDimmed={isPointing && index !== pane.active}
            onActivate={() => activate(index)}
          />
        ))}
      </ol>
      <CategoryIndexPane
        pictures={items.map((item) => item.picture)}
        state={pane}
        className="hidden lg:col-span-4 lg:col-start-9 lg:block"
      />
    </Grid>
  );
}
