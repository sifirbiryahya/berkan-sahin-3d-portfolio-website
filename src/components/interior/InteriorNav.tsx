"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";

import { ArrowLeft } from "@/components/ui/icons";
import { HOUSES } from "@/config/routes";
import { cx } from "@/lib/cx";
import { isActivePath } from "@/lib/nav";

import { BackToSquareLink } from "./BackToSquareLink";
import { HOUSE_ICONS } from "./navIcons";
import { useKeepFocusAboveBar } from "./useKeepFocusAboveBar";

const ITEM =
  "flex min-h-14 w-full min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg border px-1 py-2 text-center text-xs nav-icons:max-lg:px-0 " +
  "transition-[background-color,border-color,color] duration-(--duration-base) ease-out-soft " +
  "lg:min-h-12 lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:py-3 lg:text-left lg:text-base";
const ITEM_IDLE =
  "border-transparent text-foreground hover:border-border-strong hover:bg-secondary/10";
const ITEM_ACTIVE = "border-secondary bg-secondary/20 text-secondary-200";
const BACK_LINK =
  "border-transparent text-foreground hover:border-border-strong hover:bg-secondary/10 lg:border-secondary lg:text-secondary";
const ICON = "size-5 shrink-0";
/** The tab bar's words go to screen readers alone where five of them do not fit (large text). */
const LABEL = "nav-icons:max-lg:sr-only";

/**
 * Interior page menu. One element, two layouts: a left sidebar from `lg` up and a bottom tab bar
 * below it, icons only when the text is too large for five words beside each other. This is the only client part of the shell: it needs the pathname for the active item.
 */
export function InteriorNav() {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  useKeepFocusAboveBar(navRef);

  return (
    <nav ref={navRef} aria-label="Sayfalar" className="@container/interior-nav lg:flex lg:flex-1">
      <ul className="flex gap-1 lg:w-full lg:flex-col lg:gap-2">
        {HOUSES.map((house) => {
          const Icon = HOUSE_ICONS[house.id];
          const active = isActivePath(pathname, house.href);
          return (
            <li key={house.id} className="flex flex-1 lg:flex-none nav-icons:max-lg:min-w-0">
              <Link
                href={house.href}
                aria-current={active ? "page" : undefined}
                className={cx(ITEM, active ? ITEM_ACTIVE : ITEM_IDLE)}
              >
                <Icon aria-hidden className={ICON} />
                <span className={LABEL}>{house.label}</span>
              </Link>
            </li>
          );
        })}
        <li className="flex flex-1 lg:mt-auto lg:flex-none nav-icons:max-lg:min-w-0">
          <BackToSquareLink className={cx(ITEM, BACK_LINK)}>
            <ArrowLeft aria-hidden className={ICON} />
            <span aria-hidden className="lg:hidden nav-icons:max-lg:hidden">
              Meydan
            </span>
            <span className="sr-only lg:not-sr-only">Meydana Dön</span>
          </BackToSquareLink>
        </li>
      </ul>
    </nav>
  );
}
