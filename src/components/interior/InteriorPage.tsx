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
          "relative z-(--z-raised) mx-auto flex min-h-dvh w-full max-w-6xl flex-col justify-center px-4 py-8 sm:px-8 lg:py-12",
          className,
        )}
      >
        {children}
      </div>
    </>
  );
}
