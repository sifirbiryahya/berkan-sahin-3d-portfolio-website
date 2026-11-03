import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Developer-only routes (design system). They exist in `next dev` and answer 404 in
 * production builds; `e2e/smoke.spec.ts` proves it against the built site.
 */
export default function DevLayout({ children }: Readonly<{ children: ReactNode }>) {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return children;
}
