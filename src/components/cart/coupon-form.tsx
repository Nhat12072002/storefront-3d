"use client";

import { X } from "lucide-react";
import { useState, useTransition } from "react";

import { applyCouponAction, removeCouponAction } from "@/actions/cart";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { announce, toast } from "@/components/ui/toast-store";
import { useCartStore } from "@/stores/cart-store";
import type { AppliedCouponDTO } from "@/types/cart";

/**
 * A discount code: a field and "Apply" while none is applied, then the code as a chip that can be
 * taken off. The server checks the code; its answer replaces the cart mirror, or its message
 * shows under the field.
 */
export function CouponForm({ coupon }: { coupon: AppliedCouponDTO | null }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const setCart = useCartStore((state) => state.setCart);

  if (coupon) {
    const remove = () =>
      startTransition(async () => {
        const result = await removeCouponAction();
        if (!result.ok) {
          toast({ tone: "error", title: "Could not remove the code", description: result.error.message });
          return;
        }
        setCart(result.data);
        announce(`Code ${coupon.code} removed.`);
      });
    return (
      <div className="flex min-h-11 items-center gap-3 border border-line-strong pl-3.5">
        <span className="type-label">{coupon.code}</span>
        <span className="flex-1 truncate text-small text-fg-muted">
          {coupon.description ?? (coupon.isFreeShipping ? "Free shipping" : "Applied")}
        </span>
        <button
          type="button"
          onClick={remove}
          disabled={isPending}
          aria-label={`Remove code ${coupon.code}`}
          className="inline-flex size-11 items-center justify-center transition-colors duration-fast hover:bg-fg/8 disabled:opacity-50"
        >
          <X {...ICON_PROPS} className="size-4" />
        </button>
      </div>
    );
  }

  const apply = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const entered = code.trim();
    if (!entered) return;
    startTransition(async () => {
      const result = await applyCouponAction({ code: entered });
      if (!result.ok) {
        setError(result.error.fieldErrors?.code?.[0] ?? result.error.message);
        return;
      }
      setCart(result.data);
      setCode("");
      setError(null);
      announce(`Code ${entered.toUpperCase()} applied.`);
    });
  };

  return (
    <form onSubmit={apply} className="flex items-end gap-2" noValidate>
      <Field label="Discount code" error={error} className="flex-1">
        <Input
          name="code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="WELCOME10"
        />
      </Field>
      <Button type="submit" variant="secondary" disabled={isPending || code.trim() === ""}>
        Apply
      </Button>
    </form>
  );
}
