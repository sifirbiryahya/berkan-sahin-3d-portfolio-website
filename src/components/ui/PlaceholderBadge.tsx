import { UI_TEXT } from "@/config/ui";

import { Badge } from "./Badge";

/** Marks sample content that real content has not replaced yet. */
export function PlaceholderBadge() {
  return <Badge variant="neutral">{UI_TEXT.placeholderBadge}</Badge>;
}
