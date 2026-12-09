import "server-only";

import type { AuthSheetProps } from "@/components/account/auth-sheet";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/validation/account";
import { RESET_LINK_LIFETIME_MINUTES } from "@/server/account";

type AuthSheetContent = Omit<AuthSheetProps, "children" | "footer">;

/**
 * The four sheets of the sign-in set: one drawing of the same piece, seen from another side on each
 * sheet (Fig. 01 to 04), with three notes on what the page is for.
 */
export const AUTH_SHEETS = {
  signIn: {
    sheet: "Sign in",
    headingId: "sign-in-title",
    title: "Sign in",
    lead: "Welcome back. Your orders, saved addresses and wishlist are where you left them.",
    figure: {
      index: 1,
      view: "hero",
      notes: [
        { title: "Cart", body: "Anything in this cart joins the cart of your account." },
        { title: "Wishlist", body: "Pieces saved on this device move to your list." },
        { title: "Checkout", body: "Saved addresses fill in the delivery details." },
      ],
    },
  },
  signUp: {
    sheet: "Create account",
    headingId: "sign-up-title",
    title: "Create an account",
    lead: "Keep your orders, addresses and wishlist in one place, on every device.",
    figure: {
      index: 2,
      view: "angle",
      notes: [
        { title: "Orders", body: "Every order and its status, in one place." },
        { title: "Addresses", body: "Saved once, filled in at every checkout." },
        { title: "Wishlist", body: "The pieces you are weighing, on every device." },
      ],
    },
  },
  forgotPassword: {
    sheet: "Forgot password",
    headingId: "forgot-password-title",
    title: "Forgot your password?",
    lead: "Enter the email address of your account and we send a link to choose a new one.",
    figure: {
      index: 3,
      view: "side",
      notes: [
        { title: "Link", body: `Works once, within ${RESET_LINK_LIFETIME_MINUTES} minutes of the request.` },
        { title: "Latest", body: "A new request replaces the link before it." },
        { title: "Devices", body: "A new password signs out every device." },
      ],
    },
  },
  resetPassword: {
    sheet: "New password",
    headingId: "reset-password-title",
    title: "Set a new password",
    lead: "Choose the password you will sign in with from now on.",
    figure: {
      index: 4,
      view: "detail",
      notes: [
        { title: "Length", body: `At least ${PASSWORD_MIN_LENGTH} characters, at most ${PASSWORD_MAX_LENGTH}.` },
        { title: "Devices", body: "Every device signed in to the account signs out." },
        { title: "Next", body: "Sign in again with the new password." },
      ],
    },
  },
} as const satisfies Record<string, AuthSheetContent>;
