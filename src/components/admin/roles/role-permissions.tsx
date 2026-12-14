"use client";

import { Lock, TriangleAlert } from "lucide-react";
import { useId, useReducer, type ActionDispatch } from "react";

import { CheckboxGroup, DefinitionList } from "@/components/admin/kit";
import { focusWhenSettled } from "@/components/admin/kit/focus";
import { Checkbox } from "@/components/ui/checkbox";
import { ICON_PROPS } from "@/components/ui/icon";
import { ACCESS_LEVEL_LABELS, type AccessLevel } from "@/domain/access/levels";
import {
  AREA_LABELS,
  AREA_PERMISSIONS,
  PERMISSIONS,
  PERMISSION_AREAS,
  type Permission,
  type PermissionArea,
} from "@/domain/access/permissions";
import { describeAccess, joinWords } from "@/domain/access/summaries";
import { cn, padFigure } from "@/lib/utils";

import {
  NOT_IN_YOUR_ACCESS,
  areaLevelsView,
  includedByLabel,
  initialEditorState,
  keyView,
  reachesActor,
  roleEditorReducer,
  type EditorMode,
  type RoleEditorAction,
  type RoleEditorState,
} from "./role-editor-state";
import { SensitivityLabels, permissionCountLabel } from "./role-format";

const MODES: readonly { mode: EditorMode; label: string; hint: string }[] = [
  { mode: "basic", label: "Basic", hint: "One level per area: none, view, edit or full." },
  { mode: "detailed", label: "Detailed", hint: "Every permission on its own, with what each one lets staff do." },
];

function blockId(idPrefix: string, area: PermissionArea): string {
  return `${idPrefix}-area-${area}`;
}

/** Basic or Detailed: two views of the same keys, so switching keeps every change. */
function ModeSwitch({ mode, onChange }: { mode: EditorMode; onChange: (mode: EditorMode) => void }) {
  const hint = MODES.find((option) => option.mode === mode)?.hint;
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <div role="group" aria-label="Edit permissions" className="inline-flex rounded-xs border border-line-strong p-0.5">
        {MODES.map((option) => (
          <button
            key={option.mode}
            type="button"
            aria-pressed={mode === option.mode}
            onClick={() => onChange(option.mode)}
            className="min-h-10 min-w-24 rounded-xs px-4 type-label text-fg-muted transition-colors duration-base hover:text-fg aria-pressed:bg-fg aria-pressed:text-ground focus-visible:outline-offset-2"
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="text-caption text-fg-muted">{hint}</p>
    </div>
  );
}

/** Pills of a level choice: the input stays in the accessibility tree, the pill draws its state. */
const LEVEL_PILL_CLASSES =
  "inline-flex min-h-11 min-w-16 cursor-pointer items-center justify-center rounded-xs border border-line-strong px-3 type-label text-fg-muted transition-[border-color,background-color,color] duration-base hover:border-fg hover:text-fg has-checked:border-accent-line has-checked:bg-accent-line/6 has-checked:text-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-45 has-[:disabled]:hover:border-line-strong has-[:disabled]:hover:text-fg-muted";

interface ModeProps {
  state: RoleEditorState;
  dispatch: ActionDispatch<[RoleEditorAction]>;
  isReadOnly: boolean;
  idPrefix: string;
}

/** One area of Basic: its levels, and what the role can do there now. */
function AreaLevelRow({
  state,
  dispatch,
  isReadOnly,
  idPrefix,
  area,
  summary,
  onOpenDetailed,
}: ModeProps & { area: PermissionArea; summary: string | null; onOpenDetailed: (area: PermissionArea) => void }) {
  const view = areaLevelsView(state, area);
  const labelId = useId();
  const noteId = useId();
  const blocked = view.levels.filter((level) => level.isBlocked).map((level) => ACCESS_LEVEL_LABELS[level.level]);
  const choose = (level: AccessLevel) => dispatch({ type: "level", area, level });
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelId}
      aria-describedby={noteId}
      className="grid gap-x-6 gap-y-3 border-t border-line py-4 first:border-t-0 first:pt-0 md:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]"
    >
      <p id={labelId} className="flex items-baseline gap-3 md:pt-3">
        <span className="type-label type-figure text-fg-muted">{view.number}</span>
        <span className="text-body font-medium text-fg">{view.label}</span>
      </p>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          {view.levels.map((level) => (
            <label key={level.level} className={LEVEL_PILL_CLASSES}>
              <input
                type="radio"
                name={`${idPrefix}-level-${area}`}
                value={level.level}
                checked={level.checked}
                disabled={isReadOnly || level.isBlocked}
                onChange={() => choose(level.level)}
                className="sr-only"
              />
              {ACCESS_LEVEL_LABELS[level.level]}
            </label>
          ))}
          {view.state === "custom" ? (
            <span className="inline-flex min-h-11 items-center rounded-xs border border-dashed border-accent-line px-3 type-label text-accent">
              Custom
            </span>
          ) : null}
        </div>
        <p id={noteId} className="text-caption text-fg-muted">
          {view.state === "custom" ? (
            <>
              Its permissions match no level.{" "}
              <button
                type="button"
                onClick={() => onOpenDetailed(area)}
                className="text-fg underline underline-offset-[0.22em] hover:text-accent"
              >
                Set in Detailed
              </button>
              .{" "}
            </>
          ) : null}
          {summary ? `${summary}.` : "No access."}
          {blocked.length > 0 && !isReadOnly ? ` ${joinWords(blocked)}: ${NOT_IN_YOUR_ACCESS.toLowerCase()}.` : null}
        </p>
      </div>
    </div>
  );
}

