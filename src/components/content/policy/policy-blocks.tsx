import { TextLink } from "@/components/ui/text-link";
import type { PolicyBlock } from "@/content/policies";
import { padFigure } from "@/lib/utils";

type BlockOf<TKind extends PolicyBlock["kind"]> = Extract<PolicyBlock, { kind: TKind }>;

function ListBlock({ block }: { block: BlockOf<"list"> }) {
  if (block.style === "steps") {
    return (
      <ol className="flex flex-col border-t border-line">
        {block.items.map((item, index) => (
          <li key={item} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 border-b border-line py-4">
            <span className="type-figure pt-0.5 text-small text-accent">{padFigure(index + 1)}</span>
            <span className="text-body text-fg">{item}</span>
          </li>
        ))}
      </ol>
    );
  }
  if (block.style === "columns") {
    return (
      <ul className="grid grid-cols-2 gap-x-gutter border-t border-line sm:grid-cols-3">
        {block.items.map((item) => (
          <li key={item} className="border-b border-line py-3 text-small text-fg">
            {item}
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {block.items.map((item) => (
        <li key={item} className="flex gap-4 text-body text-fg-muted">
          <span aria-hidden="true" className="mt-[0.8em] h-px w-3 shrink-0 bg-accent-line" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * A comparison table. From md it is a real table; on phones every row stacks into a small spec
 * sheet, each value labelled with its column (the header row stays for screen readers).
 */
function TableBlock({ block }: { block: BlockOf<"table"> }) {
  if (block.rows.length === 0) return null;
  return (
    <table className="w-full border-b border-line text-left text-small">
      <caption className="sr-only">{block.caption}</caption>
      <thead className="max-md:sr-only">
        <tr className="border-b border-line-strong">
          {block.columns.map((column) => (
            <th key={column} scope="col" className="py-3 pr-4 align-bottom type-label font-normal text-fg-muted">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {block.rows.map((row) => (
          <tr key={row.join("|")} className="block border-t border-line py-4 first:border-t-0 md:table-row md:py-0">
            {row.map((cell, index) =>
              index === 0 ? (
                <th key={index} scope="row" className="block pb-2 text-left text-title-sm font-light md:table-cell md:py-5 md:pr-6 md:align-baseline">
                  {cell}
                </th>
              ) : (
                <td
                  key={index}
                  data-label={block.columns[index]}
                  className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 py-1.5 type-figure text-fg before:type-label before:pt-0.5 before:text-fg-muted before:content-[attr(data-label)] md:table-cell md:py-5 md:pr-4 md:align-baseline md:before:content-none"
                >
                  {cell}
                </td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function LinksBlock({ block }: { block: BlockOf<"links"> }) {
  return (
    <ul className="flex flex-wrap gap-x-8 gap-y-1">
      {block.links.map((link) => (
        <li key={link.href}>
          <TextLink href={link.href} variant="standalone">
            {link.label}
          </TextLink>
        </li>
      ))}
    </ul>
  );
}

function NoteBlock({ block }: { block: BlockOf<"note"> }) {
  return (
    <div className="flex flex-col gap-2 border-l-2 border-accent-line py-1 pl-5">
      <p className="type-label text-accent">{block.label}</p>
      <p className="max-w-[60ch] text-body text-fg">{block.text}</p>
    </div>
  );
}

/** The body of one policy section: paragraphs, lists, a table, links and notes, in order. */
export function PolicyBlocks({ blocks }: { blocks: readonly PolicyBlock[] }) {
  return (
    <div className="flex flex-col gap-6">
      {blocks.map((block, index) => {
        switch (block.kind) {
          case "paragraph":
            return (
              <p key={index} className="max-w-[62ch] text-body text-fg-muted">
                {block.text}
              </p>
            );
          case "list":
            return <ListBlock key={index} block={block} />;
          case "table":
            return <TableBlock key={index} block={block} />;
          case "links":
            return <LinksBlock key={index} block={block} />;
          case "note":
            return <NoteBlock key={index} block={block} />;
        }
      })}
    </div>
  );
}
