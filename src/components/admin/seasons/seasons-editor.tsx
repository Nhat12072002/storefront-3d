"use client";

import { RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState, useTransition } from "react";

import { FormNotice } from "@/components/account/form-notice";
import { saveSeasonsAction } from "@/actions/admin/seasons";
import { AdminSaveBar } from "@/components/admin/kit";
import { ViewOnlyNote } from "@/components/admin/settings/view-only-note";
import { startSeasonPreview } from "@/components/seasons/season-preview";
import { Button } from "@/components/ui/button";
import { ICON_PROPS } from "@/components/ui/icon";
import { toast } from "@/components/ui/toast-store";
import { routes } from "@/config/routes";
import type { Appearance } from "@/domain/appearance";
import {
  daysBetween,
  DEFAULT_SEASONS,
  resolveSeason,
  sameSeasonSettings,
  SEASON_IDS,
  SEASON_INFO,
  storeDate,
  toStoreSeason,
  upcomingWindows,
  type PageGroup,
  type Season,
  type SeasonId,
  type SeasonSettings,
} from "@/domain/seasons";
import { readSeasonsJson } from "@/lib/validation/admin/seasons";

import { DateChecker } from "./date-checker";
import { EffectGlyph } from "./effect-glyph";
import { SeasonCard } from "./season-card";
import { formatDay, formatLongDay } from "./season-format";
import { SeasonTimeline } from "./season-timeline";

const OFFLINE_MESSAGE = "The change could not be sent. Check your connection and try again.";
const ID_PREFIX = "seasons";

type Notice = { tone: "error" | "success"; message: string; problems?: readonly string[] } | null;

/** Where a preview opens: the first kind of page the season shows on. */
const PREVIEW_PATHS: ReadonlyArray<[PageGroup, string]> = [
  ["home", routes.home()],
  ["shop", routes.shop()],
  ["content", routes.about()],
  ["cart", routes.cart()],
  ["account", routes.account()],
  ["checkout", routes.checkout()],
];

/** The problems of `id`, keyed by the path inside the season. */
function errorsOf(fieldErrors: Readonly<Record<string, string[]>>, id: SeasonId): Record<string, string[]> {
  const prefix = `${id}.`;
  return Object.fromEntries(
    Object.entries(fieldErrors)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, messages]) => [key.slice(prefix.length), messages]),
  );
}

function openSeason(id: SeasonId) {
  const details = document.getElementById(`season-${id}`);
  if (!(details instanceof HTMLDetailsElement)) return;
  details.open = true;
  details.scrollIntoView({ block: "start" });
  details.querySelector<HTMLElement>("[aria-invalid=true]")?.focus({ preventScroll: true });
}

export interface SeasonsEditorProps {
  saved: SeasonSettings;
  appearance: Appearance;
  updatedAt: string | null;
  updatedBy: string | null;
  /** ISO 8601, from the server's clock. */
  now: string;
  /** Why this staff member may look but not change ("Your role, Viewer, can't change the seasons."), or null when they can save. */
  readOnlyReason: string | null;
}

/**
 * The seasons editor: what shows today, the year ahead and a date to check, then every season to
 * open and set. Edits stay in the browser until Save, and every view above follows them, so the
 * timeline shows the schedule being made. A season can be previewed on the store before saving.
 *
 * View only (no `seasons.edit`), every season still opens and its settings show, disabled, with no
 * Save. Checking a date and previewing a season stay: both happen in this browser alone and change
 * nothing on the store.
 */