/** One permission of the Detailed matrix: its name and labels, its meaning, and why it is locked. */
function PermissionBox({ state, dispatch, isReadOnly, permission }: Omit<ModeProps, "idPrefix"> & { permission: Permission }) {
  const view = keyView(state, permission);
  const info = PERMISSIONS[permission];
  let lockNote: string | null = null;
  if (view.lock?.kind === "implied") lockNote = includedByLabel(view.lock.by);
  // A sheet to look at has nothing to grant: saying so beside every empty box would be noise.
  else if (view.lock?.kind === "not_held" && !isReadOnly) lockNote = NOT_IN_YOUR_ACCESS;
  return (
    <Checkbox
      label={
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span>{info.label}</span>
          <SensitivityLabels sensitivity={info.sensitivity} />
        </span>
      }
      description={
        <>
          {info.description}
          {lockNote ? (
            <span className="mt-1 flex items-center gap-1.5 text-fg">
              <Lock {...ICON_PROPS} className="size-3.5 shrink-0" />
              {lockNote}
            </span>
          ) : null}
        </>
      }
      checked={view.checked}
      disabled={isReadOnly || view.lock !== null}
      onChange={(event) => dispatch({ type: "toggle", key: permission, checked: event.target.checked })}
    />
  );
}

/** The 14 numbered blocks, one checkbox per key, the view key first. */
function DetailedMatrix({ state, dispatch, isReadOnly, idPrefix }: ModeProps) {
  return (
    <div className="flex flex-col gap-6">
      {PERMISSION_AREAS.map((area, index) => {
        const keys = AREA_PERMISSIONS[area];
        const heldCount = keys.filter((key) => state.keys.includes(key)).length;
        return (
          <div key={area} id={blockId(idPrefix, area)} tabIndex={-1} className="scroll-mt-6 focus-visible:outline-offset-4">
            <CheckboxGroup
              className="border-t border-line pt-4"
              legend={
                <span className="flex items-baseline gap-3">
                  <span className="type-label type-figure text-fg-muted">{padFigure(index + 1)}</span>
                  <span className="text-body">{AREA_LABELS[area]}</span>
                  <span className="type-label type-figure text-fg-muted">
                    {heldCount}/{keys.length}
                  </span>
                </span>
              }
            >
              <div className="grid gap-x-8 md:grid-cols-2">
                {keys.map((key) => (
                  <PermissionBox key={key} state={state} dispatch={dispatch} isReadOnly={isReadOnly} permission={key} />
                ))}
              </div>
            </CheckboxGroup>
          </div>
        );
      })}
    </div>
  );
}

