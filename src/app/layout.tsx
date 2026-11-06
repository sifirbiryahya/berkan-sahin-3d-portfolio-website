import type { Metadata, Viewport } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import type { ReactNode } from "react";

import "@/styles/globals.css";

import { SkipLink } from "@/components/a11y/SkipLink";
import { NavigationSync } from "@/components/scene/NavigationSync";
import { SceneHost } from "@/components/scene/SceneHost";
import { TransitionDirector } from "@/components/scene/TransitionDirector";
import { env } from "@/config/env";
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
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang={SITE.lang} className={`${inter.variable} ${playfair.variable}`}>
      <body className="min-h-dvh bg-background text-foreground antialiased">
        <SceneHost />
        <NavigationSync />
        <TransitionDirector />
        {/*
          `contents`: no box of its own, the pages lay out exactly as before. The skip link lives
          in it, so whatever makes the page inert (the loading screen, the door light) covers it too.
        */}
        <div id={PAGE_CONTENT_ID} className="contents">
          <SkipLink />
          {children}
        </div>
      </body>
    </html>
  );
}
