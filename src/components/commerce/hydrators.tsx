import { loadCartSnapshotAction, loadWishlistSnapshotAction } from "./snapshot-actions";
import { CartStoreSync, WishlistStoreSync } from "./store-sync";

/*
 * Server Components that read the visitor's cart and wishlist once per render and hand them to the
 * zustand mirrors (header count, drawer, heart icons). Both read cookies and live stock, so render
 * each inside its own <Suspense fallback={null}> in the store layout:
 *
 *   <Suspense fallback={null}><CartHydrator /></Suspense>
 *   <Suspense fallback={null}><WishlistHydrator /></Suspense>
 *
 * They render nothing visible. Until they stream in, the stores hold null ("not hydrated yet").
 */

export async function CartHydrator() {
  const cart = await loadCartSnapshotAction();
  return <CartStoreSync cart={cart} />;
}

export async function WishlistHydrator() {
  const wishlist = await loadWishlistSnapshotAction();
  return <WishlistStoreSync productIds={wishlist.productIds} />;
}
