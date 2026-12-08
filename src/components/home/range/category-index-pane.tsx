import Image from "next/image";

import { cn } from "@/lib/utils";

import { BROKEN_IMAGE_COVER } from "../home-images";
import type { CategoryIndexItem } from "./category-index-list";

export interface PaneState {
  /** Row whose picture is shown. */
  active: number;
  /** Row shown before it: it stays under the new picture while that one wipes up over it. */
  previous: number | null;
}

type PictureState = "active" | "previous" | "idle";

function pictureState(index: number, state: PaneState): PictureState {
  if (index === state.active) return "active";
  return index === state.previous ? "previous" : "idle";
}

/**
 * The picture pane of the category index. Every picture is mounted (so a hover never waits for a
 * download) and stacked; the active one is uncovered from the bottom edge while it settles from a
 * slight zoom, over the one it replaces. Decorative: the row link names the category.
 */
export function CategoryIndexPane({
  pictures,
  state,
  className,
}: {
  pictures: ReadonlyArray<CategoryIndexItem["picture"]>;
  state: PaneState;
  className?: string;
}) {
  return (
    <div aria-hidden="true" className={cn("relative aspect-4/5 bg-stone", className)}>
      {pictures.map((picture, index) =>
        picture ? (
          <div
            key={picture.src}
            data-state={pictureState(index, state)}
            data-cutout={picture.isCutout === true}
            className="group/picture absolute inset-0 overflow-hidden data-[cutout=true]:bg-surface [clip-path:inset(100%_0_0_0)] data-[state=active]:z-[2] data-[state=active]:[clip-path:inset(0)] data-[state=active]:transition-[clip-path] data-[state=active]:duration-reveal data-[state=active]:ease-in-out data-[state=previous]:z-[1] data-[state=previous]:[clip-path:inset(0)]"
          >
            <Image
              src={picture.src}
              alt=""
              fill
              sizes="(min-width: 1536px) 480px, 30vw"
              className={cn(
                BROKEN_IMAGE_COVER.stone,
                picture.isCutout ? "object-contain p-[12%]" : "object-cover",
                "scale-[1.08] group-data-[state=active]/picture:scale-100 group-data-[state=active]/picture:transition-transform group-data-[state=active]/picture:duration-draw group-data-[state=active]/picture:ease-out group-data-[state=previous]/picture:scale-100",
              )}
            />
          </div>
        ) : null,
      )}
    </div>
  );
}
