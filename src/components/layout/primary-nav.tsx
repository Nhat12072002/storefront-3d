"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import type { KeyboardEvent } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { MENU_MATCH_PREFIXES, PRIMARY_NAV, type MegaMenuId } from "@/config/navigation";
import { cn } from "@/lib/utils";

import { NAV_ITEM_CLASSES, NAV_UNDERLINE_CLASSES } from "./header-styles";
import { useShellStore } from "./shell-store";
import { focusFirstPanelLink, menuPanelId, menuTriggerId } from "./use-mega-menu";

interface PrimaryNavProps {
  onHoverOpen: (id: MegaMenuId) => void;
  onHoverCancel: () => void;
}

function matchesPrefixes(pathname: string | null, prefixes: readonly string[]): boolean {
  if (!pathname) return false;
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

const MENU_IDS = PRIMARY_NAV.map((item) => item.id);

/** Left/right arrows move between the nav items, like a menubar. */
function moveFocus(event: KeyboardEvent<HTMLElement>, currentId: string) {
  const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
  if (step === 0) return;
  event.preventDefault();
  const index = MENU_IDS.indexOf(currentId);
  const nextId = MENU_IDS[(index + step + MENU_IDS.length) % MENU_IDS.length];
  document.querySelector<HTMLElement>(`[data-nav-item="${nextId}"]`)?.focus();
}

/** Shop, Collections and Brands open panels of the mega menu; Studio is a plain link. */
export function PrimaryNav({ onHoverOpen, onHoverCancel }: PrimaryNavProps) {
  const openMenu = useShellStore((state) => state.openMenu);
  const pathname = useShellStore((state) => state.pathname);
  const markMenuIntent = useShellStore((state) => state.markMenuIntent);

  const toggle = (id: MegaMenuId) => {
    const store = useShellStore.getState();
    if (store.openMenu === id && store.openedBy !== "hover") store.closeMenu();
    else store.openMenuPanel(id, "click");
  };

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>, id: MegaMenuId) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      useShellStore.getState().openMenuPanel(id, "keyboard");
      focusFirstPanelLink(id);
      return;
    }
    moveFocus(event, id);
  };

  return (
    <nav aria-label="Primary" onPointerEnter={markMenuIntent} onFocus={markMenuIntent}>
      <ul className="flex items-center gap-5 xl:gap-7">
        {PRIMARY_NAV.map((item) => {
          if (item.kind === "link") {
            const isActive = matchesPrefixes(pathname, [item.matchPrefix]);
            return (
              <li key={item.id}>
                <Link
                  href={item.href}
                  data-nav-item={item.id}
                  data-active={isActive}
                  aria-current={isActive ? "page" : undefined}
                  className={NAV_ITEM_CLASSES}
                  onKeyDown={(event) => moveFocus(event, item.id)}
                  onPointerEnter={onHoverCancel}
                >
                  {item.label}
                  <span aria-hidden="true" className={NAV_UNDERLINE_CLASSES} />
                </Link>
              </li>
            );
          }
          const isOpen = openMenu === item.id;
          const isActive = isOpen || matchesPrefixes(pathname, MENU_MATCH_PREFIXES[item.id]);
          return (
            <li key={item.id}>
              <button
                type="button"
                id={menuTriggerId(item.id)}
                data-nav-item={item.id}
                data-active={isActive}
                aria-expanded={isOpen}
                aria-controls={menuPanelId(item.id)}
                className={NAV_ITEM_CLASSES}
                onClick={() => toggle(item.id)}
                onKeyDown={(event) => onTriggerKeyDown(event, item.id)}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") onHoverOpen(item.id);
                }}
                onPointerLeave={onHoverCancel}
              >
                {item.label}
                <ChevronDown
                  {...ICON_PROPS}
                  className={cn("size-3.5 text-fg-muted transition-transform duration-base", isOpen && "rotate-180")}
                />
                <span aria-hidden="true" className={NAV_UNDERLINE_CLASSES} />
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
