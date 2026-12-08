"use client";

import dynamic from "next/dynamic";

const CalibrationScene = dynamic(() => import("./calibration-scene").then((module) => module.CalibrationScene), { ssr: false });

/** Browser-only mount point of the colour calibration board. */
export function CalibrationClient() {
  return <CalibrationScene />;
}