export function SeasonsEditor({ saved, appearance, updatedAt, updatedBy, now, readOnlyReason }: SeasonsEditorProps) {
  const isReadOnly = readOnlyReason !== null;
  const noteId = useId();
  const router = useRouter();
  const [draft, setDraft] = useState<SeasonSettings>(saved);
  const [hasTriedSave, setHasTriedSave] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [isSaving, startSaving] = useTransition();
  const noticeRef = useRef<HTMLDivElement>(null);

  const today = useMemo(() => storeDate(new Date(now)), [now]);
  const check = useMemo(() => readSeasonsJson(JSON.stringify(draft)), [draft]);
  const fieldErrors = !check.ok && hasTriedSave ? check.fieldErrors : {};
  const isDirty = !sameSeasonSettings(draft, saved);
  const active = resolveSeason(draft, today);
  const savedActive = resolveSeason(saved, today);
  const next = upcomingWindows(draft, today).find((window) => window.id !== active?.id && daysBetween(today, window.start) > 0);

  const showNotice = (value: Notice) => {
    setNotice(value);
    requestAnimationFrame(() => noticeRef.current?.focus());
  };

  const updateSeason = (id: SeasonId, season: Season) => {
    setDraft((current) => ({ ...current, seasons: { ...current.seasons, [id]: season } }));
  };

  const firstInvalid = (errors: Readonly<Record<string, string[]>>) => SEASON_IDS.find((id) => Object.keys(errorsOf(errors, id)).length > 0);

  const save = () => {
    if (!check.ok) {
      setHasTriedSave(true);
      showNotice({ tone: "error", message: check.message, problems: check.problems });
      const id = firstInvalid(check.fieldErrors);
      if (id) requestAnimationFrame(() => openSeason(id));
      return;
    }
    startSaving(async () => {
      try {
        const result = await saveSeasonsAction(JSON.stringify(check.settings));
        if (!result.ok) {
          setHasTriedSave(true);
          showNotice({ tone: "error", message: result.error.message, problems: result.error.fieldErrors?.problems });
          return;
        }
        setHasTriedSave(false);
        setNotice(null);
        toast({ tone: "success", title: result.message ?? "Saved." });
      } catch {
        showNotice({ tone: "error", message: OFFLINE_MESSAGE });
      }
    });
  };

  const preview = (id: SeasonId) => {
    const errors = check.ok ? {} : errorsOf(check.fieldErrors, id);
    if (Object.keys(errors).length > 0) {
      setHasTriedSave(true);
      showNotice({ tone: "error", message: `${SEASON_INFO[id].name} needs a fix before it can be previewed.`, problems: Object.values(errors).flat() });
      return;
    }
    const season = toStoreSeason({ id, season: draft.seasons[id], source: "preview" }, appearance);
    if (!startSeasonPreview(season)) {
      showNotice({ tone: "error", message: "This browser does not let the page keep a preview. Save the season to see it on the store." });
      return;
    }
    const path = PREVIEW_PATHS.find(([group]) => season.pages.includes(group))?.[1] ?? routes.home();
    router.push(path);
  };

  const savedStatus = updatedAt
    ? `Saved ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(updatedAt))} UTC${updatedBy ? ` by ${updatedBy}` : ""}`
    : "The store runs the shipped seasons";

  const isShipped = sameSeasonSettings(draft, DEFAULT_SEASONS);

  return (
    <div className="flex flex-col gap-14">
      <div className="grid gap-x-14 gap-y-12 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex min-w-0 flex-col gap-10">
          {readOnlyReason !== null ? <ViewOnlyNote id={noteId} reason={readOnlyReason} /> : null}
          <section aria-labelledby={`${ID_PREFIX}-today`} className="flex flex-col gap-4">
            <h2 id={`${ID_PREFIX}-today`} className="type-label text-fg-muted">
              Today, {formatLongDay(today)}
            </h2>
            <div className="flex items-center gap-5 border-y border-line py-5">
              <EffectGlyph kind={active?.season.effect ?? "none"} className={active ? "size-14 text-accent" : "size-14 text-fg-muted"} />
              <div className="flex min-w-0 flex-col gap-1">
                <p className="text-title-sm">{active ? `${SEASON_INFO[active.id].name} shows` : "No season shows"}</p>
                <p className="text-small text-fg-muted">
                  {active?.source === "forced"
                    ? "Switched on by hand, whatever the date."
                    : active?.window
                      ? `In its window until ${formatDay(active.window.end, true)}.`
                      : next
                        ? `Next: ${SEASON_INFO[next.id].name}, from ${formatDay(next.start, true)}.`
                        : "Every season is off."}
                </p>
                {isDirty && savedActive?.id !== active?.id ? (
                  <p className="text-small text-fg-muted">
                    That is with your changes: until you save, the store shows{" "}
                    {savedActive ? SEASON_INFO[savedActive.id].name : "no season"}.
                  </p>
                ) : null}
              </div>
            </div>
          </section>
          <DateChecker settings={draft} today={today} idPrefix={ID_PREFIX} />
        </div>
        <SeasonTimeline settings={draft} today={today} idPrefix={ID_PREFIX} />
      </div>

      <section aria-labelledby={`${ID_PREFIX}-list`} className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="flex flex-col gap-1.5">
            <h2 id={`${ID_PREFIX}-list`} className="text-title-sm">
              Seasons
            </h2>
            <p className="max-w-[62ch] text-small text-fg-muted">
              In order of precedence: where two windows overlap, the one higher up shows. One switched on by hand shows
              before any by date.
            </p>
          </div>
          {isReadOnly ? (
            <p className="text-small text-fg-muted">{savedStatus}</p>
          ) : (
            <div className="flex flex-wrap gap-1">
              <Button variant="ghost" size="sm" isMagnetic={false} disabled={!isDirty} onClick={() => setDraft(saved)} className="px-3">
                Discard<span className="sr-only"> changes</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                isMagnetic={false}
                iconStart={<RotateCcw {...ICON_PROPS} className="size-4" />}
                disabled={isShipped}
                onClick={() => setDraft(DEFAULT_SEASONS)}
                className="px-3"
              >
                Restore the shipped seasons
              </Button>
            </div>
          )}
        </div>

        {notice ? (
          <FormNotice ref={noticeRef} tone={notice.tone}>
            <p>{notice.message}</p>
            {notice.problems && notice.problems.length > 0 ? (
              <ul className="mt-2 flex list-disc flex-col gap-1 pl-4 text-caption text-fg-muted">
                {notice.problems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            ) : null}
          </FormNotice>
        ) : null}

        <div className="border-b border-line">
          {SEASON_IDS.map((id, index) => (
            <SeasonCard
              key={id}
              id={id}
              index={index + 1}
              season={draft.seasons[id]}
              appearance={appearance}
              today={today}
              errors={errorsOf(fieldErrors, id)}
              isEdited={!sameSeasonSettings({ ...saved, seasons: { ...saved.seasons, [id]: draft.seasons[id] } }, saved)}
              isShowing={active?.id === id}
              lockedBy={isReadOnly ? noteId : null}
              onChange={(season) => updateSeason(id, season)}
              onPreview={() => preview(id)}
            />
          ))}
        </div>
      </section>

      {isReadOnly ? null : (
        <AdminSaveBar
          saveLabel="Save seasons"
          isPending={isSaving}
          onSave={save}
          status={
            isSaving ? (
              "Saving"
            ) : isDirty ? (
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-accent-line" />
                Unsaved changes
              </span>
            ) : (
              savedStatus
            )
          }
        />
      )}
    </div>
  );
}
