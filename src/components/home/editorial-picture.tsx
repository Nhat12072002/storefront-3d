import Image from "next/image";

import { editorialImage, type EditorialImageId } from "@/config/editorial-images";
import { cn } from "@/lib/utils";

import { BROKEN_IMAGE_COVER, GROUND_BACKGROUND, aspectRatio } from "./home-images";

export interface EditorialPictureProps {
  id: EditorialImageId;
  /** `sizes` of the rendered box, so the browser picks the right file. */
  sizes: string;
  /** Only for the one LCP picture of the page. */
  preload?: boolean;
  /** Empty when a link or heading next to the picture already says what it shows. */
  alt?: string;
  /** Box classes: width, placement. The height follows the picture's aspect ratio. */
  className?: string;
  /** Classes of the <img> (hover zoom, object position). */
  imageClassName?: string;
}

/**
 * An editorial picture from the manifest, in a box of its own ground with the picture's aspect
 * ratio. The JPEG's border is that ground, so the box and the picture read as one surface.
 */
export function EditorialPicture({ id, sizes, preload = false, alt, className, imageClassName }: EditorialPictureProps) {
  const image = editorialImage(id);

  return (
    <div
      className={cn("relative overflow-hidden", GROUND_BACKGROUND[image.scene.ground], className)}
      style={{ aspectRatio: aspectRatio(image) }}
    >
      <Image
        src={image.src}
        alt={alt ?? image.alt}
        fill
        sizes={sizes}
        preload={preload}
        className={cn("object-cover", BROKEN_IMAGE_COVER[image.scene.ground], imageClassName)}
      />
    </div>
  );
}
