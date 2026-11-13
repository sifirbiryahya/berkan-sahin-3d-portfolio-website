import type { ReactNode } from "react";

import { BrandLockup } from "@/components/brand/BrandLockup";
import { SettingsButton } from "@/components/settings/SettingsButton";
import { MAIN_CONTENT_ID } from "@/config/site";

import { InteriorNav } from "./InteriorNav";

/**
 * Frame shared by all interior pages: menu (sidebar from `lg`, tab bar below it, safe area of the
 * phone included), the settings gear and the main landmark. It lives in the layout, so the menu
 * persists across navigations and a keyboard user keeps their focus position. Each page draws its
 * own backdrop (InteriorPage).
 */
export function InteriorShell({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <>
      {/* First in the DOM (it is fixed, nothing moves): the music's switch is among the first
          stops of the page, as WCAG 1.4.2 advises for audio that starts by itself. */}
      <SettingsButton className="fixed top-[max(0.75rem,var(--safe-top))] right-[max(0.75rem,var(--safe-right))] z-(--z-sticky) sm:top-[max(1rem,var(--safe-top))] sm:right-[max(1rem,var(--safe-right))]" />
      <header
        // Out of reach (inert) behind a walkable room's dialog (the contact form, docs/adr/0015).
        data-modal-inert
        className="fixed inset-x-0 bottom-0 z-(--z-sticky) rounded-none border-x-0 border-b-0 glass-surface px-[max(0.5rem,var(--safe-left))] pt-2 pb-[max(0.5rem,var(--safe-bottom))] lg:inset-y-0 lg:right-auto lg:flex lg:w-72 lg:flex-col lg:gap-8 lg:border-y-0 lg:border-r lg:border-l-0 lg:p-6"
      >
        <div className="hidden lg:block">
          <BrandLockup />
        </div>
        <InteriorNav />
      </header>
      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className="min-h-svh pb-(--interior-bar-offset) outline-none lg:pb-0 lg:pl-72"
      >
        {children}
      </main>
    </>
  );
}
