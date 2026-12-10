import type { ReactNode } from "react";

import type { EffectKind } from "@/domain/seasons";
import { cn } from "@/lib/utils";

/*
 * Each effect as a small line drawing, in the strokes the store's canvas draws (effect-engine.ts):
 * the admin's tiles and summaries name an effect by its picture as well as its word.
 */

const TAU = Math.PI * 2;

function point(x: number, y: number): string {
  return `${x.toFixed(2)} ${y.toFixed(2)}`;
}

/** Six spokes with branches, as the engine's larger flakes. */
const FLAKE = (() => {
  const parts: string[] = [];
  for (let spoke = 0; spoke < 6; spoke++) {
    const angle = (spoke * Math.PI) / 3 - Math.PI / 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    parts.push(`M12 12L${point(12 + cos * 9, 12 + sin * 9)}`);
    const bx = 12 + cos * 5.4;
    const by = 12 + sin * 5.4;
    for (const side of [-1, 1]) {
      const branch = angle + side * 0.75;
      parts.push(`M${point(bx, by)}L${point(bx + Math.cos(branch) * 3, by + Math.sin(branch) * 3)}`);
    }
  }
  return parts.join("");
})();

/** Five petals round a ring, with stamens. */
const BLOSSOM = (() => {
  const parts: string[] = [];
  for (let index = 0; index < 5; index++) {
    const angle = (index * TAU) / 5;
    const at = (x: number, y: number) => point(12 + x * Math.cos(angle) - y * Math.sin(angle), 12 + x * Math.sin(angle) + y * Math.cos(angle));
    parts.push(`M${at(0, 0)}C${at(-4.1, -2.3)} ${at(-4.3, -8.6)} ${at(0, -9)}C${at(4.3, -8.6)} ${at(4.1, -2.3)} ${at(0, 0)}`);
  }
  return parts.join("");
})();

const GLYPHS: Record<EffectKind, ReactNode> = {
  snow: <path d={FLAKE} />,
  blossoms: (
    <>
      <path d={BLOSSOM} />
      <circle cx="12" cy="12" r="1.3" />
    </>
  ),
  lanterns: (
    <>
      <path d="M12 1v3.2M10 4.2h4v1.3h-4zM10 18.5h4v1.3h-4zM12 19.8v3M11.2 19.8l-.6 2.6M12.8 19.8l.6 2.6M12 5.5v13" />
      <ellipse cx="12" cy="12" rx="6.8" ry="6.5" />
      <ellipse cx="12" cy="12" rx="3.3" ry="6.5" />
    </>
  ),
  confetti: (
    <>
      <path d="M3.5 6.5l4.5 1.6M14.6 3.4l1.6 4.4M5.2 17.6l3.6-2.6M16.6 15.2l3.4 3.4M9.6 11.4l1.4-1.6 1.4 1.6 1.4-1.6 1.4 1.6" />
      <circle cx="19.2" cy="10" r="1.5" />
      <circle cx="11" cy="19.6" r="1.2" />
    </>
  ),
  hearts: <path d="M12 20.2C3.4 14.6 3.8 6.4 8.4 5.6c1.6-.3 2.8.5 3.6 2.1.8-1.6 2-2.4 3.6-2.1 4.6.8 5 9-3.6 14.6z" />,
  bats: (
    <path d="M12 9.6c-.7 0-1 1.1-1 2.4s.3 2.4 1 2.4 1-1.1 1-2.4-.3-2.4-1-2.4zM11.3 10.4l-.5-1.8.9 1M12.7 10.4l.5-1.8-.9 1M11 11.4L7 8.4 1.8 9.6c1.4.9 2.2 2.3 2.2 4 1.3-.9 2.6-.8 3.6.4.8-1 1.9-1.2 3.4-.8M13 11.4l4-3 5.2 1.2c-1.4.9-2.2 2.3-2.2 4-1.3-.9-2.6-.8-3.6.4-.8-1-1.9-1.2-3.4-.8" />
  ),
  tags: (
    <>
      <path d="M2.5 8h12.2l4.8 4-4.8 4H2.5zM19.5 12c1.6-1.4 2.4-.2 2 1.6M6 14.6l3.4-5.2" />
      <circle cx="14.6" cy="12" r="1" />
      <circle cx="6.2" cy="10.2" r=".8" />
      <circle cx="9.2" cy="13.8" r=".8" />
    </>
  ),
  none: <rect x="4" y="4" width="16" height="16" strokeDasharray="2 2.4" />,
};

export interface EffectGlyphProps {
  kind: EffectKind;
  className?: string;
}

export function EffectGlyph({ kind, className }: EffectGlyphProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={cn("size-6 shrink-0 overflow-visible [&_*]:[vector-effect:non-scaling-stroke]", className)}
    >
      {GLYPHS[kind]}
    </svg>
  );
}
