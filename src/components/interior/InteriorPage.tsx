import type { ReactNode } from "react";

import type { HouseId } from "@/config/routes";
import type { FeedProjection } from "@/lib/projection";

import { InteriorBackdrop } from "./InteriorBackdrop";
import { InteriorStage } from "./InteriorStage";

export interface InteriorPageProps {
  house: HouseId;
  children: ReactNode;
  className?: string | undefined;
  /** The posts' feed for the wall of the posts room (docs/adr/0015). */
  feed?: FeedProjection | undefined;
  /**
   * The page is not the house's own (a post under /paylasimlar): it never shows the house's room
   * (docs/adr/0015). Defaults to the house's own page.
   */
  subpage?: boolean;
}

/**
 * Backdrop plus the content column of one interior page. Server component: the backdrop and the
 * content are rendered here and handed to `InteriorStage`, the client part that can show the
 * house's walkable room in their place (docs/adr/0013).
 */
export function InteriorPage({
  house,
  children,
  className,
  feed,
  subpage = false,
}: InteriorPageProps) {
  return (
    <InteriorStage
      house={house}
      backdrop={<InteriorBackdrop house={house} />}
      className={className}
      feed={feed}
      subpage={subpage}
    >
      {children}
    </InteriorStage>
  );
}
