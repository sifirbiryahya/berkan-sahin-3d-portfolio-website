import type { ReactNode } from "react";

import { MAIN_CONTENT_ID } from "@/config/site";

/**
 * Shell shared by the interior pages. The gradient is a placeholder: stage 2 adds the real
 * shell and stage 8 replaces the background with pre-rendered static room images.
 */
export default function InteriorLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="min-h-dvh bg-linear-to-b from-background via-background to-primary/40">
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className="mx-auto max-w-4xl p-8">
        {children}
      </main>
    </div>
  );
}
