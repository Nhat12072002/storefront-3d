"use client";

import { useCallback, useRef, type ComponentPropsWithRef, type MouseEvent, type ReactNode, type Ref } from "react";

import { useMagnetic } from "@/components/motion/use-magnetic";
import {
  BUTTON_ICON_END_CLASSES,
  BUTTON_LABEL_CLASSES,
  buttonStyles,
  type ButtonSize,
  type ButtonVariant,
} from "@/components/ui/button-styles";
import { Spinner } from "@/components/ui/spinner";

export interface ButtonProps extends Omit<ComponentPropsWithRef<"button">, "children"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Leading icon (lucide, `ICON_PROPS`). Replaced by a spinner while loading. */
  iconStart?: ReactNode;
  /** Trailing icon; an arrow nudges forward on hover. */
  iconEnd?: ReactNode;
  /** Pending state: shows a spinner, sets aria-busy and ignores clicks while keeping focus. */
  isLoading?: boolean;
  /** Primary buttons drift toward the pointer. Turn it off in dense UI (tables, steppers). */
  isMagnetic?: boolean;
  children: ReactNode;
}

/** Hands the button element to the caller's ref as well as to the magnetic hook. */
function assignRef<T>(ref: Ref<T> | undefined, node: T | null): void {
  if (typeof ref === "function") ref(node);
  else if (ref) ref.current = node;
}

/**
 * The button of the system: verb + object labels ("Add to cart"), sentence case. Defaults to
 * `type="button"` so it never submits a form by accident; pass `type="submit"` in forms.
 */
export function Button({
  variant = "primary",
  size = "md",
  iconStart,
  iconEnd,
  isLoading = false,
  isMagnetic = true,
  className,
  type = "button",
  onClick,
  ref,
  children,
  ...props
}: ButtonProps) {
  const ownRef = useRef<HTMLButtonElement>(null);
  const setRefs = useCallback(
    (node: HTMLButtonElement | null) => {
      ownRef.current = node;
      assignRef(ref, node);
    },
    [ref],
  );
  useMagnetic(ownRef, { isEnabled: variant === "primary" && isMagnetic && !isLoading && !props.disabled });

  // aria-disabled (not disabled) keeps keyboard focus on the button while the work runs.
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (isLoading) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };

  const leading = isLoading ? <Spinner /> : iconStart;

  return (
    <button
      ref={setRefs}
      type={type}
      aria-busy={isLoading || undefined}
      aria-disabled={isLoading || undefined}
      className={buttonStyles({ variant, size, className })}
      onClick={handleClick}
      {...props}
    >
      <span className={BUTTON_LABEL_CLASSES}>
        {leading ? <span className="inline-flex shrink-0">{leading}</span> : null}
        <span>{children}</span>
        {iconEnd ? <span className={BUTTON_ICON_END_CLASSES}>{iconEnd}</span> : null}
      </span>
    </button>
  );
}
