import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { TemplateThumb } from "@/components/admin/appearance/template-gallery";
import { EffectGlyph } from "@/components/admin/seasons/effect-glyph";
import { formatDay } from "@/components/admin/seasons/season-format";
import { ICON_PROPS } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { APPEARANCE_TEMPLATES, sameAppearance } from "@/domain/appearance";
import { daysBetween, resolveSeason, SEASON_INFO, storeDate, upcomingWindows } from "@/domain/seasons";
import { getAdminAppearance, getAdminSeasons } from "@/server/admin";

export interface SettingsCardProps {
  href: string;
  /** "01": the page's place among the settings. */
  number: string;
  title: string;
  description: string;
  /** What is set now, streamed in: a thumbnail, a line of state. */
  state: ReactNode;
}

/**
 * One settings page as a sheet in the index: its number, name and scope, with what it is set to
 * now. The whole card is the link; the focus ring draws round the card.
 */
export function SettingsCard({ href, number, title, description, state }: SettingsCardProps) {
  return (
    <li className="group/card relative flex flex-col gap-5 rounded-xs border border-line p-5 transition-colors duration-base hover:border-line-strong has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ring md:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <span className="type-label type-figure text-fg-muted">{number}</span>
          <h2 className="text-title-sm">
            <Link href={href} className="outline-none after:absolute after:inset-0 after:content-['']">
              {title}
            </Link>
          </h2>
          <p className="max-w-[44ch] text-small text-fg-muted">{description}</p>
        </div>
        <ArrowRight
          {...ICON_PROPS}
          className="mt-1 size-5 shrink-0 text-fg-muted transition-[translate,color] duration-base ease-out group-hover/card:translate-x-0.5 group-hover/card:text-accent"
        />
      </div>
      <div className="mt-auto">{state}</div>
    </li>
  );
}

/** The appearance the store shows: its thumbnail and name. Checks the admin; render under <Suspense>. */
export async function AppearanceState() {
  const { appearance, updatedAt } = await getAdminAppearance();
  const template = APPEARANCE_TEMPLATES.find((candidate) => candidate.id === appearance.template);
  const isEdited = !template || !sameAppearance(template.appearance, appearance);
  const index = template ? APPEARANCE_TEMPLATES.indexOf(template) + 1 : 0;
  return (
    <div className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] items-center gap-4">
      <TemplateThumb appearance={appearance} number={String(index).padStart(2, "0")} />
      <p className="flex flex-col gap-1 text-small">
        <span className="font-medium text-fg">
          {template?.name ?? "Custom"}
          {isEdited ? ", edited" : ""}
        </span>
        <span className="text-fg-muted">{updatedAt ? "Saved in the admin." : "As the store shipped."}</span>
      </p>
    </div>
  );
}

/** The season the store shows today, or the next one. Checks the admin; render under <Suspense>. */
export async function SeasonsState() {
  const { settings, now } = await getAdminSeasons();
  const today = storeDate(new Date(now));
  const active = resolveSeason(settings, today);
  const next = active ? null : upcomingWindows(settings, today).find((window) => daysBetween(today, window.start) > 0);
  return (
    <div className="flex items-center gap-4">
      <EffectGlyph kind={active?.season.effect ?? "none"} className={active ? "size-12 text-accent" : "size-12 text-fg-muted"} />
      <p className="flex flex-col gap-1 text-small">
        <span className="font-medium text-fg">{active ? `${SEASON_INFO[active.id].name} shows today` : "No season shows today"}</span>
        <span className="text-fg-muted">
          {active?.source === "forced"
            ? "Switched on by hand."
            : active?.window
              ? `Until ${formatDay(active.window.end, true)}.`
              : next
                ? `Next: ${SEASON_INFO[next.id].name}, from ${formatDay(next.start, true)}.`
                : "Every season is off."}
        </span>
      </p>
    </div>
  );
}

export function SettingsStateSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] items-center gap-4">
      <Skeleton className="aspect-[4/3] w-full" />
      <Skeleton className="h-4 w-32" />
    </div>
  );
}
