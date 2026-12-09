"use client";

import { Eye, EyeOff } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { IconButton } from "@/components/ui/icon-button";
import { ICON_PROPS } from "@/components/ui/icon";
import { Input, type InputProps } from "@/components/ui/input";
import { PASSWORD_MIN_LENGTH } from "@/lib/validation/account";

/** The rule for a new password, under its field until the field shows an error (which restates it). */
export const NEW_PASSWORD_HINT = `At least ${PASSWORD_MIN_LENGTH} characters. A short phrase works well.`;

/**
 * A password field with a toggle that shows what was typed, so a long password can be checked. The
 * toggle keeps one name and reports its state with aria-pressed. The password is masked again when the
 * form is sent (password managers look for a password field) and when the page is left (Activity keeps
 * it mounted, and it should not come back showing).
 */
export function PasswordInput({ ref, ...props }: Omit<InputProps, "type" | "endSlot">) {
  const [isShown, setIsShown] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const setRefs = useCallback(
    (node: HTMLInputElement | null) => {
      inputRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    const mask = () => setIsShown(false);
    form.addEventListener("submit", mask);
    return () => form.removeEventListener("submit", mask);
  }, []);

  useLayoutEffect(() => () => setIsShown(false), []);

  return (
    <Input
      {...props}
      ref={setRefs}
      type={isShown ? "text" : "password"}
      spellCheck={false}
      autoCapitalize="off"
      autoCorrect="off"
      endSlot={
        <IconButton
          label="Show password"
          icon={isShown ? <EyeOff {...ICON_PROPS} className="size-4" /> : <Eye {...ICON_PROPS} className="size-4" />}
          aria-pressed={isShown}
          onClick={() => setIsShown((value) => !value)}
        />
      }
    />
  );
}
