"use client";

import { usePathname } from "next/navigation";

import { SheetRule } from "@/components/ui/sheet-rule";

import { ACCOUNT_FALLBACK_TRAIL, accountTrail } from "./account-nav-items";

export interface AccountSheetRuleProps {
  className?: string;
}

/**
 * The rule that opens every account page: "Home / Account / Orders" with the sheet's name on the
 * right. The account layout draws it once for all its pages, so it reads the page from the path.
 * Render it inside <Suspense> with AccountSheetRuleFallback: the order pages have a dynamic segment.
 */
export function AccountSheetRule({ className }: AccountSheetRuleProps) {
  const trail = accountTrail(usePathname());
  return <SheetRule items={trail.items} note={trail.note} className={className} />;
}

/** The same rule before the path is known: "Home / Account". */
export function AccountSheetRuleFallback({ className }: AccountSheetRuleProps) {
  return <SheetRule items={ACCOUNT_FALLBACK_TRAIL.items} note={ACCOUNT_FALLBACK_TRAIL.note} className={className} />;
}
