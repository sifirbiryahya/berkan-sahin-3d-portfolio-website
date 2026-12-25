"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { HOUSE_ICONS } from "@/components/interior/navIcons";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { House as HomeIcon, type LucideIcon } from "@/components/ui/icons";
import { HOME_LINK_LABEL, INTERACTION_TEXT, houseLinkLabel } from "@/config/interaction";
import { HOUSES, ROUTES, type HouseId } from "@/config/routes";
import { SCENE_ROUTE } from "@/config/scene";
import { SQUARE_MENU_ID } from "@/config/settings";
import { useSceneStore } from "@/store/scene";
import { cx } from "@/lib/cx";

import { DistrictMenu } from "./DistrictMenu";
import { BAR_ITEM_CLASS } from "./squareMenuStyle";
import { useHouseLink, type WalkTarget } from "./useHouseLink";

interface BarItemProps {
  target: WalkTarget;
  href: Route;
  label: string;
  /** Names the walk; the plain label names the link when the scene does not run. */
  walkLabel: string;
  Icon: LucideIcon;
  current?: boolean;
}

/** One entry of the bar: a real link that walks the character there when the scene is running. */
function BarItem({ target, href, label, walkLabel, Icon, current = false }: BarItemProps) {
  const { highlighted, handlers } = useHouseLink(target);
  // The long name promises a walk: only while the scene runs does the link do that.
  const walks = useSceneStore((state) => state.status === "ready");
  return (
    <li className="flex min-w-0 flex-1">
      <Link
        href={href}
        aria-label={walks ? walkLabel : undefined}
        aria-current={current ? "page" : undefined}
        data-highlighted={highlighted}
        data-target={target}
        className={cx(BAR_ITEM_CLASS)}
        {...handlers}
      >
        <Icon aria-hidden className="size-5 shrink-0 text-secondary" />
        <span className="bar-icons:sr-only">{label}</span>
      </Link>
    </li>
  );
}

const ICON_BY_HOUSE: Record<HouseId, LucideIcon> = HOUSE_ICONS;

/**
 * The bar at the bottom of "/" (docs/design/01): Ana Sayfa and a link to each interior page. They
 * are real links, always present, so the site works without WebGL, without a pointer and for
 * screen readers. While the 3D scene runs, a plain click walks the character to the house (or to
 * the middle of the square) and in, instead of jumping to the page; Tab and Enter do the same.
 * While the scene runs the bar also holds "Bölgeler", the way to the districts (docs/adr/0019).
 */
export function SquareMenu() {
  const pathname = usePathname();
  return (
    // A box the size of the window: the container the bar's `bar-*` variants measure (globals.css).
    <div className="pointer-events-none fixed inset-0 z-(--z-sticky) [container:screen/size]">
      <nav
        id={SQUARE_MENU_ID}
        // The second skip link ("3D meydanı atla") lands here; focus moves to the bar, not to a link.
        tabIndex={-1}
        aria-label={INTERACTION_TEXT.navLabel}
        className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center px-[max(0.75rem,var(--safe-left))] pt-3 pb-[max(0.75rem,var(--safe-bottom))] outline-none sm:px-[max(1rem,var(--safe-left))] sm:pt-4 sm:pb-[max(1rem,var(--safe-bottom))]"
      >
        <GlassPanel
          padding="none"
          className="pointer-events-auto w-full max-w-3xl p-1.5 min-[360px]:p-2"
        >
          <ul className="flex gap-1">
            <BarItem
              target="home"
              href={ROUTES.square}
              label={INTERACTION_TEXT.homeLabel}
              walkLabel={HOME_LINK_LABEL}
              Icon={HomeIcon}
              current={pathname === SCENE_ROUTE}
            />
            {HOUSES.map((house) => (
              <BarItem
                key={house.id}
                target={house.id}
                href={house.href}
                label={house.label}
                walkLabel={houseLinkLabel(house.label)}
                Icon={ICON_BY_HOUSE[house.id]}
              />
            ))}
            <DistrictMenu />
          </ul>
        </GlassPanel>
      </nav>
    </div>
  );
}
