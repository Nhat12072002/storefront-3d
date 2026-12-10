import "server-only";

import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { TextLink } from "@/components/ui/text-link";
import { PUBLIC_ACCOUNT_PATHS, routes } from "@/config/routes";
import { getCurrentUser } from "@/lib/auth";
import { NEXT_PATH_PARAM, safeRedirectPath } from "@/lib/auth/redirect";

/*
 * The return path of the sign-in pages. A visitor sent to sign in (by the proxy, `requireUser`, or a link
 * such as checkout's "Sign in") carries `?next=` with the page to come back to. Every piece that reads it
 * is request data, so each streams into the static sheet under its own small <Suspense>, with the account
 * as the stand-in until it arrives.
 */

export type AuthSearchParams = Promise<Record<string, string | string[] | undefined>>;

const AUTH_PATHS: ReadonlySet<string> = new Set(PUBLIC_ACCOUNT_PATHS);
const PATH_END_PATTERN = /[?#]/;
const TRAILING_SLASHES = /\/+$/;

/** The first value of a query parameter that may repeat. */
export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Where to go after signing in: `next` when it is a same-origin path, else the account. A sign-in page
 * is never a destination, since a signed-in visitor sent there would only be sent on again.
 */
export async function readNextPath(searchParams: AuthSearchParams): Promise<string> {
  const nextPath = safeRedirectPath(firstParam((await searchParams)[NEXT_PATH_PARAM]), routes.account());
  const pathname = nextPath.split(PATH_END_PATTERN)[0].replace(TRAILING_SLASHES, "");
  return AUTH_PATHS.has(pathname) ? routes.account() : nextPath;
}

function NextPathInput({ value }: { value: string }) {
  return <input type="hidden" name={NEXT_PATH_PARAM} value={value} />;
}

async function NextPathValue({ searchParams }: { searchParams: AuthSearchParams }) {
  return <NextPathInput value={await readNextPath(searchParams)} />;
}

/** The hidden `next` field of the sign-in and sign-up forms. */
export function NextPathField({ searchParams }: { searchParams: AuthSearchParams }) {
  return (
    <Suspense fallback={<NextPathInput value={routes.account()} />}>
      <NextPathValue searchParams={searchParams} />
    </Suspense>
  );
}

async function SignedInRedirect({ searchParams }: { searchParams: AuthSearchParams }) {
  const [user, nextPath] = await Promise.all([getCurrentUser(), readNextPath(searchParams)]);
  if (user) redirect(nextPath);
  return null;
}

/** Sends a visitor who is already signed in on to where they were going. Renders nothing. */
export function RedirectWhenSignedIn({ searchParams }: { searchParams: AuthSearchParams }) {
  return (
    <Suspense fallback={null}>
      <SignedInRedirect searchParams={searchParams} />
    </Suspense>
  );
}

type AuthSwitchTarget = "sign-in" | "sign-up";

/** The other page, carrying the return path unless it is the account, where both pages lead anyway. */
function switchHref(to: AuthSwitchTarget, nextPath: string): string {
  const next = nextPath === routes.account() ? undefined : nextPath;
  return to === "sign-in" ? routes.signIn(next) : routes.signUp(next);
}

interface AuthSwitchProps {
  /** The other sign-in page. */
  to: AuthSwitchTarget;
  /** The question before the link: "New to SOTTO?". */
  prompt: ReactNode;
  children: ReactNode;
}

function AuthSwitch({ to, prompt, children, nextPath }: AuthSwitchProps & { nextPath: string }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 text-small text-fg-muted">
      <span>{prompt}</span>
      {/* Replace: the two pages are one step, so Back after either leaves the step (see src/actions/auth.ts). */}
      <TextLink href={switchHref(to, nextPath)} variant="standalone" replace>
        {children}
      </TextLink>
    </p>
  );
}

async function AuthSwitchWithNext({ searchParams, ...props }: AuthSwitchProps & { searchParams: AuthSearchParams }) {
  return <AuthSwitch {...props} nextPath={await readNextPath(searchParams)} />;
}

/** The way from sign in to sign up and back, keeping the return path. */
export function AuthSwitchLink({ searchParams, ...switchProps }: AuthSwitchProps & { searchParams: AuthSearchParams }) {
  return (
    <Suspense fallback={<AuthSwitch {...switchProps} nextPath={routes.account()} />}>
      <AuthSwitchWithNext {...switchProps} searchParams={searchParams} />
    </Suspense>
  );
}
