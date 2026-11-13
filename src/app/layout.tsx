import type { Metadata, Viewport } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import type { CSSProperties, ReactNode } from "react";

import "@/styles/globals.css";

import { SkipLink } from "@/components/a11y/SkipLink";
import { MusicPlayer } from "@/components/audio/MusicPlayer";
import { NavigationSync } from "@/components/scene/NavigationSync";
import { SceneHost } from "@/components/scene/SceneHost";
import { TransitionDirector } from "@/components/scene/TransitionDirector";
import { SettingsProvider } from "@/components/settings/SettingsProvider";
import { env } from "@/config/env";
import { LOADING_GIVE_UP_S } from "@/config/scene";
import { PAGE_CONTENT_ID, SITE } from "@/config/site";

// next/font options must be inline literals (statically analysed by the compiler).
// "latin-ext" is required for Turkish letters (ş, ğ, İ, ı).
const inter = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-inter",
  display: "swap",
});

const playfair = Playfair_Display({
  subsets: ["latin", "latin-ext"],
  variable: "--font-playfair",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
  title: {
    default: `${SITE.name} — ${SITE.tagline}`,
    template: `%s | ${SITE.name}`,
  },
  description: SITE.description,
  openGraph: {
    siteName: SITE.name,
    locale: SITE.locale,
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b1220",
  colorScheme: "dark",
  // Draw under the notch and the home indicator; the fixed bars add env(safe-area-inset-*) back
  // (tokens.css). No maximumScale / userScalable: pinch-zoom of the page text stays possible.
  viewportFit: "cover",
};

/**
 * Without JavaScript nothing can lift the loading screen, so the rules that depend on it are
 * switched off: the screen stays hidden and the page content visible (globals.css); the gear, a
 * script-only control, is hidden.
 */
const NO_SCRIPT_CSS =
  "[data-loading-overlay]{display:none!important}body:has([data-loading-overlay]) [data-page-content]{visibility:visible!important}[data-js-only]{display:none!important}";

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang={SITE.lang}
      className={`${inter.variable} ${playfair.variable}`}
      style={{ "--loading-give-up": `${LOADING_GIVE_UP_S}s` } as CSSProperties}
    >
      <head>
        <noscript>
          <style>{NO_SCRIPT_CSS}</style>
        </noscript>
      </head>
      <body className="min-h-svh bg-background text-foreground antialiased">
        <SettingsProvider>
          <SceneHost />
          <NavigationSync />
          <TransitionDirector />
          {/* The background music plays on across pages (docs/adr/0018). */}
          <MusicPlayer />
          {/*
            `contents`: no box of its own, the pages lay out exactly as before. The skip link lives
            in it, so whatever makes the page inert (the loading screen, the door light) covers it too.
          */}
          <div id={PAGE_CONTENT_ID} data-page-content className="contents">
            <SkipLink />
            {children}
          </div>
        </SettingsProvider>
      </body>
    </html>
  );
}
