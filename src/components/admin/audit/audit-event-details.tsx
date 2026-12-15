import { DefinitionList, type DefinitionItem } from "@/components/admin/kit";
import type { AccessEventDTO } from "@/types/access";

import { permissionLabel } from "./audit-format";

const DETAILS_UNAVAILABLE = "Details unavailable";
const NOT_RECORDED = "Not recorded";

type PermissionSide = "added" | "removed";

const SIDE_MARKS: Readonly<Record<PermissionSide, { sign: string; className: string }>> = {
  added: { sign: "+", className: "text-success" },
  removed: { sign: "−", className: "text-error" },
};

/** Recorded permission keys as chips, each with its label; the term beside them says which way. */
function PermissionChips({ keys, side }: { keys: readonly string[]; side: PermissionSide }) {
  const mark = SIDE_MARKS[side];
  return (
    <ul className="flex flex-wrap gap-1.5">
      {keys.map((key) => (
        <li
          key={key}
          title={key}
          className="inline-flex min-h-7 items-center gap-1.5 rounded-xs border border-line-strong px-2 py-0.5 text-caption text-fg"
        >
          <span aria-hidden="true" className={`type-figure ${mark.className}`}>
            {mark.sign}
          </span>
          {permissionLabel(key)}
        </li>
      ))}
    </ul>
  );
}

function permissionItems(details: NonNullable<AccessEventDTO["details"]>): DefinitionItem[] {
  const items: DefinitionItem[] = [];
  if (details.added.length > 0) {
    items.push({ term: "Permissions added", value: <PermissionChips keys={details.added} side="added" /> });
  }
  if (details.removed.length > 0) {
    items.push({ term: "Permissions removed", value: <PermissionChips keys={details.removed} side="removed" /> });
  }
  return items;
}

/**
 * What one row records beyond its sentence: the facts its details hold, the permissions it gave and
 * took, the emails of who acted and who it was about, and the address it came from. Read only, like
 * the whole log. A row whose details no longer parse says so and still shows the rest.
 */
export function AuditEventDetails({ event }: { event: AccessEventDTO }) {
  const items: DefinitionItem[] = event.details
    ? [
        ...event.details.facts.map((fact) => ({ term: fact.term, value: fact.description })),
        ...permissionItems(event.details),
      ]
    : [{ term: "Details", value: DETAILS_UNAVAILABLE }];
  if (event.actor.email) items.push({ term: "Actor's email", value: event.actor.email });
  if (event.target.email) items.push({ term: "Target's email", value: event.target.email });
  items.push({ term: "IP address", value: event.ipAddress ?? NOT_RECORDED, isFigure: event.ipAddress !== null });
  return <DefinitionList items={items} />;
}
