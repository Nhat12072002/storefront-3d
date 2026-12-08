import "server-only";

import Stripe from "stripe";

/**
 * Stripe configuration. Keys are read from the environment on every call, so a changed environment
 * needs no rebuild, and they are never sent to the browser (no Stripe.js: checkout redirects to a
 * Stripe-hosted page).
 */
const TEST_KEY_PREFIXES = ["sk_test_", "rk_test_"] as const;

/** Retries for idempotent-safe requests; every create call below carries an idempotency key. */
const STRIPE_MAX_NETWORK_RETRIES = 2;
const STRIPE_TIMEOUT_MS = 15_000;

let cachedClient: { key: string; client: Stripe } | null = null;

function readEnv(name: string): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

/** STRIPE_SECRET_KEY, or null when Stripe is not configured (the demo provider is used then). */
export function readStripeSecretKey(): string | null {
  return readEnv("STRIPE_SECRET_KEY");
}

/** STRIPE_WEBHOOK_SECRET, or null when webhooks are not configured. */
export function readStripeWebhookSecret(): string | null {
  return readEnv("STRIPE_WEBHOOK_SECRET");
}

export function isStripeTestKey(secretKey: string): boolean {
  return TEST_KEY_PREFIXES.some((prefix) => secretKey.startsWith(prefix));
}

/** One client per key for the life of the process. */
export function getStripeClient(secretKey: string): Stripe {
  if (cachedClient?.key !== secretKey) {
    cachedClient = {
      key: secretKey,
      client: new Stripe(secretKey, { maxNetworkRetries: STRIPE_MAX_NETWORK_RETRIES, timeout: STRIPE_TIMEOUT_MS }),
    };
  }
  return cachedClient.client;
}
