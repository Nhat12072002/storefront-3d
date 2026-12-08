import "server-only";

import { cache } from "react";

/**
 * React `cache()` memoises only while a React render pass is in progress. Server Actions and Route Handlers
 * are not render passes, so there the wrapper runs the function on every call (documented in
 * node_modules/next/dist/docs/app/guides/authentication.md, "Creating a Data Access Layer").
 */
const getRenderPassIdentity = cache((): object => ({}));

/**
 * True while a Server Component render pass is running (pages, layouts, `generateMetadata`), false in Server
 * Actions, Route Handlers and plain Node.js (unit tests). Two calls return the same object only when React
 * memoises them, which happens exactly inside a render pass.
 */
export function isRenderPass(): boolean {
  return getRenderPassIdentity() === getRenderPassIdentity();
}
