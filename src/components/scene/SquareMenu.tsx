import Link from "next/link";

import { HOUSE_ICONS } from "@/components/interior/navIcons";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { HOUSES } from "@/config/routes";

/**
 * The 2D menu of "/": real links to the four interior pages, always present. The 3D scene is
 * decorative and cannot be operated by keyboard or screen reader yet, and some visitors have no
 * WebGL, so this menu is the dependable way into the site (docs/PLAN.md section 4.1, point 5).
 * It sits at the bottom of the viewport like the bar in docs/design/01. Server component.
 */
export function SquareMenu() {
  return (
    <nav
      aria-label="Sayfalar"
      className="pointer-events-auto fixed inset-x-0 bottom-0 flex justify-center p-3 sm:p-4"
    >
      <GlassPanel padding="none" className="w-full max-w-2xl p-2">
        <ul className="flex gap-1">
          {HOUSES.map((house) => {
            const Icon = HOUSE_ICONS[house.id];
            return (
              <li key={house.id} className="flex flex-1">
                <Link
                  href={house.href}
                  className="flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-lg border border-transparent px-2 py-2 text-center text-xs text-foreground transition-[background-color,border-color] duration-(--duration-base) ease-out-soft hover:border-border-strong hover:bg-secondary/10 sm:flex-row sm:gap-2 sm:text-sm"
                >
                  <Icon aria-hidden className="size-5 shrink-0 text-secondary" />
                  <span>{house.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </GlassPanel>
    </nav>
  );
}
