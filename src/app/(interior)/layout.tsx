import type { ReactNode } from "react";

import { InteriorShell } from "@/components/interior/InteriorShell";

export default function InteriorLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <InteriorShell>{children}</InteriorShell>;
}
