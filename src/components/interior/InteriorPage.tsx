import type { ReactNode } from "react";

import type { HouseId } from "@/config/routes";
import { cx } from "@/lib/cx";

import { InteriorBackdrop } from "./InteriorBackdrop";

export interface InteriorPageProps {
  house: HouseId;
  children: ReactNode;
  className?: string | undefined;
}

/** Backdrop plus the content column of one interior page. Server component. */
export function InteriorPage({ house, children, className }: InteriorPageProps) {
  return (
    <>
      <InteriorBackdrop house={house} />
      <div
        className={cx(
          "relative z-(--z-raised) mx-auto flex min-h-svh w-full max-w-5xl flex-col justify-start px-4 pt-[calc(4rem+var(--safe-top))] pb-8 sm:px-8 lg:py-16",
          className,
        )}
      >
        {children}
      </div>
    </>
  );
}
