import type { ReactNode } from "react";

/** One row of the specimen: a mono caption on the left, the samples on the right. */
export function SpecimenRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-4 border-t border-line py-8 md:grid-cols-[12rem_1fr] md:gap-gutter lg:grid-cols-[16rem_1fr]">
      <p className="type-label text-fg-muted">{label}</p>
      <div className="flex min-w-0 flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}
