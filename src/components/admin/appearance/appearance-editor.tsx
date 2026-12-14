"use client";

import { Eye, FileDown, FileUp, Redo2, RotateCcw, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState, useTransition, type ChangeEvent, type KeyboardEvent, type ReactNode } from "react";

import { FormNotice } from "@/components/account/form-notice";
import {
  endAppearancePreviewAction,
  saveAppearanceAction,
  startAppearancePreviewAction,
} from "@/actions/admin/appearance";
import { AdminSaveBar } from "@/components/admin/kit";
import { ViewOnlyNote } from "@/components/admin/settings/view-only-note";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Tabs } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast-store";
import { routes } from "@/config/routes";
import {
  appearanceSchema,
  contrastChecks,
  getTemplate,
  sameAppearance,
  templateBase,
  type Appearance,
} from "@/domain/appearance";
import {
  APPEARANCE_NOTE_MAX_LENGTH,
  appearanceFileName,
  MAX_APPEARANCE_FILE_BYTES,
  parseAppearanceFile,
  toAppearanceFile,
} from "@/lib/validation/admin/appearance";
import type { AppearanceRevisionRow } from "@/server/admin";
import type { ProductCardDTO } from "@/types/catalog";

import { AdvancedPanel } from "./advanced-panel";
import { BasicsPanel } from "./basics-panel";
import { ContrastReport } from "./contrast-report";
import { LivePreview } from "./live-preview";
import { RevisionHistory } from "./revision-history";
import { TemplateGallery } from "./template-gallery";
import { useAppearanceDraft } from "./use-appearance-draft";

const OFFLINE_MESSAGE = "The change could not be sent. Check your connection and try again.";

type Notice = { tone: "error" | "success"; message: string; problems?: readonly string[] } | null;

function templateLabel(appearance: Appearance): string {
  return appearance.template === "custom" ? "Measured sound" : getTemplate(appearance.template).name;
}

/** The text fields keep their own undo; the editor's shortcut applies everywhere else. */
function isTextEntry(target: EventTarget): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || target.matches("input:not([type=radio]):not([type=checkbox]):not([type=range]):not([type=color]), textarea, select"));
}

