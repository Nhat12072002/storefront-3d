"use client";

import { AlertCircle } from "lucide-react";
import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";

import { savePicturesAction } from "@/actions/admin/catalog";
import { AdminFormSection, StatusBadge } from "@/components/admin/kit";
import { CropMarks } from "@/components/product/crop-marks";
import { canRenderStills, StillRenderer } from "@/components/three/render/still-renderer";
import { Button } from "@/components/ui/button";
import { ICON_PROPS } from "@/components/ui/icon";
import { Swatch } from "@/components/ui/swatch";
import { toast } from "@/components/ui/toast-store";
import { cn, padFigure } from "@/lib/utils";
import type { AdminPictures, AdminPictureSlot, AdminProductSheet } from "@/server/admin";

import { PICTURE_VIEW_LABELS, PICTURES_STATE_LABELS, PICTURES_STATE_TONES } from "./labels";
import { LockedNote } from "./locked-note";
import { uploadPicture } from "./picture-upload";

/** A cut-out tile is a quarter of the fields' column from sm, half of it on a phone. */
const CUTOUT_SIZES = "(min-width: 640px) 200px, 45vw";
const SOCIAL_SIZES = "(min-width: 640px) 400px, 90vw";
const SAVED_FALLBACK_MESSAGE = "The pictures are saved.";
const NO_WEBGL_MESSAGE =
  "This browser cannot draw the 3D model (WebGL 2 is off or missing), so it cannot render pictures. Try a current Chrome, Edge or Firefox.";
const CHANGED_MESSAGE = "The product changed while its pictures were rendering. Render them again.";

type Phase = "idle" | "rendering" | "review" | "saving";

interface RenderedPicture {
  slotId: string;
  /** An object URL of the file, for the contact sheet; revoked when the run ends. */
  url: string;
  file: Blob;
}

interface RenderRun {
  phase: Phase;
  /** Counts runs: part of the renderer's key, so a new run never reuses a settled scene. */
  number: number;
  /** The plan the run draws: a sheet saved with another model, size or colours ends it. */
  fingerprint: string | null;
  pictures: RenderedPicture[];
  /** Pictures sent while saving. */
  sentCount: number;
  /** What went wrong, shown under the progress and announced. */
  problem: string | null;
  /** How the last run ended, for the live region: "Stopped. …". */
  note: string;
}

const IDLE_RUN: RenderRun = {
  phase: "idle",
  number: 0,
  fingerprint: null,
  pictures: [],
  sentCount: 0,
  problem: null,
  note: "",
};

interface ColourGroup {
  colorKey: string;
  colorName: string;
  hex: string | null;
  isDefault: boolean;
  slots: AdminPictureSlot[];
}

/** The cut-outs by colour, in the plan's order (the default colour first). */
function colourGroups(slots: readonly AdminPictureSlot[], variants: AdminProductSheet["variants"]): ColourGroup[] {
  const groups = new Map<string, ColourGroup>();
  for (const slot of slots) {
    if (slot.kind !== "cutout") continue;
    const group = groups.get(slot.colorKey);
    if (group) {
      group.slots.push(slot);
      continue;
    }
    const variant = variants.find((candidate) => candidate.colorKey === slot.colorKey);
    groups.set(slot.colorKey, {
      colorKey: slot.colorKey,
      colorName: slot.colorName,
      hex: variant?.colorHex ?? null,
      isDefault: variants.some((candidate) => candidate.colorKey === slot.colorKey && candidate.isDefault),
      slots: [slot],
    });
  }
  return [...groups.values()];
}

/** "Graphite, side view", "the social card": a still in a sentence. */
function describeSlot(slot: AdminPictureSlot): string {
  return slot.kind === "social"
    ? "the social card"
    : `${slot.colorName}, ${PICTURE_VIEW_LABELS[slot.view].toLowerCase()} view`;
}

