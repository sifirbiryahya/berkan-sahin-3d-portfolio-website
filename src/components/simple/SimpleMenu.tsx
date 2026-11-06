"use client";

import type { Route } from "next";
import Link from "next/link";

import { HOUSE_ICONS } from "@/components/interior/navIcons";
import { SceneFallback } from "@/components/scene/SceneFallback";
import { Button } from "@/components/ui/Button";
import { House as HomeIcon, type LucideIcon } from "@/components/ui/icons";
import { HOUSES, ROUTES } from "@/config/routes";
import { INTERACTION_TEXT } from "@/config/interaction";
import { SQUARE_MENU_ID, SIMPLE_TEXT } from "@/config/settings";
import { MAIN_CONTENT_ID } from "@/config/site";
import { useSettingsStore } from "@/store/settings";

const CARD_CLASS =
  "flex h-full min-h-20 items-center gap-4 rounded-xl glass-surface p-4 text-foreground transition-[border-color,background-color] duration-(--duration-base) ease-out-soft hover:border-secondary hover:bg-secondary/10 aria-[current=page]:border-secondary";

function Card({
  href,
  title,
  description,
  Icon,
  current = false,
}: {
  href: Route;
  title: string;
  description: string;
  Icon: LucideIcon;
  current?: boolean;
}) {
  return (
    <li>
      <Link href={href} aria-current={current ? "page" : undefined} className={CARD_CLASS}>
        <span className="grid size-12 shrink-0 place-items-center rounded-full border border-secondary/40 text-secondary">
          <Icon aria-hidden className="size-6" />
        </span>
        <span className="min-w-0">
          <span className="block font-serif text-lg font-semibold text-secondary">{title}</span>
          <span className="block text-sm text-foreground-muted">{description}</span>
        </span>
      </Link>
    </li>
  );
}

/** The square's menu in simple mode: a card per page, plain links (no walk), and the way back to 3D. */
export function SimpleMenu() {
  const openScene = () => {
    useSettingsStore.getState().setMode("3d");
    // The button goes away with the simple mode: keep the keyboard on the page, not on <body>.
    document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true });
  };

  return (
    <div className="pointer-events-auto mx-auto mt-6 flex w-full max-w-5xl flex-col items-start gap-4 pb-[max(1.5rem,var(--safe-bottom))]">
      <SceneFallback inline />
      <Button variant="primary" size="lg" onClick={openScene}>
        {SIMPLE_TEXT.openScene}
      </Button>
      <nav
        id={SQUARE_MENU_ID}
        tabIndex={-1}
        aria-label={INTERACTION_TEXT.navLabel}
        className="w-full outline-none"
      >
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Card
            href={ROUTES.square}
            title={SIMPLE_TEXT.home.title}
            description={SIMPLE_TEXT.home.description}
            Icon={HomeIcon}
            current
          />
          {HOUSES.map((house) => (
            <Card
              key={house.id}
              href={house.href}
              title={house.label}
              description={SIMPLE_TEXT.descriptions[house.id]}
              Icon={HOUSE_ICONS[house.id]}
            />
          ))}
        </ul>
      </nav>
    </div>
  );
}
