"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { brandHref } from "@/config/navigation";

import { PanelLabel, indexLabel } from "./menu-parts";
import type { NavBrand } from "./navigation-types";
import { CutoutTile } from "./shell-image";

const PREVIEW_SIZES = "(min-width: 1536px) 30rem, 32vw";

interface BrandsPanelProps {
  brands: NavBrand[];
  isDeferred: boolean;
}

/** Brands panel: the five makers as a list; the hovered one shows its best seller large. */
export function BrandsPanel({ brands, isDeferred }: BrandsPanelProps) {
  const [activeSlug, setActiveSlug] = useState(brands[0]?.slug ?? null);
  const active = brands.find((brand) => brand.slug === activeSlug) ?? brands[0];

  return (
    <div className="grid grid-cols-12 gap-x-gutter">
      <div className="col-span-5 flex flex-col gap-5">
        <PanelLabel>The makers</PanelLabel>
        <ul className="flex flex-col">
          {brands.map((brand, index) => (
            <li key={brand.slug}>
              <Link
                href={brandHref(brand.slug)}
                data-active={brand.slug === active?.slug}
                onPointerEnter={() => setActiveSlug(brand.slug)}
                onFocus={() => setActiveSlug(brand.slug)}
                className="group/brand grid min-h-14 grid-cols-[2rem_1fr_auto] items-center gap-4 border-b border-line text-fg-muted transition-colors duration-base data-[active=true]:text-fg"
              >
                <span className="type-label text-accent opacity-0 transition-opacity duration-base group-data-[active=true]/brand:opacity-100">
                  {indexLabel(index)}
                </span>
                <span className="text-title-sm">{brand.name}</span>
                <span className="type-label">{brand.origin ?? `${brand.productCount} products`}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      {active ? (
        <div key={active.slug} className="col-span-6 col-start-7 grid grid-cols-6 gap-x-gutter animate-fade">
          <CutoutTile
            image={active.flagship?.angleImage ?? null}
            sizes={PREVIEW_SIZES}
            ground="surface"
            isDeferred={isDeferred}
            className="col-span-4 aspect-[5/4]"
          />
          <div className="col-span-2 flex flex-col justify-between gap-6">
            <div className="flex flex-col gap-3">
              <p className="type-label text-fg-muted">
                <span className="type-figure">{active.productCount}</span> products
              </p>
              <p className="text-small text-fg-muted">{active.description}</p>
            </div>
            <div className="flex flex-col gap-2 border-t border-line pt-4">
              {active.flagship ? (
                <p className="text-caption text-fg-muted">
                  Pictured: <span className="text-fg">{active.flagship.name}</span>
                </p>
              ) : null}
              <Link
                href={brandHref(active.slug)}
                className="group/all inline-flex min-h-11 items-center gap-2 text-small font-medium text-accent"
              >
                Shop {active.name}
                <ArrowRight {...ICON_PROPS} className="size-4 transition-transform duration-base group-hover/all:translate-x-0.5" />
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
