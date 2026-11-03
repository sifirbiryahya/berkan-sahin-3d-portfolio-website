import type { ReactNode } from "react";

import { BrandLockup } from "@/components/brand/BrandLockup";
import { MAIN_CONTENT_ID } from "@/config/site";

import { InteriorNav } from "./InteriorNav";

/**
 * Frame shared by all interior pages: menu (sidebar on desktop, tab bar on small screens) and
 * the main landmark. It lives in the layout, so the menu persists across navigations and a
 * keyboard user keeps their focus position. Each page draws its own backdrop (InteriorPage).
 */
export function InteriorShell({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <>
      <header className="fixed inset-x-0 bottom-0 z-(--z-sticky) rounded-none border-x-0 border-b-0 glass-surface p-2 lg:inset-y-0 lg:right-auto lg:flex lg:w-72 lg:flex-col lg:gap-8 lg:border-y-0 lg:border-r lg:border-l-0 lg:p-6">
        <div className="hidden lg:block">
          <BrandLockup />
        </div>
        <InteriorNav />
      </header>
      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className="min-h-dvh pb-20 outline-none lg:pb-0 lg:pl-72"
      >
        {children}
      </main>
    </>
  );
}
