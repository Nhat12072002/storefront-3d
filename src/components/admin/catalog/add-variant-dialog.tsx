"use client";

import { startTransition, useActionState, useId, useRef, useState, type FormEvent } from "react";

import { addVariantAction } from "@/actions/admin/catalog";
import { useFocusFirstProblem } from "@/components/account/dashboard/use-focus-first-problem";
import { FormNotice, formNoticeMessage } from "@/components/account/form-notice";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Swatch } from "@/components/ui/swatch";
import { cn } from "@/lib/utils";
import type { CatalogLimits } from "@/lib/validation/admin/catalog";
import type { AdminColorOption } from "@/server/admin";
import { IDLE_FORM_STATE, type FormState } from "@/types/action";

import { MoneyInput } from "./sheet-sections";
import { suggestSku } from "./sku";

const ADDED_FALLBACK_MESSAGE = "The variant is added.";

/** What the variant gets for the fields the role may not set: worded for the dialog, not as a refusal. */
function lockedFieldsNote(canSetPrice: boolean, canSetStock: boolean): string {
  if (!canSetPrice && !canSetStock) {
    return "It sells at the product's price and starts with none on the shelf: someone who manages prices and stock sets those.";
  }
  return canSetPrice
    ? "It starts with none on the shelf: someone who manages stock counts it."
    : "It sells at the product's price: someone who manages prices can give it its own.";
}

export interface AddVariantDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productId: string;
  productSlug: string;
  /** The catalogue's colours: a variant takes one of them, with its name and swatch. */
  colors: readonly AdminColorOption[];
  /** The colours the product already comes in, offered first. */
  ownColorKeys: readonly string[];
  limits: CatalogLimits;
  /** The role may set prices (products.price): without it the field is left out and the variant sells at the product's price. */
  canSetPrice: boolean;
  /** The role may set stock (products.stock): without it the field is left out and the variant starts with none on the shelf. */
  canSetStock: boolean;
  onAdded: (message: string) => void;
}

/**
 * Adds a variant to the product in a dialog: a colour of the catalogue, an optional finish and
 * size, a SKU (suggested from the slug, the colour and the finish until it is typed over), its own
 * price and its first units, those two only for a role that may set them. Remounted for every
 * opening, so each one starts clean.
 */
export function AddVariantDialog(props: AddVariantDialogProps) {
  const { open, onOpenChange, productId, productSlug, colors, ownColorKeys, limits, canSetPrice, canSetStock, onAdded } = props;
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const colorRef = useRef<HTMLSelectElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const [state, formAction, isPending] = useActionState<FormState, FormData>(async (previous, formData) => {
    const next = await addVariantAction(productId, previous, formData);
    if (next.status === "success") onAdded(next.message ?? ADDED_FALLBACK_MESSAGE);
    return next;
  }, IDLE_FORM_STATE);
  useFocusFirstProblem(formRef, state, noticeRef);

  const owned = new Set(ownColorKeys);
  const ownColors = colors.filter((color) => owned.has(color.key));
  const otherColors = colors.filter((color) => !owned.has(color.key));
  const [colorKey, setColorKey] = useState(ownColors[0]?.key ?? colors[0]?.key ?? "");
  const [finish, setFinish] = useState("");
  const [typedSku, setTypedSku] = useState<string | null>(null);
  const sku = typedSku ?? suggestSku([productSlug, colorKey, finish]);
  const swatch = colors.find((color) => color.key === colorKey);

  const errors = state.status === "error" ? state.fieldErrors : undefined;
  const fieldError = (name: string) => errors?.[name]?.[0];
  const notice = state.status === "error" ? formNoticeMessage(state) : undefined;

  // Submitting through a transition keeps what was typed after a refused attempt (no form reset).
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  };

  const colorOption = (color: AdminColorOption) => (
    <option key={color.key} value={color.key}>
      {color.name}
    </option>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next);
      }}
      title="Add a variant"
      description="A colour new to the product gets its 3D palette from the catalogue's swatch; its pictures follow once the renderer draws them."
      size="lg"
      initialFocusRef={colorRef}
      footer={
        <>
          <Button variant="secondary" disabled={isPending} isMagnetic={false} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form={formId} isLoading={isPending} isMagnetic={false}>
            Add variant
          </Button>
        </>
      }
    >
      <form id={formId} ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
        <Field label="Colour" error={fieldError("colorKey")} isRequired>
          <span className="flex items-center gap-3">
            {swatch ? <Swatch hex={swatch.hex} name={swatch.name} className="shrink-0" /> : null}
            <span className="min-w-0 flex-1">
              <Select ref={colorRef} name="colorKey" value={colorKey} onChange={(event) => setColorKey(event.target.value)}>
                {ownColors.length > 0 ? <optgroup label="Its colours">{ownColors.map(colorOption)}</optgroup> : null}
                <optgroup label="Other colours of the catalogue">{otherColors.map(colorOption)}</optgroup>
              </Select>
            </span>
          </span>
        </Field>
        <div className="grid gap-6 md:grid-cols-2">
          <Field label="Finish" hint="Such as Leather or Walnut." error={fieldError("finish")} isOptional>
            <Input
              name="finish"
              value={finish}
              onChange={(event) => setFinish(event.target.value)}
              maxLength={limits.finish}
              autoComplete="off"
            />
          </Field>
          <Field label="Size" error={fieldError("size")} isOptional>
            <Input name="size" maxLength={limits.size} autoComplete="off" />
          </Field>
        </div>
        <div className={cn("grid gap-6", canSetPrice && canSetStock ? "md:grid-cols-3" : "md:grid-cols-2")}>
          <Field label="SKU" error={fieldError("sku")} isRequired>
            <Input
              name="sku"
              value={sku}
              onChange={(event) => setTypedSku(event.target.value)}
              maxLength={limits.sku}
              autoComplete="off"
              spellCheck={false}
              className="type-figure uppercase"
            />
          </Field>
          {canSetPrice ? (
            <Field label="Price" hint="Empty: the product's price." error={fieldError("price")} isOptional>
              <MoneyInput name="price" defaultValue="" />
            </Field>
          ) : null}
          {canSetStock ? (
            <Field label="On the shelf" error={fieldError("stock")} isRequired>
              <Input name="stock" defaultValue="0" inputMode="numeric" autoComplete="off" className="type-figure" />
            </Field>
          ) : null}
        </div>
        {canSetPrice && canSetStock ? null : (
          <p className="text-caption text-fg-muted">{lockedFieldsNote(canSetPrice, canSetStock)}</p>
        )}
        {notice ? (
          <FormNotice ref={noticeRef} tone="error">
            {notice}
          </FormNotice>
        ) : null}
      </form>
    </Dialog>
  );
}
