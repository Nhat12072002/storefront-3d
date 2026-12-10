"use client";

import { AlertCircle, AlertTriangle, Check, Search, ShoppingBag } from "lucide-react";
import { useId } from "react";

import { ProductCard } from "@/components/commerce/product-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Radio } from "@/components/ui/radio";
import { SectionLabel } from "@/components/ui/section-label";
import { Switch } from "@/components/ui/switch";
import { Swatch } from "@/components/ui/swatch";
import { Wordmark } from "@/components/ui/wordmark";
import { STORE } from "@/config/store";
import { TYPE_STEP_NAMES, type Appearance, type TypeStep } from "@/domain/appearance";
import type { ProductCardDTO } from "@/types/catalog";

import { ScopedAppearance } from "./scoped-appearance";

/** The steps shown in the ramp, largest first, each with the class that sets it. */
const RAMP: ReadonlyArray<{ step: TypeStep; className: string; sample: string }> = [
  { step: "display", className: "text-display", sample: "Aa" },
  { step: "headline", className: "text-headline", sample: "Sound" },
  { step: "title", className: "text-title", sample: "Measured sound" },
  { step: "body", className: "text-body", sample: "Speakers tuned in the room they play in." },
  { step: "small", className: "text-small", sample: "Ships in 2 to 4 days." },
];

export interface LivePreviewProps {
  appearance: Appearance;
  /** Real product cards from the catalog, so the cut-outs are judged on the real tiles. */
  products: readonly ProductCardDTO[];
}

/**
 * A slice of the store drawn with the working appearance: the bands, a header, a hero, the type
 * ramp, real product cards, form controls, status messages and the accent section, all built from
 * the store's own components. It is a picture of the store, so it is inert: nothing in it can be
 * focused or pressed, and screen readers skip it (the contrast report says what it shows).
 */
export function LivePreview({ appearance, products }: LivePreviewProps) {
  const radioName = useId();
  return (
    <ScopedAppearance appearance={appearance} inert className="overflow-hidden rounded-sm border border-line-strong text-fg">
      <p className="ground-ink px-4 py-2 text-center type-label">Free shipping over $150 · 30-day returns</p>

      <div className="flex h-14 items-center justify-between gap-4 border-b border-line px-4">
        <Wordmark isAssembling={false} className="text-body" />
        <span className="hidden gap-4 text-small sm:flex">
          <span>Shop</span>
          <span>Brands</span>
          <span className="text-fg-muted">Journal</span>
        </span>
        <span className="flex items-center gap-3">
          <Search {...ICON_PROPS} className="size-5" />
          <ShoppingBag {...ICON_PROPS} className="size-5" />
        </span>
      </div>

      <div className="flex flex-col gap-5 px-4 pt-7 pb-8">
        <SectionLabel index={1} title="Studio monitors" />
        <p className="text-title">Measured sound.</p>
        <p className="max-w-[40ch] text-body text-fg-muted">
          Speakers, headphones and turntables from {STORE.name}, chosen by ear and drawn to the millimetre.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button isMagnetic={false} size="sm">
            Shop speakers
          </Button>
          <Button isMagnetic={false} size="sm" variant="secondary">
            Compare
          </Button>
          <Button isMagnetic={false} size="sm" variant="ghost">
            Journal
          </Button>
        </div>
      </div>

      <div className="flex flex-col border-t border-line px-4 py-5">
        {RAMP.map(({ step, className, sample }) => (
          <p key={step} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-baseline gap-3 border-b border-line py-2 last:border-b-0">
            <span className="type-label text-fg-muted normal-case">{TYPE_STEP_NAMES[step]}</span>
            <span className={`${className} truncate`}>{sample}</span>
          </p>
        ))}
      </div>

      {products.length > 0 ? (
        <div className="grid grid-cols-2 gap-x-3 gap-y-6 border-t border-line px-4 pt-5 pb-7">
          {products.slice(0, 2).map((product, index) => (
            <ProductCard key={product.id} product={product} index={index} sizes="14rem" headingLevel="h4" />
          ))}
        </div>
      ) : null}

      <div className="grid gap-5 border-t border-line px-4 py-6 ground-surface">
        <Field label="Email" hint="We send the receipt here.">
          <Input type="email" placeholder="you@example.com" readOnly />
        </Field>
        <div className="flex flex-wrap items-center gap-x-6">
          <Radio name={radioName} label="Walnut" defaultChecked />
          <Radio name={radioName} label="Black" />
          <Switch label="Gift wrap" defaultChecked />
        </div>
        <div className="flex items-center gap-2">
          <Swatch hex="#5a3d2b" name="Walnut" isSelected />
          <Swatch hex="#1d1d1b" name="Black" />
          <Swatch hex="#e9e6df" name="White" />
          <span className="ml-auto flex gap-2">
            <Badge tone="accent">New</Badge>
            <Badge tone="strong">−15%</Badge>
          </span>
        </div>
        <ul className="flex flex-col gap-1.5 text-small">
          <li className="flex items-center gap-2 text-success">
            <Check {...ICON_PROPS} className="size-4" /> In stock, ships tomorrow.
          </li>
          <li className="flex items-center gap-2 text-warning">
            <AlertTriangle {...ICON_PROPS} className="size-4" /> Only 2 left.
          </li>
          <li className="flex items-center gap-2 text-error">
            <AlertCircle {...ICON_PROPS} className="size-4" /> Enter a valid postcode.
          </li>
        </ul>
      </div>

      <div className="flex flex-col gap-4 ground-ink px-4 py-7">
        <p className="type-label text-fg-muted">Newsletter</p>
        <p className="text-title">Listen first.</p>
        <div className="flex gap-2">
          <Input type="email" placeholder="Email address" aria-label="Email address" readOnly className="min-w-0" />
          <Button isMagnetic={false} size="sm">
            Subscribe
          </Button>
        </div>
        <p className="flex items-center gap-2 text-small text-success">
          <Check {...ICON_PROPS} className="size-4" /> You are on the list.
        </p>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4 ground-blueprint px-4 py-7">
        <p className="max-w-[16ch] text-title-sm">Hear it in the studio before you buy.</p>
        <Button isMagnetic={false} size="sm">
          Book a listening
        </Button>
      </div>
    </ScopedAppearance>
  );
}
