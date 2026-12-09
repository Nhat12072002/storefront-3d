import { Wordmark } from "@/components/ui/wordmark";
import { STORE } from "@/config/store";
import { formatDocumentDate } from "@/content/facts";
import type { PolicyMeta } from "@/content/policies";

export interface PolicyTitleBlockProps {
  meta: PolicyMeta;
  /** "01 / 04": the sheet's place among the policies. */
  sheet: string;
}

/**
 * The title block that closes an engineering drawing, closing the policy sheet: the wordmark, then
 * what the document is, its place in the set, when it last changed and where to ask about it.
 */
export function PolicyTitleBlock({ meta, sheet }: PolicyTitleBlockProps) {
  const rows = [
    { term: "Document", value: meta.documentTitle },
    { term: "Sheet", value: sheet },
    { term: "Updated", value: <time dateTime={meta.lastUpdated}>{formatDocumentDate(meta.lastUpdated)}</time> },
    { term: "Studio", value: `${STORE.studio.district}, ${STORE.studio.city}` },
    {
      term: "Questions",
      value: (
        <a
          href={`mailto:${STORE.supportEmail}`}
          className="-my-3 inline-flex min-h-11 items-center normal-case underline decoration-current/35 underline-offset-[0.22em] transition-[text-decoration-color] duration-base hover:decoration-current"
        >
          {STORE.supportEmail}
        </a>
      ),
    },
    { term: "Status", value: "Demo store" },
  ];

  return (
    <div className="grid border border-line-strong md:grid-cols-[1fr_2fr]">
      <div className="flex items-end border-b border-line-strong p-5 md:border-r md:border-b-0 md:p-6">
        <Wordmark isAssembling={false} className="text-title" />
      </div>
      {/* Cells draw their bottom and left rules; the clipped negative margins hide the outer ones. */}
      <div className="overflow-hidden">
        <dl className="-mb-px -ml-px grid grid-cols-2 lg:grid-cols-3">
          {rows.map((row) => (
            <div key={row.term} className="min-w-0 border-b border-l border-line p-4 md:p-5">
              <dt className="type-label text-fg-muted">{row.term}</dt>
              <dd className="mt-2 type-label type-figure wrap-anywhere text-fg">{row.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
