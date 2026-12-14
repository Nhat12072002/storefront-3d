import { DefinitionList, Panel } from "@/components/admin/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { getYourAccess, type AccessContact } from "@/server/admin/access/contacts";

const PANEL_ID = "overview-your-access";
const PANEL_TITLE = "Your access";
/** Lines the skeleton draws for the areas: a typical role reaches a handful. */
const SKELETON_AREAS = 4;

/** "To change your access, ask: Freja Holm, Astrid Lund." */
export function contactsSentence(contacts: readonly AccessContact[]): string {
  if (contacts.length === 0) return "Nobody else can change your access from the admin.";
  return `To change your access, ask: ${contacts.map((contact) => contact.name).join(", ")}.`;
}

export interface YourAccessPanelProps {
  /** The panel's number on the overview, by what shows. */
  index: number;
  /** Full width: the areas then set out in two columns from md. */
  isWide?: boolean;
  className?: string;
}

/**
 * The signed-in staff member's own access: the role and what it is for, what it lets them do area
 * by area, and who to ask for more. Every staff role sees it, so a role that opens few areas still
 * reads why the admin looks the way it does. Reads the session and the role, so it streams in under
 * its own <Suspense>.
 */
export async function YourAccessPanel({ index, isWide = false, className }: YourAccessPanelProps) {
  const { roleName, description, access, contacts } = await getYourAccess();
  return (
    <Panel
      id={PANEL_ID}
      index={index}
      title={PANEL_TITLE}
      className={className}
      actions={<p className="mr-2 type-label type-figure text-fg-muted">{access.countLabel} permissions</p>}
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <p className="text-title-sm text-fg">{roleName}</p>
          {description ? <p className="max-w-[56ch] text-small text-fg-muted">{description}</p> : null}
        </div>
        <DefinitionList
          items={access.areas.map((area) => ({ term: area.label, value: area.summary }))}
          columns={isWide ? 2 : 1}
        />
        <p className="border-t border-line pt-3 text-small text-fg-muted">{contactsSentence(contacts)}</p>
      </div>
    </Panel>
  );
}

/** The panel while the role and the contacts stream in. */
export function YourAccessPanelSkeleton({ index, className }: Pick<YourAccessPanelProps, "index" | "className">) {
  return (
    <Panel index={index} title={PANEL_TITLE} className={className}>
      <div role="status" className="flex flex-col gap-5">
        <VisuallyHidden>Loading your access</VisuallyHidden>
        <div aria-hidden="true" className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-6 w-36" />
            <Skeleton className="h-4 w-64 max-w-full" />
          </div>
          <div className="flex flex-col gap-3">
            {Array.from({ length: SKELETON_AREAS }, (_, line) => (
              <Skeleton key={line} className="h-4 w-full max-w-96" />
            ))}
          </div>
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
      </div>
    </Panel>
  );
}
