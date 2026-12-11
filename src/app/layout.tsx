import type { Metadata, Viewport } from "next";

import { AppearanceStyle } from "@/components/appearance/appearance-style";
import { AppProviders } from "@/components/providers/app-providers";
import { INTRO_SCRIPT } from "@/components/providers/intro-script";
import { SkipLink } from "@/components/ui/skip-link";
import { SITE_URL, STORE } from "@/config/store";
import { appearanceAttributes } from "@/domain/appearance";
import { FONT_VARIABLE_CLASSES } from "@/lib/fonts";
import { storeSocialImage } from "@/lib/social-image";
import { getStoreAppearance } from "@/server/appearance";

import "./globals.css";

/** Open Graph wants an underscore locale; STORE.locale is a BCP 47 tag. */
const OPEN_GRAPH_LOCALE = STORE.locale.replace("-", "_");

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${STORE.name} - ${STORE.tagline}`,
    template: `%s - ${STORE.name}`,
  },
  description: STORE.description,
  applicationName: STORE.name,
  openGraph: {
    siteName: STORE.name,
    locale: OPEN_GRAPH_LOCALE,
    type: "website",
    // A page that sets no openGraph of its own shares the store's card.
    images: [storeSocialImage()],
  },
};

/**
 * The page ground of the saved appearance: mobile browser chrome blends into the page. A cached
 * read, so the viewport is part of the static shell (the admin layout sets its own).
 */
export async function generateViewport(): Promise<Viewport> {
  const appearance = await getStoreAppearance();
  return { themeColor: appearance.colors.stone, colorScheme: appearance.mode };
}

/**
 * Root document. It owns the fonts, the design tokens (globals.css) and the saved appearance that
 * replaces them, the skip link and the app-wide providers. The appearance is a cached read (tagged,
 * expired when the admin saves), so every page keeps its static shell. The header and footer
 * belong to the (store) layout, not here, and so does the skip link's target: each route group's
 * layout renders the one <main> (MainLandmark) around its pages, and the root not-found.tsx renders
 * its own for unknown URLs.
 *
 * `suppressHydrationWarning` on <html>: the intro script in <head> sets and later removes
 * `data-intro` before React hydrates, the admin layout's script sets `data-area`, the store's
 * season script sets the season's marks (`data-season` and the rest), and Lenis adds its classes
 * after. On <body> as well: browser extensions write their own attributes there before React
 * hydrates (`cz-shortcut-listen` from ColorZilla, `data-gr-ext-installed` from Grammarly), which
 * otherwise fills the development overlay with mismatches the store did not cause. Both only cover
 * the element's own attributes, never its children.
 */
export default async function RootLayout({ children }: LayoutProps<"/">) {
  const appearance = await getStoreAppearance();
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={FONT_VARIABLE_CLASSES}
      {...appearanceAttributes(appearance)}
      suppressHydrationWarning
    >
      <head>
        <AppearanceStyle appearance={appearance} />
        <script dangerouslySetInnerHTML={{ __html: INTRO_SCRIPT }} />
      </head>
      <body className="flex min-h-dvh flex-col" suppressHydrationWarning>
        <SkipLink />
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
