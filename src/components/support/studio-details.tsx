import { SpecList } from "@/components/ui/spec-list";
import { STORE } from "@/config/store";
import { cn } from "@/lib/utils";

/**
 * Where the studio is, when it is open and where to write, as rows of a spec sheet. The email address
 * is a mailto link with a full-height touch target.
 */
export function StudioDetails({ className }: { className?: string }) {
  return (
    <SpecList
      className={cn("border-b border-line", className)}
      items={[
        { term: "Studio", value: `${STORE.studio.district}, ${STORE.studio.city}` },
        { term: "Hours", value: STORE.studio.hours },
        {
          term: "Email",
          value: (
            <a
              href={`mailto:${STORE.supportEmail}`}
              className="-my-3 inline-flex min-h-11 items-center text-accent underline decoration-current/35 underline-offset-[0.22em] transition-[text-decoration-color] duration-base hover:decoration-current"
            >
              {STORE.supportEmail}
            </a>
          ),
        },
      ]}
    />
  );
}
