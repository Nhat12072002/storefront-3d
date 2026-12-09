/**
 * Shared shopping components (contract A). Client-safe: Server and Client Components may both import
 * from here. CartHydrator and WishlistHydrator are Server Components: render them only from Server
 * Components (the store layout), each inside <Suspense fallback={null}>.
 */
export { AddToCartButton, type AddToCartButtonProps } from "./add-to-cart-button";
export { ChooseOptionsLink, type ChooseOptionsLinkProps } from "./choose-options-link";
export { CartHydrator, WishlistHydrator } from "./hydrators";
export { ProductCard, PRODUCT_CARD_SIZES, type ProductCardProps } from "./product-card";
export { getCardBadges, type CardBadge } from "./product-card-badges";
export { ProductGrid, type ProductGridLayout, type ProductGridProps } from "./product-grid";
export { ProductImage, type ProductImageProps } from "./product-image";
export { ProductRail, type ProductRailProps } from "./product-rail";
export { RatingStars, type RatingStarsProps } from "./rating-stars";
export { StockLabel, stockLabelText, type StockLabelProps } from "./stock-label";
export { useAddToCart, type AddToCartStatus } from "./use-add-to-cart";
export { WishlistButton, type WishlistButtonProps } from "./wishlist-button";
