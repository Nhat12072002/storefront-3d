"use client";

import type { ReactNode } from "react";

import type { MegaMenuId } from "@/config/navigation";

import { BrandsPanel } from "./mega-brands-panel";
import { CollectionsPanel } from "./mega-collections-panel";
import { ShopPanel } from "./mega-shop-panel";
import type { NavigationData } from "./navigation-types";
import { useShellStore } from "./shell-store";
import { menuPanelId, menuTriggerId } from "./use-mega-menu";

const PANEL_IDS: readonly MegaMenuId[] = ["shop", "collections", "brands"];

function panelContent(id: MegaMenuId, navigation: NavigationData, isDeferred: boolean): ReactNode {
  switch (id) {
    case "shop":
      return <ShopPanel categories={navigation.categories} isDeferred={isDeferred} />;
    case "collections":
      return <CollectionsPanel collections={navigation.collections} isDeferred={isDeferred} />;
    case "brands":
      return <BrandsPanel brands={navigation.brands} isDeferred={isDeferred} />;
  }
}

/**
 * The three panels of the mega menu (desktop). A panel uncovers downward from the header's edge;
 * switching between panels swaps them at once so the menu never flickers shut. Closed panels stay in
 * the DOM (inert) so opening one is instant; their pictures wait for the first sign of intent.
 */
export function MegaMenu({ navigation }: { navigation: NavigationData }) {
  const openMenu = useShellStore((state) => state.openMenu);
  const isSwitching = useShellStore((state) => state.isSwitching);
  const hasMenuIntent = useShellStore((state) => state.hasMenuIntent);

  return (
    <div className="absolute inset-x-0 top-full max-lg:hidden">
      {PANEL_IDS.map((id) => {
        const isOpen = openMenu === id;
        return (
          <div
            key={id}
            id={menuPanelId(id)}
            role="region"
            aria-labelledby={menuTriggerId(id)}
            inert={!isOpen}
            data-open={isOpen}
            data-switching={isSwitching}
            className="group/panel invisible absolute inset-x-0 top-0 ground-stone border-b border-line [clip-path:inset(0_0_100%_0)] transition-[clip-path,visibility] transition-discrete duration-slow ease-in-out data-[open=true]:visible data-[open=true]:[clip-path:inset(0)] data-[switching=true]:transition-none"
          >
            <div className="mx-auto w-full max-w-page px-margin py-10 opacity-0 transition-opacity delay-100 duration-slow ease-out group-data-[open=true]/panel:opacity-100">
              {panelContent(id, navigation, !hasMenuIntent)}
            </div>
          </div>
        );
      })}
    </div>
  );
}