function stateSentence(pictures: AdminPictures, hasModel: boolean): string {
  switch (pictures.state) {
    case "current":
      return "The store shows these pictures. Render them again after changing the 3D model, the size or the colours.";
    case "stale":
      return "Drawn from an earlier 3D model, size or set of colours. Render them again so the store shows the product as it is.";
    case "incomplete":
      return pictures.missingColorNames.length > 0
        ? `No pictures yet in ${pictures.missingColorNames.join(", ")}. Render the set to draw them.`
        : "The social card is missing. Render the set to draw it.";
    case "none":
      return "The store shows no picture of it yet: its cards, its gallery and its shared links wait for them.";
    case "unavailable":
      return hasModel
        ? "Add a variant first: the pictures are drawn in the colours it is sold in."
        : "Choose a 3D model family above and save the sheet: the pictures are drawn from it.";
  }
}

function releaseUrls(pictures: readonly RenderedPicture[]): void {
  for (const picture of pictures) URL.revokeObjectURL(picture.url);
}

interface PictureTileProps {
  slot: AdminPictureSlot;
  /** Its number on the contact sheet, from 1. */
  index: number;
  rendered: RenderedPicture | undefined;
  isDrawing: boolean;
  /** A run is on: pictures not drawn yet are dimmed. */
  isRunning: boolean;
}

function PictureTile({ slot, index, rendered, isDrawing, isRunning }: PictureTileProps) {
  const url = rendered?.url ?? slot.currentUrl;
  const isSocial = slot.kind === "social";
  const mark = isDrawing ? "Drawing" : rendered ? "New" : null;
  return (
    <li className={cn(isSocial && "col-span-2")}>
      <figure className="flex flex-col gap-2">
        <div
          className={cn(
            "relative overflow-hidden bg-surface transition-[box-shadow] duration-base",
            isSocial ? "aspect-[40/21]" : "aspect-square",
            isDrawing && "shadow-[inset_0_0_0_1px_var(--color-accent-line)]",
          )}
        >
          {url ? (
            <Image
              key={url}
              src={url}
              alt=""
              fill
              sizes={isSocial ? SOCIAL_SIZES : CUTOUT_SIZES}
              draggable={false}
              className={cn(
                "select-none",
                isSocial ? "object-cover" : "object-contain p-[6%]",
                rendered && "motion-safe:animate-fade",
                isRunning && !rendered && "opacity-35",
              )}
            />
          ) : (
            <span className="absolute inset-0 grid place-items-center type-label text-fg-muted">
              {isDrawing ? "" : "Not rendered"}
            </span>
          )}
          <CropMarks sizeClassName="size-2.5" className="m-2" />
          {mark ? (
            <span
              className={cn(
                "absolute top-2 left-2 flex items-center gap-1.5 bg-ground px-1.5 py-0.5 type-label",
                isDrawing ? "text-accent" : "text-fg",
              )}
            >
              <span aria-hidden="true" className="size-1.5 rounded-full bg-accent-line" />
              {mark}
            </span>
          ) : null}
        </div>
        <figcaption className="flex flex-col gap-0.5">
          <span className="type-label text-fg-muted">
            <span className="type-figure text-fg">{padFigure(index)}</span>{" "}
            {isSocial ? "Social card" : PICTURE_VIEW_LABELS[slot.view]}
          </span>
          <span className="text-caption text-fg-muted">{slot.alt}</span>
        </figcaption>
      </figure>
    </li>
  );
}

interface ProgressRulerProps {
  total: number;
  done: number;
  /** The still being drawn, if any: its tick is drawn in blueprint. */
  activeIndex: number | null;
  label: string;
}

/** A tick per still along a rule, like the scale of a drawing: inked once drawn (or sent). */
function ProgressRuler({ total, done, activeIndex, label }: ProgressRulerProps) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-valuetext={`${done} of ${total}`}
      className="flex flex-col gap-2"
    >
      <div aria-hidden="true" className="flex h-3 items-stretch gap-px border-b border-line-strong">
        {Array.from({ length: total }, (_, index) => (
          <span
            key={index}
            className={cn(
              "flex-1 transition-colors duration-base",
              index < done ? "bg-fg" : index === activeIndex ? "bg-accent-fill" : "bg-line",
            )}
          />
        ))}
      </div>
      <div aria-hidden="true" className="flex justify-between gap-4 type-label text-fg-muted">
        <span className="type-figure text-fg">
          {padFigure(done)} / {padFigure(total)}
        </span>
        <span>{label}</span>
      </div>
    </div>
  );
}

