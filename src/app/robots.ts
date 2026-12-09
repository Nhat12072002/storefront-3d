import type { MetadataRoute } from "next";

import { routes } from "@/config/routes";
import { SITE_URL } from "@/config/store";

/**
 * Pages that are private, per visitor or not for the public: the account, the cart and checkout,
 * the wishlist, search results, the admin, the API and the development and render tools.
 */
const DISALLOWED_PATHS = [
  routes.account(),
  routes.cart(),
  routes.checkout(),
  routes.wishlist(),
  routes.search(),
  routes.admin(),
  "/api",
  "/dev",
  "/render",
];

/** Everything else may be crawled; the sitemap lists what is worth reading. Static. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: DISALLOWED_PATHS },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
