"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { hasHardwareWebGL } from "@/components/three/canvas/capabilities";
import { LiveView } from "@/components/three/viewer/live-view";
import { hasLiveView, liveBaseView, type LiveBaseView, type LiveViewFailure } from "@/components/three/viewer/viewer-support";
import { DimensionLine } from "@/components/ui/dimension-line";
import { ICON_PROPS } from "@/components/ui/icon";
import { toast } from "@/components/ui/toast-store";
import type { ProductImageView } from "@/lib/product-images";
import { cn } from "@/lib/utils";
import type { ProductDetailDTO, VariantDTO } from "@/types/catalog";

import { CropMarks } from "./crop-marks";
import { CutoutImage } from "./cutout-image";
import { FigureLabel } from "./figure-label";
import { LiveThumb, StillThumb } from "./gallery-thumbs";
import { gallerySlides, indexOfView } from "./lib/gallery";

const STAGE_SIZES = "(min-width: 1536px) 860px, (min-width: 1024px) 56vw, 100vw";

const STEP_CLASSES =
  "absolute top-1/2 z-raised inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-stone/80 text-fg backdrop-blur-sm transition-[opacity,background-color] duration-fast hover:bg-stone focus-visible:opacity-100 md:opacity-0 md:group-hover/stage:opacity-100";

/** How long the canvas takes to fade out when the stage goes back to a still (duration-slow). */
const LIVE_EXIT_MS = 450;

const LIVE_FAILURE_NOTES: Record<LiveViewFailure, string> = {
  "no-webgl": "This browser has no hardware 3D, so the stage keeps the rendered views.",
  "context-lost": "The 3D view stopped on this device, so the stage keeps the rendered views.",
  "load-error": "The 3D view could not load, so the stage keeps the rendered views.",
  placeholder: "This product has no 3D model yet, so the stage keeps the rendered views.",
};

interface ProductGalleryProps {
  product: ProductDetailDTO;
  variant: VariantDTO;
}

/** Which picture is on the stage: by view, so changing colour keeps the same angle. */
interface Selection {
  view: ProductImageView | null;
  index: number;
}

/** The live view: off, on, or fading out while a still takes the stage back. */
type LiveMode = "off" | "on" | "leaving";

/**
 * The product on its stage: the chosen colour's renders on a surface plate inside crop marks, one
 * at a time with a cross-fade, the view named in the figure label above and the overall size
 * drawn as a dimension line below. Thumbnails and the arrows step through the views.
 *
 * Products with a modelled 3D family also get a 3D thumbnail. It lays the live view over the same
 * plate: the still on the stage stays as its poster until the first frame, which lands on the same
 * framing, so the picture comes alive in place. Without hardware WebGL, or when the viewer fails,
 * the stage keeps the stills and says why.
 */