export interface PicturesSectionProps {
  index: number;
  sheet: AdminProductSheet;
  /** The sheet has unsaved changes: the pictures are drawn from the saved product, so rendering waits. */
  isSheetDirty: boolean;
}

/**
 * The product's pictures, drawn here from its 3D model with the store's own picture pipeline (the
 * plan of src/lib/product-pictures.ts: four views of the default colour, two of each other, the
 * social card). The contact sheet shows what the store shows now; Render draws each still in turn
 * in this browser, the new ones replacing the old on the sheet as they arrive, then Save sends them
 * one by one and swaps the set in one go. Nothing changes in the store before that, and Stop or
 * Discard leaves it as it was. Progress is a ruler for the eye and a live line for screen readers.
 * A role without products.pictures sees the contact sheet and a LockedNote in place of the buttons.
 */
export function PicturesSection({ index, sheet, isSheetDirty }: PicturesSectionProps) {
  const { pictures } = sheet;
  const { slots } = pictures;
  const [run, setRun] = useState<RenderRun>(IDLE_RUN);
  const urlsRef = useRef<RenderedPicture[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const renderButtonRef = useRef<HTMLButtonElement>(null);
  const stopButtonRef = useRef<HTMLButtonElement>(null);
  const saveButtonRef = useRef<HTMLButtonElement>(null);
  const hintId = useId();
  const lockId = useId();
  const { picturesLock } = sheet.access;

  const total = slots.length;
  const drawingIndex = run.phase === "rendering" ? run.pictures.length : null;
  const drawingSlot = drawingIndex === null ? null : (slots[drawingIndex] ?? null);
  const renderedBySlot = new Map(run.pictures.map((picture) => [picture.slotId, picture]));
  const isRunning = run.phase !== "idle";

  const endRun = (next: Pick<RenderRun, "problem" | "note">) => {
    setRun((current) => ({ ...IDLE_RUN, number: current.number, ...next }));
  };

  // A save of the sheet (here or in another tab) that changes the plan ends a run drawn from the old
  // one: adjusted during render, as React recommends for state that follows props.
  if (run.phase !== "idle" && run.fingerprint !== pictures.fingerprint) {
    setRun({ ...IDLE_RUN, number: run.number, problem: CHANGED_MESSAGE });
  }

  // Once a run ends, however it ends, its uploads stop and its files are freed.
  useEffect(() => {
    if (run.phase !== "idle") return;
    abortRef.current?.abort();
    abortRef.current = null;
    releaseUrls(urlsRef.current);
    urlsRef.current = [];
  }, [run.phase]);

  // The same when the page goes.
  useEffect(
    () => () => {
      abortRef.current?.abort();
      releaseUrls(urlsRef.current);
    },
    [],
  );

  // Leaving the page loses the drawn pictures: the browser asks first while a run is on.
  useEffect(() => {
    if (!isRunning) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isRunning]);

  // The button pressed goes away with the phase: focus moves to the one that takes its place. Only on
  // a change of phase, never when the page opens.
  const shownPhaseRef = useRef(run.phase);
  useEffect(() => {
    if (shownPhaseRef.current === run.phase) return;
    shownPhaseRef.current = run.phase;
    const active = document.activeElement;
    const wasInToolbar = active === document.body || active === null || toolbarRef.current?.contains(active);
    if (!wasInToolbar) return;
    const next =
      run.phase === "rendering" ? stopButtonRef : run.phase === "idle" ? renderButtonRef : saveButtonRef;
    next.current?.focus();
  }, [run.phase]);

  const start = () => {
    if (!canRenderStills()) {
      endRun({ problem: NO_WEBGL_MESSAGE, note: "" });
      return;
    }
    setRun((current) => ({
      ...IDLE_RUN,
      phase: "rendering",
      number: current.number + 1,
      fingerprint: pictures.fingerprint,
    }));
  };

  const handleRendered = (file: Blob) => {
    if (run.phase !== "rendering" || !drawingSlot) return;
    const picture: RenderedPicture = { slotId: drawingSlot.id, url: URL.createObjectURL(file), file };
    urlsRef.current = [...urlsRef.current, picture];
    const rendered = [...run.pictures, picture];
    setRun({ ...run, pictures: rendered, phase: rendered.length === total ? "review" : "rendering" });
  };

  const handleFailed = (error: Error) => {
    if (run.phase !== "rendering") return;
    const what = drawingSlot ? describeSlot(drawingSlot) : "a picture";
    endRun({ problem: `Could not draw ${what}: ${error.message} Nothing changed in the store.`, note: "" });
  };

  const save = async () => {
    if (run.phase !== "review" || !run.fingerprint) return;
    const controller = new AbortController();
    abortRef.current = controller;
    const { fingerprint, pictures: rendered } = run;
    setRun({ ...run, phase: "saving", sentCount: 0, problem: null });
    try {
      const sent: Array<{ slot: string; sha256: string }> = [];
      for (const picture of rendered) {
        const sha256 = await uploadPicture(sheet.id, picture.file, controller.signal);
        sent.push({ slot: picture.slotId, sha256 });
        setRun((current) => (current.phase === "saving" ? { ...current, sentCount: sent.length } : current));
      }
      const result = await savePicturesAction(sheet.id, { fingerprint, pictures: sent });
      if (controller.signal.aborted) return;
      if (!result.ok) {
        abortRef.current = null;
        setRun((current) => ({ ...current, phase: "review", sentCount: 0, problem: result.error.message }));
        return;
      }
      toast({ tone: "success", title: result.message ?? SAVED_FALLBACK_MESSAGE });
      endRun({ problem: null, note: "" });
    } catch (error) {
      if (controller.signal.aborted) return;
      abortRef.current = null;
      const message = error instanceof Error ? error.message : String(error);
      setRun((current) => ({ ...current, phase: "review", sentCount: 0, problem: message }));
    }
  };

  const liveText =
    run.phase === "rendering" && drawingSlot
      ? `Drawing ${run.pictures.length + 1} of ${total}: ${describeSlot(drawingSlot)}.`
      : run.phase === "review"
        ? `${total} pictures drawn. Look them over, then save them: the store changes only then.`
        : run.phase === "saving"
          ? run.sentCount < total
            ? `Saving ${run.sentCount + 1} of ${total}.`
            : "Saving the set."
          : run.note;

  const isUnavailable = pictures.state === "unavailable";
  const hint = isUnavailable
    ? null
    : isSheetDirty && run.phase === "idle"
      ? "Save the sheet first: the pictures are drawn from the saved product."
      : `Draws ${total} pictures in this browser, one after another: keep this tab in front meanwhile. The store keeps its pictures until you save the new ones.`;

  const colourGroupsList = colourGroups(slots, sheet.variants);
  const socialSlot = slots.find((slot) => slot.kind === "social");
  const tileProps = (slot: AdminPictureSlot) => ({
    slot,
    index: slots.indexOf(slot) + 1,
    rendered: renderedBySlot.get(slot.id),
    isDrawing: drawingSlot?.id === slot.id,
    isRunning,
  });

  return (
    <AdminFormSection
      index={index}
      id="product-sheet-pictures"
      title="Pictures"
      description="Rendered from the 3D model in your browser, as the store's own pictures are: every view of the default colour, two of each other colour and the card shown when the page is shared."
    >
      <div className="flex flex-col gap-2 border-y border-line py-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <StatusBadge tone={PICTURES_STATE_TONES[pictures.state]}>{PICTURES_STATE_LABELS[pictures.state]}</StatusBadge>
          {total > 0 ? (
            <span className="type-label text-fg-muted">
              <span className="type-figure">{total}</span> pictures ·{" "}
              <span className="type-figure">{colourGroupsList.length}</span>{" "}
              {colourGroupsList.length === 1 ? "colour" : "colours"}
            </span>
          ) : null}
        </div>
        <p className="max-w-[60ch] text-small text-fg-muted">{stateSentence(pictures, sheet.model !== null)}</p>
      </div>

      {colourGroupsList.map((group) => (
        <div key={group.colorKey} role="group" aria-labelledby={`pictures-${group.colorKey}`} className="flex flex-col gap-3">
          <h3
            id={`pictures-${group.colorKey}`}
            className="flex items-center justify-between gap-4 border-b border-line pb-2 type-label text-fg-muted"
          >
            <span className="flex items-center gap-2 text-fg">
              {group.hex ? <Swatch hex={group.hex} size="sm" /> : null}
              {group.colorName}
            </span>
            <span>{group.isDefault ? "Default colour" : null}</span>
          </h3>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-4">
            {group.slots.map((slot) => (
              <PictureTile key={slot.id} {...tileProps(slot)} />
            ))}
          </ul>
        </div>
      ))}

      {socialSlot ? (
        <div role="group" aria-labelledby="pictures-social" className="flex flex-col gap-3">
          <h3
            id="pictures-social"
            className="flex items-center justify-between gap-4 border-b border-line pb-2 type-label text-fg-muted"
          >
            <span className="text-fg">Shared links</span>
            <span className="type-figure">1200 × 630</span>
          </h3>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-4">
            <PictureTile {...tileProps(socialSlot)} />
          </ul>
        </div>
      ) : null}

      {picturesLock ? (
        <LockedNote id={lockId}>{picturesLock}</LockedNote>
      ) : (
        <div className="flex flex-col gap-4 border border-line p-4 md:p-5">
          {isRunning ? (
            <ProgressRuler
              total={total}
              done={run.phase === "saving" ? run.sentCount : run.pictures.length}
              activeIndex={drawingIndex}
              label={run.phase === "saving" ? "Saving" : run.phase === "review" ? "Drawn, not saved" : "Drawing"}
            />
          ) : null}
          {/* Always in the page, so each step is announced; the visible copy is for the eye. */}
          <p role="status" className="sr-only">
            {liveText}
          </p>
          {liveText ? (
            <p aria-hidden="true" className="text-small text-fg">
              {liveText}
            </p>
          ) : null}
          {run.problem ? (
            <p role="alert" className="flex items-start gap-2 text-small text-error">
              <AlertCircle {...ICON_PROPS} className="mt-0.5 size-4 shrink-0" />
              <span>{run.problem}</span>
            </p>
          ) : null}
          <div ref={toolbarRef} className="flex flex-wrap items-center gap-3">
            {run.phase === "idle" ? (
              <Button
                ref={renderButtonRef}
                size="sm"
                isMagnetic={false}
                disabled={isUnavailable || isSheetDirty || total === 0}
                aria-describedby={hint ? hintId : undefined}
                onClick={start}
              >
                {pictures.state === "none" ? "Render pictures" : "Render again"}
              </Button>
            ) : null}
            {run.phase === "rendering" ? (
              <Button ref={stopButtonRef} variant="secondary" size="sm" onClick={() => endRun({ problem: null, note: "Stopped. Nothing changed in the store." })}>
                Stop rendering
              </Button>
            ) : null}
            {run.phase === "review" || run.phase === "saving" ? (
              <>
                <Button
                  ref={saveButtonRef}
                  size="sm"
                  isMagnetic={false}
                  isLoading={run.phase === "saving"}
                  onClick={() => void save()}
                >
                  Save pictures
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={run.phase === "saving"}
                  onClick={() => endRun({ problem: null, note: "Discarded. The store keeps its pictures." })}
                >
                  Discard
                </Button>
              </>
            ) : null}
          </div>
          {hint && run.phase === "idle" ? (
            <p id={hintId} className="text-caption text-fg-muted">
              {hint}
            </p>
          ) : null}
        </div>
      )}

      {drawingSlot ? (
        <StillRenderer
          key={`${run.number}:${drawingSlot.id}`}
          input={drawingSlot.input}
          capture={drawingSlot.capture}
          onRendered={handleRendered}
          onFailed={handleFailed}
        />
      ) : null}
    </AdminFormSection>
  );
}