/** What the role lets its members do, area by area, kept beside the matrix as it changes. */
function AccessAside({ state, mustStayBelow }: { state: RoleEditorState; mustStayBelow: boolean }) {
  const access = describeAccess(state.keys);
  const isAtActor = reachesActor(state.keys, state.grantable, mustStayBelow);
  return (
    <aside aria-label="What this role can do" className="flex flex-col border border-line xl:sticky xl:top-6">
      <div className="flex min-h-11 items-center justify-between gap-4 border-b border-line px-4">
        <p className="type-label text-fg-muted">This role can</p>
        <p className="type-label type-figure text-fg" aria-live="polite">
          {permissionCountLabel(access.count)}
        </p>
      </div>
      <div className="flex flex-col gap-4 p-4">
        {access.areas.length > 0 ? (
          <DefinitionList items={access.areas.map((area) => ({ term: area.label, value: area.summary }))} />
        ) : (
          <p className="text-small text-fg-muted">Nothing yet. Pick a level, or tick a permission, for each area it needs.</p>
        )}
        {isAtActor ? (
          <p className="flex items-start gap-2 border-t border-line pt-3 text-caption text-fg">
            <TriangleAlert {...ICON_PROPS} className="mt-px size-4 shrink-0 text-warning" />
            <span>This matches your own access. A role you make or change must stay below it: leave out at least one permission.</span>
          </p>
        ) : null}
      </div>
    </aside>
  );
}

export interface RolePermissionsProps {
  state: RoleEditorState;
  dispatch: ActionDispatch<[RoleEditorAction]>;
  /** Position in the sheet, printed "02". */
  index: number;
  /** Prefix of ids: unique per page instance. */
  idPrefix: string;
  /** No control changes anything; the mode switch still changes the view. */
  isReadOnly?: boolean;
  /** The result must end strictly below the actor's access (they are not an Owner). */
  mustStayBelow?: boolean;
  /** The server's message about the keys. */
  error?: string;
}

/**
 * The role's permissions: the Basic/Detailed switch, the levels or the matrix, and beside them what
 * the set lets its members do ("12 of 42"), kept in view while the matrix scrolls.
 */
export function RolePermissions({
  state,
  dispatch,
  index,
  idPrefix,
  isReadOnly = false,
  mustStayBelow = false,
  error,
}: RolePermissionsProps) {
  const headingId = `${idPrefix}-permissions`;
  const summaries = new Map(describeAccess(state.keys).areas.map((area) => [area.area, area.summary]));
  const openDetailed = (area: PermissionArea) => {
    dispatch({ type: "mode", mode: "detailed" });
    focusWhenSettled(() => document.getElementById(blockId(idPrefix, area)));
  };
  const modeProps: ModeProps = { state, dispatch, isReadOnly, idPrefix };
  return (
    <section
      aria-labelledby={headingId}
      className="grid gap-x-gutter gap-y-6 border-t border-line pt-6 xl:grid-cols-12 xl:pt-8"
    >
      <div className="flex flex-col gap-6 xl:col-span-4">
        <div className="flex flex-col gap-2">
          <h2 id={headingId} className="flex items-baseline gap-3 text-title-sm">
            <span className="type-label type-figure text-fg-muted">{padFigure(index)}</span>
            <span>Permissions</span>
          </h2>
          <p className="max-w-[40ch] text-small text-fg-muted">
            What its members may do. Changing a key that another one brings along happens through that one.
          </p>
        </div>
        <AccessAside state={state} mustStayBelow={mustStayBelow} />
      </div>
      <div className="flex min-w-0 flex-col gap-6 xl:col-span-8">
        <ModeSwitch mode={state.mode} onChange={(mode) => dispatch({ type: "mode", mode })} />
        {error ? (
          <p role="alert" className="text-caption text-error">
            {error}
          </p>
        ) : null}
        <div className={cn("min-w-0", isReadOnly && "select-text")}>
          {state.mode === "basic" ? (
            <div className="flex flex-col">
              {PERMISSION_AREAS.map((area) => (
                <AreaLevelRow
                  key={area}
                  {...modeProps}
                  area={area}
                  summary={summaries.get(area) ?? null}
                  onOpenDetailed={openDetailed}
                />
              ))}
            </div>
          ) : (
            <DetailedMatrix {...modeProps} />
          )}
        </div>
      </div>
    </section>
  );
}

/** A role's permissions to look at: the same views, nothing to change. */
export function RolePermissionsView({ permissions, idPrefix, index }: { permissions: Permission[]; idPrefix: string; index: number }) {
  const [state, dispatch] = useReducer(roleEditorReducer, permissions, (keys) => initialEditorState(keys, []));
  return <RolePermissions state={state} dispatch={dispatch} index={index} idPrefix={idPrefix} isReadOnly />;
}
