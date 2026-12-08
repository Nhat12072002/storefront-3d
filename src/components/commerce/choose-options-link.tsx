"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import type { MouseEvent } from "react";

import { ButtonLink } from "@/components/ui/button-link";
import type { ButtonSize, ButtonVariant } from "@/components/ui/button-styles";
import { ICON_PROPS } from "@/components/ui/icon";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/stores/ui-store";

import { isQuickViewAvailable } from "./quick-view-registry";

const LABEL = "Choose options";

export interface ChooseOptionsLinkProps {
  slug: string;
  productName: string;
  appearance?: "button" | "icon";
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

/** Plain left clicks open the quick view; new-tab clicks and pages without one follow the link. */
function handleOpen(event: MouseEvent<HTMLAnchorElement>, slug: string): void {
  const isModified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
  if (isModified || !isQuickViewAvailable()) return;
  event.preventDefault();
  useUiStore.getState().openQuickView(slug);
}

/**
 * "Choose options" for products that need a size or finish before they can be added: opens the
 * quick view when the page has one, otherwise goes to the product page.
 */
export function ChooseOptionsLink({
  slug,
  productName,
  appearance = "button",
  variant = "primary",
  size = "sm",
  className,
}: ChooseOptionsLinkProps) {
  const href = routes.product(slug);

  if (appearance === "icon") {
    return (
      <Link
        href={href}
        aria-label={`${LABEL}: ${productName}`}
        onClick={(event) => handleOpen(event, slug)}
        className={cn(
          "inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-fg text-ground transition-[background-color] duration-base ease-standard hover:bg-fg/85",
          className,
        )}
      >
        <Plus {...ICON_PROPS} className="size-5" />
      </Link>
    );
  }

  return (
    <ButtonLink
      href={href}
      variant={variant}
      size={size}
      onClick={(event) => handleOpen(event, slug)}
      className={className}
    >
      {LABEL}
      <span className="sr-only">: {productName}</span>
    </ButtonLink>
  );
}
