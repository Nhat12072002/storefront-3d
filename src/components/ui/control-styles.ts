/**
 * Shared look of text controls (Input, Textarea, Select): a surface-filled box whose bottom rule
 * carries the control contrast (3:1 or more on stone and surface, `--color-control`). Hover darkens
 * the rule, focus adds the blueprint ring, an error turns the rule to the error tone. Chrome's
 * autofill tint is painted over with the field colour. An outlined appearance swaps the fill for
 * side rules of the control tone (`--field-fill`, `--field-edge`); the bottom rule stays as it is.
 */
export const FIELD_CONTROL_CLASSES =
  "block w-full rounded-field border border-control/(--field-edge) border-b-control bg-field/(--field-fill) px-4 text-body text-fg placeholder:text-fg-muted transition-[border-color,background-color] duration-base ease-standard hover:border-b-fg focus-visible:outline-offset-2 aria-invalid:border-b-error disabled:cursor-not-allowed disabled:opacity-50 autofill:shadow-[inset_0_0_0_100vmax_var(--color-field)] autofill:[-webkit-text-fill-color:var(--color-fg)]";

/** Single-line controls share the 52 px height of the medium button, so they line up in a row. */
export const FIELD_CONTROL_HEIGHT = "h-13";