function downloadFile(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export interface AppearanceEditorProps {
  /** What the store shows now. */
  saved: Appearance;
  /** The draft this administrator previewed, when it differs from `saved`: the editor resumes it. */
  draft: Appearance | null;
  /** ISO 8601, or null while the store shows the shipped appearance. */
  updatedAt: string | null;
  updatedBy: string | null;
  revisions: readonly AppearanceRevisionRow[];
  revisionLimit: number;
  products: readonly ProductCardDTO[];
  /**
   * Why this staff member may look but not change ("Your role, Viewer, can't change the
   * appearance."), or null when they can save, restore and preview.
   */
  readOnlyReason: string | null;
}

/**
 * The appearance editor: templates, the six basics and every token, with the live preview and the
 * contrast report beside them. Edits stay in the browser (with undo and redo) until Save; Preview
 * on store opens the real pages with the edits, for this staff member only. Save is refused while
 * a pair is below AA, here and again on the server.
 *
 * View only (no `appearance.edit`), every token can still be read and the saved look exported, but
 * the controls are disabled and saving, restoring, importing and previewing are not offered: the
 * server would refuse each of them anyway.
 */
export function AppearanceEditor({ saved, draft, updatedAt, updatedBy, revisions, revisionLimit, products, readOnlyReason }: AppearanceEditorProps) {
  const isReadOnly = readOnlyReason !== null;
  const noteId = useId();
  const router = useRouter();
  const working = useAppearanceDraft(draft ?? saved);
  const { appearance, update, replace } = working;
  const [tab, setTab] = useState("templates");
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const [isSaving, startSaving] = useTransition();
  const [isPreviewing, startPreview] = useTransition();
  const [isEnding, startEnding] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const reportRef = useRef<HTMLElement>(null);

  const checks = useMemo(() => contrastChecks(appearance), [appearance]);
  const failing = checks.filter((check) => !check.passes).length;
  const isDirty = !sameAppearance(appearance, saved);
  const base = templateBase(appearance);
  const isAtBase = sameAppearance(appearance, base);
  const liveTemplate = saved.template !== "custom" && sameAppearance(saved, getTemplate(saved.template).appearance) ? saved.template : null;

  const showNotice = (next: Notice) => {
    setNotice(next);
    // The notice renders first; focus follows on the next frame.
    requestAnimationFrame(() => noticeRef.current?.focus());
  };

  const save = () => {
    if (failing > 0) {
      setNotice(null);
      reportRef.current?.focus();
      toast({ tone: "error", title: "Saving waits for contrast", description: "Fix the pairs listed in the contrast report." });
      return;
    }
    const valid = appearanceSchema.safeParse(appearance);
    if (!valid.success) {
      showNotice({ tone: "error", message: "Some tokens are out of range.", problems: valid.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`) });
      return;
    }
    startSaving(async () => {
      try {
        const result = await saveAppearanceAction({ appearance: JSON.stringify(valid.data), note });
        if (!result.ok) {
          const problems = [...(result.error.fieldErrors?.contrast ?? []), ...(result.error.fieldErrors?.tokens ?? [])];
          showNotice({ tone: "error", message: result.error.message, problems });
          return;
        }
        setNote("");
        setNotice(null);
        toast({ tone: "success", title: result.message ?? "Saved." });
      } catch {
        showNotice({ tone: "error", message: OFFLINE_MESSAGE });
      }
    });
  };

  const preview = () => {
    startPreview(async () => {
      try {
        const result = await startAppearancePreviewAction(JSON.stringify(appearance));
        if (!result.ok) {
          showNotice({ tone: "error", message: result.error.message, problems: result.error.fieldErrors?.tokens });
          return;
        }
        router.push(routes.home());
      } catch {
        showNotice({ tone: "error", message: OFFLINE_MESSAGE });
      }
    });
  };

  const endPreview = () => {
    startEnding(async () => {
      try {
        const result = await endAppearancePreviewAction();
        if (result.ok) toast({ tone: "success", title: result.message ?? "Preview ended." });
      } catch {
        showNotice({ tone: "error", message: OFFLINE_MESSAGE });
      }
    });
  };

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_APPEARANCE_FILE_BYTES) {
      showNotice({ tone: "error", message: "This file is too large to be a theme. Choose a file exported from this page." });
      return;
    }
    const result = parseAppearanceFile(await file.text());
    if (!result.ok) {
      showNotice({ tone: "error", message: result.message, problems: result.problems });
      return;
    }
    replace(result.appearance);
    showNotice({ tone: "success", message: `Imported ${result.name ?? file.name}. Look it over in the preview, then save it.` });
  };

  const exportFile = () => {
    const now = new Date();
    const name = appearance.template === "custom" ? "Custom" : `${templateLabel(appearance)}${isAtBase ? "" : " (edited)"}`;
    downloadFile(appearanceFileName(now), `${JSON.stringify(toAppearanceFile(appearance, name, now), null, 2)}\n`);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z" || isTextEntry(event.target)) return;
    event.preventDefault();
    if (event.shiftKey) working.redo();
    else working.undo();
  };

  const savedStatus = updatedAt
    ? `Saved ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(updatedAt))} UTC${updatedBy ? ` by ${updatedBy}` : ""}`
    : "The store shows the shipped appearance";

  return (
    <div onKeyDown={handleKeyDown} className="flex flex-col gap-12">
      <div className="grid gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,1fr)_minmax(23rem,29rem)]">
        <div className="flex min-w-0 flex-col gap-8">
          {readOnlyReason !== null ? <ViewOnlyNote id={noteId} reason={readOnlyReason} /> : null}
          {draft && !isReadOnly ? (
            <FormNotice tone="success">
              <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span>You are editing the draft you previewed on the store. Save it, or let it go.</span>
                <Button variant="link" size="sm" isMagnetic={false} isLoading={isEnding} onClick={endPreview} className="min-h-0">
                  End preview and discard the draft
                </Button>
              </span>
            </FormNotice>
          ) : null}

          <div role="group" aria-label="Appearance tools" className="flex flex-wrap items-center gap-1 border-y border-line py-1.5">
            {isReadOnly ? (
              <span className="px-1 text-small text-fg-muted">{savedStatus}</span>
            ) : (
              <>
                <IconButton
                  label="Undo"
                  title="Undo (Ctrl+Z)"
                  icon={<Undo2 {...ICON_PROPS} className="size-4" />}
                  disabled={!working.canUndo}
                  onClick={working.undo}
                />
                <IconButton
                  label="Redo"
                  title="Redo (Ctrl+Shift+Z)"
                  icon={<Redo2 {...ICON_PROPS} className="size-4" />}
                  disabled={!working.canRedo}
                  onClick={working.redo}
                />
                <span aria-hidden="true" className="mx-1.5 h-6 w-px bg-line" />
                <Button
                  variant="ghost"
                  size="sm"
                  isMagnetic={false}
                  iconStart={<RotateCcw {...ICON_PROPS} className="size-4" />}
                  disabled={isAtBase}
                  title={`Every token back to ${templateLabel(appearance)} as it ships`}
                  onClick={() => replace(base)}
                  className="px-3"
                >
                  Reset<span className="sr-only"> to {templateLabel(appearance)}</span>
                </Button>
                <Button variant="ghost" size="sm" isMagnetic={false} disabled={!isDirty} onClick={() => replace(saved)} className="px-3">
                  Discard<span className="sr-only"> changes</span>
                </Button>
              </>
            )}
            <span className="flex gap-1 sm:ml-auto">
              {isReadOnly ? null : (
                <Button
                  variant="ghost"
                  size="sm"
                  isMagnetic={false}
                  iconStart={<FileUp {...ICON_PROPS} className="size-4" />}
                  onClick={() => fileRef.current?.click()}
                  className="px-3"
                >
                  Import
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                isMagnetic={false}
                iconStart={<FileDown {...ICON_PROPS} className="size-4" />}
                onClick={exportFile}
                className="px-3"
              >
                Export
              </Button>
            </span>
            {isReadOnly ? null : (
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                aria-label="Theme file to import"
                tabIndex={-1}
                className="sr-only"
                onChange={(event) => void importFile(event)}
              />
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

          <a href="#appearance-preview" className="-mt-4 self-start text-small text-accent underline underline-offset-[0.32em] xl:hidden">
            Jump to the preview
          </a>

          <Tabs
            label="Appearance settings"
            value={tab}
            onValueChange={setTab}
            items={[
              {
                value: "templates",
                label: "Templates",
                content: (
                  <Locked isLocked={isReadOnly} noteId={noteId}>
                    <TemplateGallery
                      selected={appearance.template}
                      liveTemplate={liveTemplate}
                      onSelect={(template) => replace(template.appearance)}
                    />
                  </Locked>
                ),
              },
              {
                value: "basics",
                label: "Basics",
                content: (
                  <Locked isLocked={isReadOnly} noteId={noteId}>
                    <BasicsPanel appearance={appearance} update={update} />
                  </Locked>
                ),
              },
              {
                value: "advanced",
                label: "Advanced",
                content: (
                  <Locked isLocked={isReadOnly} noteId={noteId}>
                    <AdvancedPanel appearance={appearance} update={update} />
                  </Locked>
                ),
              },
            ]}
          />

          {isReadOnly ? null : (
            <Field label="Note for the history" isOptional hint="What changed and why, for whoever looks at the history next.">
              <Input value={note} maxLength={APPEARANCE_NOTE_MAX_LENGTH} onChange={(event) => setNote(event.target.value)} />
            </Field>
          )}
        </div>

        <aside
          id="appearance-preview"
          aria-label="Preview and contrast"
          className="flex min-w-0 scroll-mt-6 flex-col gap-6 xl:sticky xl:top-6 xl:max-h-[calc(100dvh-3rem)] xl:self-start xl:overflow-y-auto xl:pr-1 xl:[scrollbar-width:thin]"
        >
          <ContrastReport ref={reportRef} checks={checks} />
          <div className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="type-label text-fg-muted">Live preview</h2>
              <span className="type-label text-fg-muted">{templateLabel(appearance)}{isAtBase ? "" : ", edited"}</span>
            </div>
            <LivePreview appearance={appearance} products={products} />
          </div>
        </aside>
      </div>

      <RevisionHistory revisions={revisions} limit={revisionLimit} canRestore={!isReadOnly} />

      {isReadOnly ? null : (
        <AdminSaveBar
          saveLabel="Save appearance"
          isPending={isSaving}
          onSave={save}
          status={
            isSaving ? (
              "Saving"
            ) : failing > 0 ? (
              <span className="text-error">{failing === 1 ? "1 pair below AA" : `${failing} pairs below AA`}</span>
            ) : isDirty ? (
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-accent-line" />
                Unsaved changes
              </span>
            ) : (
              savedStatus
            )
          }
          extraActions={
            <Button
              variant="secondary"
              size="sm"
              isMagnetic={false}
              isLoading={isPreviewing}
              iconStart={<Eye {...ICON_PROPS} className="size-4" />}
              onClick={preview}
            >
              Preview on store
            </Button>
          }
        />
      )}
    </div>
  );
}

/**
 * A tab's controls, disabled as one while the editor is view only: they still show every value, and
 * point to the note that says why they do not move.
 */
function Locked({ isLocked, noteId, children }: { isLocked: boolean; noteId: string; children: ReactNode }) {
  return (
    <fieldset disabled={isLocked} aria-describedby={isLocked ? noteId : undefined} className="min-w-0">
      {children}
    </fieldset>
  );
}

