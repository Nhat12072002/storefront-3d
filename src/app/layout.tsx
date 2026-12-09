import type { Metadata, Viewport } from "next";
import { Reddit_Mono, Reddit_Sans } from "next/font/google";

import { AppProviders } from "@/components/providers/app-providers";
import { INTRO_SCRIPT } from "@/components/providers/intro-script";
import { SkipLink } from "@/components/ui/skip-link";
import { SITE_URL, STORE } from "@/config/store";
import { cn } from "@/lib/utils";

import "./globals.css";

/** Variable fonts (200–900): one file per family carries every weight the type scale uses. */
const redditSans = Reddit_Sans({
  variable: "--font-reddit-sans",
  subsets: ["latin"],
  display: "swap",
});

const redditMono = Reddit_Mono({
  variable: "--font-reddit-mono",
  subsets: ["latin"],
  display: "swap",
});

/** The stone ground (--color-stone): mobile browser chrome blends into the page. */
const THEME_COLOR = "#dfdedb";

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
  },
};

export const viewport: Viewport = {
  themeColor: THEME_COLOR,
  colorScheme: "light",
};

/**
 * Root document. It owns the fonts, the design tokens (globals.css), the skip link and the
 * app-wide providers. The header and footer belong to the (store) layout, not here, and so does the
 * skip link's target: each route group's layout renders the one <main> (MainLandmark) around its
 * pages, and the root not-found.tsx renders its own for unknown URLs.
 *
 * `suppressHydrationWarning` on <html>: the intro script in <head> sets and later removes
 * `data-intro` before React hydrates, and Lenis adds its classes after.
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={cn(redditSans.variable, redditMono.variable)}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: INTRO_SCRIPT }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <SkipLink />
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
