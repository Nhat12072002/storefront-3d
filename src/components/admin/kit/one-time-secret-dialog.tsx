"use client";

import { Copy } from "lucide-react";
import { useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog } from "@/components/ui/dialog";
import { ICON_PROPS } from "@/components/ui/icon";

const COPIED_MESSAGE = "Copied";
const COPY_FAILED_MESSAGE = "Copying is blocked here: select the password and copy it by hand.";

export interface OneTimeSecretDialogProps {
  /** The secret, or null while there is none: the dialog shows only while it holds one. */
  secret: string | null;
  /** Who it is for: "Give this password to Lan Tran." */
  holderName: string;
  /** "The account is created" / "The password is reset": the dialog's title. */
  title: string;
  /**
   * The person ticked "I have stored it or handed it over" and pressed Done: forget the secret
   * (clear the form state) and move on.
   */
  onDone: () => void;
}

/**
 * Shows a generated password once (spec 5.5). Copy puts it on the clipboard on request (nothing is
 * copied by itself) and says "Copied" to screen readers. The dialog stays until the person confirms
 * they have stored it or handed it over: until then Escape, the backdrop and the close button do
 * nothing, so it cannot be lost by a stray key. After Done the secret is gone from the page.
 */
export function OneTimeSecretDialog({ secret, holderName, title, onDone }: OneTimeSecretDialogProps) {
  const checkboxId = useId();
  const copyRef = useRef<HTMLButtonElement>(null);
  const [isStored, setIsStored] = useState(false);
  const [copyNote, setCopyNote] = useState("");

  const copy = async () => {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      setCopyNote(COPIED_MESSAGE);
    } catch {
      setCopyNote(COPY_FAILED_MESSAGE);
    }
  };

  const done = () => {
    if (!isStored) return;
    setIsStored(false);
    setCopyNote("");
    onDone();
  };

  return (
    <Dialog
      open={secret !== null}
      // Closing is Done's job: Escape and the backdrop wait until the password is stored.
      onOpenChange={(next) => {
        if (!next) done();
      }}
      title={title}
      description={`Give this password to ${holderName}. It is shown once and cannot be shown again.`}
      size="sm"
      initialFocusRef={copyRef}
      footer={
        <Button size="sm" isMagnetic={false} disabled={!isStored} onClick={done}>
          Done
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-3 border border-line px-4 py-4">
          <span className="type-label text-fg-muted">Password</span>
          <output
            aria-label={`Password for ${holderName}`}
            className="font-mono text-title-sm tracking-[0.04em] break-all text-fg select-all"
          >
            {secret}
          </output>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              ref={copyRef}
              variant="secondary"
              size="sm"
              isMagnetic={false}
              iconStart={<Copy {...ICON_PROPS} className="size-4" />}
              onClick={copy}
            >
              Copy
            </Button>
            <span aria-live="polite" className="text-caption text-fg-muted">
              {copyNote}
            </span>
          </div>
        </div>
        <Checkbox
          id={checkboxId}
          label="I have stored it or handed it over"
          checked={isStored}
          onChange={(event) => setIsStored(event.target.checked)}
        />
      </div>
    </Dialog>
  );
}
