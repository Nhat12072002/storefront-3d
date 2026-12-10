"use client";

import Link from "next/link";

import { groundClass } from "@/components/ui/layout";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";

import { PanelLabel, indexLabel } from "./menu-parts";
import type { NavCollection } from "./navigation-types";
import { CutoutTile, ShellImage } from "./shell-image";

const MAX_COLLECTIONS = 4;
const PLATE_SIZES = "(min-width: 1536px) 22rem, 23vw";
const CUTOUT_SIZES = "(min-width: 1536px) 11rem, 11vw";

interface CollectionsPanelProps {
  collections: NavCollection[];
  isDeferred: boolean;
}

function CollectionCard({ collection, index, isDeferred }: { collection: NavCollection; index: number; isDeferred: boolean }) {
  // Without a picture the plate is surface: the products' cut-outs are drawn on it (never on ink).
  const ground = collection.picture?.ground ?? "surface";
  return (
    <Link href={routes.collection(collection.slug)} className="group/collection flex flex-col gap-4 rounded-xs">
      <span
        aria-hidden="true"
        className={cn("relative flex aspect-[4/3] flex-col justify-between overflow-hidden p-4", groundClass(ground))}
      >
        <span className="relative z-raised flex items-center justify-between type-label text-fg-muted">
          <span>{indexLabel(index)}</span>
          <span className="type-figure">{collection.productCount} products</span>
        </span>
        <span className="relative z-raised h-px w-full origin-left scale-x-[0.18] bg-accent-line transition-transform duration-slow ease-out group-hover/collection:scale-x-100" />
        {collection.picture && !isDeferred ? (
          <ShellImage
            src={collection.picture.src}
            alt=""
            fill
            sizes={PLATE_SIZES}
            className="object-cover transition-[scale,opacity] duration-slow ease-out group-hover/collection:scale-[1.03]"
          />
        ) : null}
        {!collection.picture ? (
          <span className="absolute inset-x-4 bottom-6 grid grid-cols-2 gap-2">
            {collection.products.map((product) => (
              <CutoutTile
                key={product.id}
                image={product.angleImage}
                sizes={CUTOUT_SIZES}
                ground="surface"
                isDeferred={isDeferred}
                className="bg-transparent transition-transform duration-slow ease-out group-hover/collection:-translate-y-1"
              />
            ))}
          </span>
        ) : null}
      </span>
      <span className="flex flex-col gap-1.5">
        <span className="flex items-center gap-2 text-title-sm">
          {collection.name}
          {collection.isFeatured ? <span className="type-label text-accent">Featured</span> : null}
        </span>
        <span className="line-clamp-2 text-small text-fg-muted">{collection.description}</span>
      </span>
    </Link>
  );
}

/** Collections panel: up to four collections as covers, each with its count and description. */
export function CollectionsPanel({ collections, isDeferred }: CollectionsPanelProps) {
  const shown = collections.slice(0, MAX_COLLECTIONS);
  return (
    <div className="flex flex-col gap-6">
      <PanelLabel>Collections, chosen in the listening room</PanelLabel>
      <ul className="grid grid-cols-4 gap-gutter">
        {shown.map((collection, index) => (
          <li key={collection.slug}>
            <CollectionCard collection={collection} index={index} isDeferred={isDeferred} />
          </li>
        ))}
      </ul>
    </div>
  );
}
