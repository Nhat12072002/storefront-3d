/** Icon actions on the right of the header: 44 px targets, quiet until hovered. */
export const HEADER_ACTION_CLASSES =
  "relative inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xs px-2.5 text-fg transition-colors duration-base hover:bg-fg/6 active:bg-fg/10";

/** Primary nav items: text, with an underline that draws from the left when active or hovered. */
export const NAV_ITEM_CLASSES =
  "group/nav relative inline-flex min-h-11 items-center gap-1.5 px-1 text-small font-medium text-fg transition-colors duration-base";

/** The underline of a nav item; `data-active` on the item keeps it drawn. */
export const NAV_UNDERLINE_CLASSES =
  "pointer-events-none absolute inset-x-1 bottom-2 h-px origin-left scale-x-0 bg-accent-line transition-transform duration-slow ease-out group-hover/nav:scale-x-100 group-data-[active=true]/nav:scale-x-100";

/** Delay before a hovered nav item opens its panel: passing over the header opens nothing. */
export const MENU_HOVER_OPEN_MS = 140;
/** Delay before a hover-opened panel closes once the pointer leaves the header and the panel. */
export const MENU_HOVER_CLOSE_MS = 220;
