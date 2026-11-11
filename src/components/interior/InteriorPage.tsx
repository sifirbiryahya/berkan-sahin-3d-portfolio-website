import type { ReactNode } from "react";

import type { HouseId } from "@/config/routes";

import { InteriorBackdrop } from "./InteriorBackdrop";
import { InteriorStage } from "./InteriorStage";

export interface InteriorPageProps {
  house: HouseId;
  children: ReactNode;
  className?: string | undefined;
}

/**
 * Backdrop plus the content column of one interior page. Server component: the backdrop and the
 * content are rendered here and handed to `InteriorStage`, the client part that can show the
 * house's walkable room in their place (docs/adr/0013).
 */
export function InteriorPage({ house, children, className }: InteriorPageProps) {
  return (
    <InteriorStage
      house={house}
      backdrop={<InteriorBackdrop house={house} />}
      className={className}
    >
      {children}
    </InteriorStage>
  );
}
