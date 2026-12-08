/**
 * The two sign-ins the demo hands out, read from SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD,
 * SEED_CUSTOMER_EMAIL and SEED_CUSTOMER_PASSWORD (see .env.example). Error messages name the
 * variables, never their values, so a failed run cannot print a password.
 */
import { emailSchema } from "@/lib/validation/engagement";

import { SeedConfigError } from "./errors";

export interface SeedLogin {
  email: string;
  password: string;
}

export interface SeedLogins {
  admin: SeedLogin;
  customer: SeedLogin;
}

const VARIABLES = {
  adminEmail: "SEED_ADMIN_EMAIL",
  adminPassword: "SEED_ADMIN_PASSWORD",
  customerEmail: "SEED_CUSTOMER_EMAIL",
  customerPassword: "SEED_CUSTOMER_PASSWORD",
} as const;

function readEmail(env: NodeJS.ProcessEnv, name: string): string {
  const parsed = emailSchema.safeParse(env[name] ?? "");
  if (!parsed.success) throw new SeedConfigError(`${name} is not a valid email address.`);
  return parsed.data;
}

/** Throws a SeedConfigError listing every missing variable, or naming the one that is malformed. */
export function readSeedLogins(env: NodeJS.ProcessEnv): SeedLogins {
  const missing = Object.values(VARIABLES).filter((name) => !env[name]?.trim());
  if (missing.length > 0) {
    throw new SeedConfigError(
      `Set ${missing.join(", ")} before seeding (see .env.example). They are the sign-ins of the demo admin and customer.`,
    );
  }
  const logins: SeedLogins = {
    admin: { email: readEmail(env, VARIABLES.adminEmail), password: env[VARIABLES.adminPassword] ?? "" },
    customer: { email: readEmail(env, VARIABLES.customerEmail), password: env[VARIABLES.customerPassword] ?? "" },
  };
  if (logins.admin.email === logins.customer.email) {
    throw new SeedConfigError(`${VARIABLES.adminEmail} and ${VARIABLES.customerEmail} must be different addresses.`);
  }
  return logins;
}
