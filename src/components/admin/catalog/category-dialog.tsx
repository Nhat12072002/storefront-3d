"use client";

import { startTransition, useActionState, useId, useRef, useState, type FormEvent } from "react";

import { saveCategoryAction } from "@/actions/admin/catalog";
import { useFocusFirstProblem } from "@/components/account/dashboard/use-focus-first-problem";
import { FormNotice, formNoticeMessage } from "@/components/account/form-notice";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { routes } from "@/config/routes";
import { slugify } from "@/lib/utils";
import type { CatalogLimits } from "@/lib/validation/admin/catalog";
import type { AdminCategoryRow, AdminOption } from "@/server/admin";
import { IDLE_FORM_STATE, type FormState } from "@/types/action";

const SAVED_FALLBACK_MESSAGE = "The category is saved.";

export interface CategoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The category to change, or null to add one. */
  category: AdminCategoryRow | null;
  /** Where it may sit: every category outside its own branch (parentChoices). */
  parentOptions: readonly AdminOption[];
  /** The sort order a new category starts with: last in the menu. */
  nextPosition: number;
  /** CATALOG_LIMITS, passed from the server so the browser does not load the schemas. */
  limits: CatalogLimits;
  onSaved: (message: string) => void;
}

function slugHint(category: AdminCategoryRow | null, slug: string): string {
  const page = routes.category(slug || "…");
  if (!category) return `Its page will be ${page}. Suggested from the name until you change it.`;
  const art = category.isArtDirected
    ? " Its cover picture and closing collection are chosen for the current slug, so a new one shows the page without them."
    : "";
  return `Its page is ${page}. A new slug moves the page: links to the old address stop working.${art}`;
}

/**
 * Adds or changes a category in a dialog: its name and slug (suggested from the name for a new one),
 * the description its page prints, its place in the menu, its parent and its picture path. It is
 * remounted for every opening, so each one starts clean; errors land under their fields.
 */
export function CategoryDialog(props: CategoryDialogProps) {
  const { open, onOpenChange, category, parentOptions, nextPosition, limits, onSaved } = props;
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const [state, formAction, isPending] = useActionState<FormState, FormData>(async (previous, formData) => {
    const next = await saveCategoryAction(previous, formData);
    if (next.status === "success") onSaved(next.message ?? SAVED_FALLBACK_MESSAGE);
    return next;
  }, IDLE_FORM_STATE);
  useFocusFirstProblem(formRef, state, noticeRef);

  const [name, setName] = useState(category?.name ?? "");
  const [typedSlug, setTypedSlug] = useState<string | null>(category?.slug ?? null);
  const slug = typedSlug ?? slugify(name).slice(0, limits.slug);

  const errors = state.status === "error" ? state.fieldErrors : undefined;
  const fieldError = (field: string) => errors?.[field]?.[0];
  const notice = state.status === "error" ? formNoticeMessage(state) : undefined;

  // Submitting through a transition keeps what was typed after a refused attempt (no form reset).
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next);
      }}
      title={category ? `Edit ${category.name}` : "New category"}
      description={
        category
          ? "Its products stay filed under it; the shop, the menu and its page show the change."
          : "It joins the menu once a product on sale is filed under it."
      }
      size="lg"
      initialFocusRef={nameRef}
      footer={
        <>
          <Button variant="secondary" disabled={isPending} isMagnetic={false} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form={formId} isLoading={isPending} isMagnetic={false}>
            {category ? "Save category" : "Add category"}
          </Button>
        </>
      }
    >
      <form id={formId} ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
        <input type="hidden" name="categoryId" value={category?.id ?? ""} />
        <Field label="Name" error={fieldError("name")} isRequired>
          <Input
            ref={nameRef}
            name="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={limits.categoryName}
            autoComplete="off"
          />
        </Field>
        <Field label="Slug" hint={slugHint(category, slug)} error={fieldError("slug")} isRequired>
          <Input
            name="slug"
            value={slug}
            onChange={(event) => setTypedSlug(event.target.value)}
            maxLength={limits.slug}
            autoComplete="off"
            spellCheck={false}
            className="type-figure"
          />
        </Field>
        <Field
          label="Description"
          hint="Printed under its name on its page, and the summary search results show."
          error={fieldError("description")}
          isRequired
        >
          <Textarea
            name="description"
            defaultValue={category?.description ?? ""}
            maxLength={limits.categoryDescription}
            rows={3}
          />
        </Field>
        <div className="grid gap-6 md:grid-cols-2">
          <Field label="Sort order" hint="Lower numbers come first in the menu." error={fieldError("position")} isRequired>
            <Input
              name="position"
              defaultValue={String(category?.position ?? nextPosition)}
              inputMode="numeric"
              autoComplete="off"
              className="type-figure"
            />
          </Field>
          <Field
            label="Parent"
            hint="A sub-category stays out of the menu; its products count in its parent's page."
            error={fieldError("parentId")}
          >
            <Select name="parentId" defaultValue={category?.parentId ?? ""}>
              <option value="">None, top level</option>
              {parentOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field
          label="Picture path"
          hint="A picture under /images, such as /images/editorial/category-headphones.jpg."
          error={fieldError("imageUrl")}
          isOptional
        >
          <Input
            name="imageUrl"
            defaultValue={category?.imageUrl ?? ""}
            maxLength={limits.imageUrl}
            autoComplete="off"
            spellCheck={false}
            className="type-figure"
          />
        </Field>
        {notice ? (
          <FormNotice ref={noticeRef} tone="error">
            {notice}
          </FormNotice>
        ) : null}
      </form>
    </Dialog>
  );
}
