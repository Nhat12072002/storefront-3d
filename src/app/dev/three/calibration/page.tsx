import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CalibrationClient } from "@/components/three/dev/calibration-client";

export const metadata: Metadata = {
  title: "3D colour calibration",
  robots: { index: false, follow: false },
};

/**
 * Development-only board of swatch tiles used to tune the studio lighting (see docs/3D-ASSETS.md).
 * It renders inside the dev layout's <main>.
 */
export default function CalibrationPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="bg-stone p-0">
      <CalibrationClient />
    </div>
  );
}
