import { FileText, Mail, MessageCircle, User, type LucideIcon } from "@/components/ui/icons";
import type { HouseId } from "@/config/routes";

/** Menu icon of each interior page. */
export const HOUSE_ICONS: Record<HouseId, LucideIcon> = {
  about: User,
  cv: FileText,
  posts: MessageCircle,
  contact: Mail,
};
