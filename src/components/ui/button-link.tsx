"use client";

import Link from "next/link";
import { useRef, type ComponentProps, type ReactNode } from "react";

import { useMagnetic } from "@/components/motion/use-magnetic";
import {
  BUTTON_ICON_END_CLASSES,
  BUTTON_LABEL_CLASSES,
  buttonStyles,
  type ButtonSize,
  type ButtonVariant,
} from "@/components/ui/button-styles";

export interface ButtonLinkProps extends Omit<ComponentProps<typeof Link>, "ref" | "children"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconStart?: ReactNode;
  iconEnd?: ReactNode;
  isMagnetic?: boolean;
  children: ReactNode;
}

/**
 * A link that looks like a button: for navigation ("Shop headphones"), never for actions. Build
 * `href` with routes.*. Same variants, sizes and magnetic drift as Button.
 */
export function ButtonLink({
  variant = "primary",
  size = "md",
  iconStart,
  iconEnd,
  isMagnetic = true,
  className,
  children,
  ...props
}: ButtonLinkProps) {
  const ref = useRef<HTMLAnchorElement>(null);
  useMagnetic(ref, { isEnabled: variant === "primary" && isMagnetic });

  return (
    <Link ref={ref} className={buttonStyles({ variant, size, className })} {...props}>
      <span className={BUTTON_LABEL_CLASSES}>
        {iconStart ? <span className="inline-flex shrink-0">{iconStart}</span> : null}
        <span>{children}</span>
        {iconEnd ? <span className={BUTTON_ICON_END_CLASSES}>{iconEnd}</span> : null}
      </span>
    </Link>
  );
}
