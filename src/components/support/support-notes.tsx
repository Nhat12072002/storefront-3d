import { TextLink } from "@/components/ui/text-link";
import type { SupportNote } from "@/content/support";
import { cn, padFigure } from "@/lib/utils";

export interface SupportNotesProps {
  /** Id of the list's title, unique per page: hidden pages stay in the document (Activity). */
  titleId: string;
  title?: string;
  notes: readonly SupportNote[];
  className?: string;
}

/**
 * Numbered notes beside a form, like the notes on a drawing: "01 — The order number", a sentence,
 * and where to go next when there is somewhere to go.
 */
export function SupportNotes({ titleId, title = "Notes", notes, className }: SupportNotesProps) {
  return (
    <aside aria-labelledby={titleId} className={cn("flex flex-col", className)}>
      <h2 id={titleId} className="pb-3 type-label text-fg-muted">
        {title}
      </h2>
      <ol>
        {notes.map((note, index) => (
          <li key={note.title} className="flex flex-col gap-2 border-t border-line pt-4 pb-6">
            <h3 className="type-label text-fg-muted">
              <span className="type-figure text-fg">{padFigure(index + 1)}</span>{" "}
              <span aria-hidden="true">— </span>
              {note.title}
            </h3>
            <p className="max-w-[40ch] text-small text-fg-muted">{note.body}</p>
            {note.link ? (
              <TextLink href={note.link.href} variant="standalone" className="self-start">
                {note.link.label}
              </TextLink>
            ) : null}
          </li>
        ))}
      </ol>
    </aside>
  );
}
