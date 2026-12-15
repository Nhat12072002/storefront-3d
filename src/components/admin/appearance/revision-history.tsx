"use client";

import { Undo2 } from "lucide-react";

import { restoreAppearanceRevisionAction } from "@/actions/admin/appearance";
import { ConfirmDialog, Panel, StatusBadge } from "@/components/admin/kit";
import { ICON_PROPS } from "@/components/ui/icon";
import { APPEARANCE_TEMPLATES } from "@/domain/appearance";
import type { AppearanceRevisionRow } from "@/server/admin";

const TEMPLATE_NAMES = new Map<string, string>(APPEARANCE_TEMPLATES.map((template) => [template.id, template.name]));

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

function formatWhen(iso: string): string {
  return `${DATE_FORMAT.format(new Date(iso))} UTC`;
}

function templateName(id: string): string {
  return TEMPLATE_NAMES.get(id) ?? "Custom";
}

export interface RevisionHistoryProps {
  revisions: readonly AppearanceRevisionRow[];
  /** How many versions are kept. */
  limit: number;
  /** Offer Restore and Undo last save (`appearance.edit`); without it the history is only read. */
  canRestore: boolean;
}

/**
 * Every save, newest first, with who made it and why. Restoring a version saves it again as the
 * newest, so a restore can be undone like any other save. "Undo last save" restores the version
 * before the one the store shows.
 */
export function RevisionHistory({ revisions, limit, canRestore }: RevisionHistoryProps) {
  const [newest, previous] = revisions;
  const canUndo = canRestore && Boolean(newest?.isCurrent && previous);

  return (
    <Panel
      id="appearance-history"
      title="History"
      bodyClassName="p-0"
      actions={
        canUndo && previous ? (
          <ConfirmDialog
            triggerLabel="Undo last save"
            triggerVariant="ghost"
            triggerIcon={<Undo2 {...ICON_PROPS} className="size-4" />}
            title="Undo the last save?"
            description={`The store goes back to the version saved ${formatWhen(previous.createdAt)}. The current one stays in the history.`}
            confirmLabel="Undo last save"
            action={restoreAppearanceRevisionAction.bind(null, previous.id)}
          />
        ) : null
      }
    >
      {revisions.length === 0 ? (
        <p className="p-4 text-small text-fg-muted md:p-5">
          Nothing saved yet: the store shows the appearance it shipped with. Each save is kept here, the newest {limit}.
        </p>
      ) : (
        <ol className="flex flex-col">
          {revisions.map((revision) => (
            <li key={revision.id} className="flex flex-col gap-3 border-t border-line px-4 py-3.5 first:border-t-0 sm:flex-row sm:items-center md:px-5">
              <span aria-hidden="true" className="flex shrink-0 -space-x-1.5">
                <span className="size-6 rounded-full border border-line-strong" style={{ backgroundColor: revision.ground }} />
                <span className="size-6 rounded-full border border-line-strong" style={{ backgroundColor: revision.accent }} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-small font-medium text-fg">{revision.note}</span>
                  {revision.isCurrent ? <StatusBadge tone="positive">On the store</StatusBadge> : null}
                </span>
                <span className="text-caption text-fg-muted">
                  <time dateTime={revision.createdAt}>{formatWhen(revision.createdAt)}</time>
                  {revision.authorName ? ` · ${revision.authorName}` : ""} · {templateName(revision.template)}, {revision.mode}
                </span>
              </span>
              {revision.isCurrent || !canRestore ? null : (
                <ConfirmDialog
                  triggerLabel="Restore"
                  triggerVariant="secondary"
                  triggerClassName="self-start sm:self-center"
                  title="Restore this version?"
                  description={`The store takes the appearance saved ${formatWhen(revision.createdAt)}. It is saved again as the newest version, so this can be undone too.`}
                  confirmLabel="Restore version"
                  action={restoreAppearanceRevisionAction.bind(null, revision.id)}
                />
              )}
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