export function ProductGallery({ product, variant }: ProductGalleryProps) {
  const slides = gallerySlides(product, variant.colorKey);
  const figureRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const thumbsRef = useRef<HTMLUListElement>(null);
  const hasWarned = useRef(false);
  const shouldRefocus = useRef(false);
  const [selection, setSelection] = useState<Selection>({ view: slides[0]?.view ?? null, index: 0 });
  const [live, setLive] = useState<LiveMode>("off");
  const [liveView, setLiveView] = useState<LiveBaseView>("hero");
  const [liveSession, setLiveSession] = useState(0);
  const [readySession, setReadySession] = useState<number | null>(null);
  const [liveFailure, setLiveFailure] = useState<LiveViewFailure | null>(null);
  const activeIndex = selection.view ? indexOfView(slides, selection.view) : Math.min(selection.index, slides.length - 1);
  const active = slides[activeIndex];
  const model = product.model3d;
  // Decided from the catalogue alone, so the server renders the same thumbnail row the shopper sees.
  const offersLive = hasLiveView(model);
  const isLiveOn = live === "on";
  const isPosterHidden = isLiveOn && readySession === liveSession;

  useEffect(() => {
    if (live !== "leaving") return;
    const timer = window.setTimeout(() => setLive("off"), LIVE_EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [live]);

  const handleLiveFailure = useCallback((failure: LiveViewFailure) => {
    // The 3D thumbnail and the live view's controls go away: focus on them moves to the stills.
    const focused = document.activeElement;
    shouldRefocus.current = focused !== null && (figureRef.current?.contains(focused) ?? false);
    setLiveFailure(failure);
    setLive("off");
    if (hasWarned.current) return;
    hasWarned.current = true;
    toast({ title: "3D view unavailable", description: LIVE_FAILURE_NOTES[failure] });
  }, []);

  useEffect(() => {
    if (liveFailure === null || !shouldRefocus.current) return;
    shouldRefocus.current = false;
    thumbsRef.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus();
  }, [liveFailure]);

  const handleReadyChange = useCallback((session: number, isReady: boolean) => {
    setReadySession((current) => (isReady ? session : current === session ? null : current));
  }, []);

  const show = (index: number) => {
    const wrapped = (index + slides.length) % slides.length;
    setSelection({ view: slides[wrapped]?.view ?? null, index: wrapped });
    if (live === "on") setLive("leaving");
  };

  const openLive = () => {
    if (live === "on") return;
    if (!hasHardwareWebGL()) {
      handleLiveFailure("no-webgl");
      return;
    }
    if (live === "off") {
      // The camera starts on the still the shopper is looking at; a detail crop hands over to the front view.
      const baseView = liveBaseView(active?.view ?? null);
      if (active?.view !== baseView) {
        const index = indexOfView(slides, baseView);
        setSelection({ view: slides[index]?.view ?? null, index });
      }
      setLiveView(baseView);
      setLiveSession((session) => session + 1);
    }
    setLive("on");
  };

  if (!active) return null;

  const posterUrl = slides.find((slide) => slide.view === "hero")?.url ?? active.url;
  const session = liveSession;

  return (
    <figure ref={figureRef} className="flex flex-col" aria-roledescription="gallery" aria-label={`${product.name} pictures`}>
      <FigureLabel index={1} title={isLiveOn ? "Live view" : `${active.label} view`} aside={variant.colorName} className="mb-7 md:mb-8" />
      <div className="group/stage relative">
        <div ref={stageRef} className="relative aspect-square overflow-hidden rounded-xs ground-surface">
          {slides.map((slide, index) => {
            const isShown = index === activeIndex && !isPosterHidden;
            return (
              <div
                key={slide.id}
                aria-hidden={!isShown}
                className={cn("absolute inset-0 transition-opacity duration-slow ease-out", isShown ? "opacity-100" : "opacity-0")}
              >
                <CutoutImage
                  src={slide.url}
                  alt={index === activeIndex ? slide.alt : ""}
                  sizes={STAGE_SIZES}
                  preload={index === 0}
                  className="p-[5%]"
                />
              </div>
            );
          })}
          {live !== "off" && model ? (
            <LiveView
              key={session}
              stage={stageRef}
              isShown={isLiveOn}
              descriptor={model}
              colorKey={variant.colorKey}
              dimensions={product.dimensions}
              baseView={liveView}
              label={`${product.name} in ${variant.colorName}`}
              onReadyChange={(isReady) => handleReadyChange(session, isReady)}
              onFailure={handleLiveFailure}
            />
          ) : null}
        </div>
        {slides.length > 1 && !isLiveOn ? (
          <>
            <button type="button" onClick={() => show(activeIndex - 1)} aria-label="Previous view" className={cn(STEP_CLASSES, "left-3")}>
              <ArrowLeft {...ICON_PROPS} className="size-4" />
            </button>
            <button type="button" onClick={() => show(activeIndex + 1)} aria-label="Next view" className={cn(STEP_CLASSES, "right-3")}>
              <ArrowRight {...ICON_PROPS} className="size-4" />
            </button>
          </>
        ) : null}
        <CropMarks className="-inset-3 md:-inset-4" />
      </div>
      <DimensionLine label={product.dimensions} description="Height, width and depth" reveal="load" delay={500} className="mt-8 w-full md:mt-10" />
      {slides.length > 1 || offersLive ? (
        <ul ref={thumbsRef} className={cn("mt-6 grid gap-3", offersLive ? "grid-cols-5" : "grid-cols-4")} aria-label="Views">
          {slides.map((slide, index) => (
            <li key={slide.id}>
              <StillThumb url={slide.url} label={slide.label} index={index} isSelected={!isLiveOn && index === activeIndex} onSelect={() => show(index)} />
            </li>
          ))}
          {offersLive && liveFailure === null ? (
            <li>
              <LiveThumb posterUrl={posterUrl} isSelected={isLiveOn} onSelect={openLive} />
            </li>
          ) : null}
        </ul>
      ) : null}
    </figure>
  );
}
