"use client";

import { Plus } from "lucide-react";
import { useState } from "react";

import { ConfirmDialog } from "@/components/admin/kit";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ICON_PROPS } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { toast } from "@/components/ui/toast-store";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import type { CatalogLimits } from "@/lib/validation/admin/catalog";
import type { AdminCategoryRow, AdminOption } from "@/server/admin";
import type { ActionResult } from "@/types/action";

import { CategoryDialog } from "./category-dialog";

/**
 * A dialog remounted for every opening, so each one starts clean. It mounts at its first opening: a
 * closed dialog stays in the page, and one per row would carry every row's form and parent list.
 */
function useDialogState() {
  const [dialog, setDialog] = useState({ isOpen: false, key: 0 });
  return {
    ...dialog,
    /** False until the first opening; then it stays, so it can animate closed. */
    isMounted: dialog.key > 0,
    open: () => setDialog((current) => ({ isOpen: true, key: current.key + 1 })),
    setOpen: (isOpen: boolean) => setDialog((current) => ({ ...current, isOpen })),
  };
}

function savedToast(message: string): void {
  toast({ tone: "success", title: message });
}

export interface NewCategoryButtonProps {
  parentOptions: readonly AdminOption[];
  nextPosition: number;
  limits: CatalogLimits;
}

/** The page header's action: a new category, in the category dialog. */
export function NewCategoryButton({ parentOptions, nextPosition, limits }: NewCategoryButtonProps) {
  const dialog = useDialogState();
  return (
    <>
      <Button
        size="sm"
        isMagnetic={false}
        iconStart={<Plus {...ICON_PROPS} className="size-4" />}
        aria-haspopup="dialog"
        onClick={dialog.open}
      >
        New category
      </Button>
      {dialog.isMounted ? (
        <CategoryDialog
          key={dialog.key}
          open={dialog.isOpen}
          onOpenChange={dialog.setOpen}
          category={null}
          parentOptions={parentOptions}
          nextPosition={nextPosition}
          limits={limits}
          onSaved={(message) => {
            dialog.setOpen(false);
            savedToast(message);
          }}
        />
      ) : null}
    </>
  );
}

export interface CategoryRowActionsProps {
  category: AdminCategoryRow;
  parentOptions: readonly AdminOption[];
  limits: CatalogLimits;
  /** Why it cannot be deleted yet (categoryHoldMessage), or null when nothing is filed under it. */
  holdMessage: string | null;
  /** The product list narrowed to it, when products are filed under it. */
  productsHref: string | null;
  /** deleteCategoryAction bound to it. */
  deleteAction: () => Promise<ActionResult>;
}

/**
 * Edit and Delete on a category's row. An empty category is deleted after a confirmation; one that
 * still holds products or sub-categories opens an explanation instead, with the way to its products.
 */
export function CategoryRowActions({ category, parentOptions, limits, holdMessage, productsHref, deleteAction }: CategoryRowActionsProps) {
  const editor = useDialogState();
  const [isExplaining, setIsExplaining] = useState(false);
  return (
    <span className="-ml-3 flex items-center gap-1">
      <Button variant="ghost" size="sm" isMagnetic={false} aria-haspopup="dialog" onClick={editor.open}>
        Edit<VisuallyHidden> {category.name}</VisuallyHidden>
      </Button>
      {holdMessage === null ? (
        <ConfirmDialog
          triggerLabel="Delete"
          triggerVariant="ghost"
          title={`Delete ${category.name}?`}
          description="No product is filed under it. It leaves the shop and its page closes; this cannot be undone."
          confirmLabel="Delete category"
          action={deleteAction}
          successMessage={`${category.name} is deleted.`}
        />
      ) : (
        <>
          <Button variant="ghost" size="sm" isMagnetic={false} aria-haspopup="dialog" onClick={() => setIsExplaining(true)}>
            Delete<VisuallyHidden> {category.name}</VisuallyHidden>
          </Button>
          <Dialog
            open={isExplaining}
            onOpenChange={setIsExplaining}
            title="Not empty yet"
            description={holdMessage}
            size="sm"
            footer={
              <Button variant="secondary" size="sm" isMagnetic={false} onClick={() => setIsExplaining(false)}>
                Close
              </Button>
            }
          >
            {productsHref ? (
              <TextLink href={productsHref} variant="standalone">
                Show its products
              </TextLink>
            ) : null}
          </Dialog>
        </>
      )}
      {editor.isMounted ? (
        <CategoryDialog
          key={editor.key}
          open={editor.isOpen}
          onOpenChange={editor.setOpen}
          category={category}
          parentOptions={parentOptions}
          nextPosition={category.position}
          limits={limits}
          onSaved={(message) => {
            editor.setOpen(false);
            savedToast(message);
          }}
        />
      ) : null}
    </span>
  );
}
