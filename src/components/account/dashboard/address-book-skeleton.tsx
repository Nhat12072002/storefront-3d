import { Skeleton } from "@/components/ui/skeleton";
import { VisuallyHidden } from "@/components/ui/visually-hidden";

import { AccountHeading } from "./account-heading";

const SKELETON_CARDS = 2;

/** The heading in place and two plates in the shape of addresses while the book streams in. */
export function AddressBookSkeleton() {
  return (
    <>
      <AccountHeading title="Addresses" />
      <div role="status" className="mt-10 grid gap-gutter md:mt-14 md:grid-cols-2">
        <VisuallyHidden>Loading your addresses</VisuallyHidden>
        {Array.from({ length: SKELETON_CARDS }, (_, index) => (
          <div key={index} className="flex flex-col gap-3 rounded-xs ground-surface p-6 md:p-8">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-4 h-5 w-40" />
            <Skeleton className="h-5 w-52" />
            <Skeleton className="h-5 w-32" />
            <Skeleton className="mt-6 h-11 w-full" />
          </div>
        ))}
      </div>
    </>
  );
}
