"use client";

import type { PlatterSpeed } from "@/components/three/turn/platter-spin";
import { SegmentedControl, type SegmentedOption } from "@/components/ui/segmented-control";

import { TURN_COPY } from "./turn-config";

/** The label shows the figure; the name adds the unit, so "33⅓ rpm" still contains what is seen. */
const OPTIONS: readonly SegmentedOption<PlatterSpeed>[] = [
  { value: "stop", label: "Stop" },
  { value: "33", label: "33⅓", name: "33⅓ rpm" },
  { value: "45", label: "45", name: "45 rpm" },
];

interface PlatterControlProps {
  speed: PlatterSpeed;
  onChange: (speed: PlatterSpeed) => void;
  className?: string;
}

/**
 * The platter's speed, while the live view runs: Stop, 33⅓ or 45 rpm. It is the pause control of
 * the one thing on the stage that moves by itself, so it is shown whenever the platter can spin.
 */
export function PlatterControl({ speed, onChange, className }: PlatterControlProps) {
  return (
    <SegmentedControl
      legend={TURN_COPY.platterLegend}
      legendClassName="max-md:sr-only"
      options={OPTIONS}
      value={speed}
      onChange={onChange}
      className={className}
    />
  );
}
