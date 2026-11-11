import { Mail, MapPin, Phone } from "@/components/ui/icons";
import type { Profile } from "@/content/schema";
import { mailHref, telHref } from "@/lib/contactLinks";

export interface ContactBlockProps {
  profile: Profile;
}

const LINK =
  "font-medium text-link underline underline-offset-4 hover:text-foreground focus-visible:rounded-sm";

/**
 * Where to reach the owner: the place, the e-mail address and the phone number as plain, visible
 * text (so they can be read, copied and printed) that is also a mailto: / tel: link.
 */
export function ContactBlock({ profile }: ContactBlockProps) {
  const { email, phone } = profile.contact;
  return (
    <ul className="space-y-3 text-sm text-foreground">
      <li className="flex items-center gap-3">
        <MapPin aria-hidden className="size-4 shrink-0 text-secondary" />
        <span>
          <span className="sr-only">Konum: </span>
          {profile.location}
        </span>
      </li>
      <li className="flex items-center gap-3">
        <Mail aria-hidden className="size-4 shrink-0 text-secondary" />
        <span className="min-w-0">
          <span className="sr-only">E-posta: </span>
          <a href={mailHref(email)} className={`${LINK} break-all`}>
            {email}
          </a>
        </span>
      </li>
      <li className="flex items-center gap-3">
        <Phone aria-hidden className="size-4 shrink-0 text-secondary" />
        <span>
          <span className="sr-only">Telefon: </span>
          <a href={telHref(phone)} className={LINK}>
            {phone}
          </a>
        </span>
      </li>
    </ul>
  );
}
