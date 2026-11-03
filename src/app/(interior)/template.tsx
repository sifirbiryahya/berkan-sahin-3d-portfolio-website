import type { ReactNode } from "react";

import { PageFade } from "@/components/interior/PageFade";

/** A template remounts on every navigation, which is what replays the page fade. */
export default function InteriorTemplate({ children }: Readonly<{ children: ReactNode }>) {
  return <PageFade>{children}</PageFade>;
}
