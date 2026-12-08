"use client";

import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import { Price } from "@/components/ui/price";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { toast } from "@/components/ui/toast-store";
import { routes } from "@/config/routes";

import { SpecimenRow } from "./specimen-row";

const SOTTO_ONE_CENTS = 44_900;
const SOTTO_BUD_CENTS = 22_900;
const SUBTOTAL_CENTS = SOTTO_ONE_CENTS + SOTTO_BUD_CENTS;

type Overlay = "dialog" | "drawer" | "sheet" | null;

const CART_LINES = [
  { name: "Sotto One", detail: "Graphite · Leather pads", cents: SOTTO_ONE_CENTS },
  { name: "Sotto Bud", detail: "Stone", cents: SOTTO_BUD_CENTS },
] as const;

function CartLines() {
  return (
    <ul className="flex flex-col divide-y divide-line">
      {CART_LINES.map((line) => (
        <li key={line.name} className="flex items-start justify-between gap-4 py-5 first:pt-0">
          <div className="flex flex-col gap-1">
            <p className="text-body font-medium">{line.name}</p>
            <p className="text-caption text-fg-muted">{line.detail}</p>
            <QuantityStepper label={`Quantity of ${line.name}`} className="mt-3" />
          </div>
          <Price amount={line.cents} size="sm" />
        </li>
      ))}
    </ul>
  );
}

function ToastButtons() {
  return (
    <>
      <Button
        variant="secondary"
        onClick={() =>
          toast({ title: "Removed Sotto Bud from your cart", action: { label: "Undo", onClick: () => toast({ title: "Sotto Bud is back in your cart" }) } })
        }
      >
        Show a toast
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          toast({
            tone: "success",
            title: "Added to cart",
            description: "Sotto One, Graphite",
            action: { label: "View cart", href: routes.cart() },
          })
        }
      >
        Show a success toast
      </Button>
      <Button
        variant="secondary"
        onClick={() => toast({ tone: "error", title: "The cart could not be updated", description: "Check your connection and try again." })}
      >
        Show an error toast
      </Button>
    </>
  );
}

/** Dialog, drawer, bottom sheet and toasts, each opened from a real button. */
export function OverlaysDemo() {
  const [overlay, setOverlay] = useState<Overlay>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const setOpen = (target: Exclude<Overlay, null>) => (open: boolean) => setOverlay(open ? target : null);

  return (
    <>
      <SpecimenRow label="Overlays">
        <Button variant="secondary" onClick={() => setOverlay("dialog")}>
          Open dialog
        </Button>
        <Button variant="secondary" onClick={() => setOverlay("drawer")}>
          Open cart drawer
        </Button>
        <Button variant="secondary" onClick={() => setOverlay("sheet")}>
          Open filter sheet
        </Button>
      </SpecimenRow>
      <SpecimenRow label="Toasts · aria-live">
        <ToastButtons />
      </SpecimenRow>

      <Dialog
        open={overlay === "dialog"}
        onOpenChange={setOpen("dialog")}
        title="Remove Sotto One?"
        description="It leaves your cart. Your saved colour and pads stay in your wishlist."
        initialFocusRef={keepRef}
        footer={
          <>
            <Button ref={keepRef} variant="secondary" onClick={() => setOverlay(null)}>
              Keep it
            </Button>
            <Button onClick={() => setOverlay(null)}>Remove</Button>
          </>
        }
      />
      <Drawer
        open={overlay === "drawer"}
        onOpenChange={setOpen("drawer")}
        title="Your cart"
        description="2 items"
        footer={
          <div className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between">
              <span className="text-small text-fg-muted">Subtotal</span>
              <Price amount={SUBTOTAL_CENTS} size="lg" />
            </div>
            <Button size="lg" className="w-full" onClick={() => setOverlay(null)}>
              Go to checkout
            </Button>
          </div>
        }
      >
        <CartLines />
      </Drawer>
      <Drawer open={overlay === "sheet"} onOpenChange={setOpen("sheet")} title="Filters" side="bottom">
        <div className="flex flex-col gap-2">
          <Checkbox name="filter-wireless" label="Wireless" defaultChecked />
          <Checkbox name="filter-anc" label="Noise cancelling" />
          <Checkbox name="filter-open" label="Open-back" />
        </div>
      </Drawer>
    </>
  );
}
