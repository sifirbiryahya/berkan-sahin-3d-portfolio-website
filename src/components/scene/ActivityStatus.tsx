"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { PersonStanding } from "@/components/ui/icons";
import {
  ACTIVITY_TEXT,
  NOTICE_SHOWN_MS,
  STAND_UP_ATTRIBUTE,
  STAND_UP_TEXT,
} from "@/config/usables";
import { useActivityStore, type ActivityState } from "@/store/activity";
import { useBarMenuStore } from "@/store/barMenu";
import { useSceneStore } from "@/store/scene";

import { ACTIVITY_MENU_ATTRIBUTE, ActivityMenu, activityMenuOrPage } from "./ActivityControls";
import { BalloonGameHud } from "./BalloonGameHud";
import { DistrictLoading } from "./DistrictLoading";
import { useFocusHandOff } from "./useFocusHandOff";

type Announced = Pick<ActivityState, "active" | "completed"> &
  Partial<Pick<ActivityState, "notice">>;

/**
 * What a screen reader hears when the character's activity changes, or null when nothing is to be
 * said: a seat taken or an apparatus started ("Tahterevalliye binildi."), a route that ran to its end
 * ("Kaydıraktan kayıldı."), standing up ("Kalkıldı."), or why a thing cannot be used now.
 */
export function activityAnnouncement(state: Announced, previous: Announced): string | null {
  if (state.notice && state.notice.count !== previous.notice?.count) {
    return state.notice.text;
  }
  const finished = state.completed !== null && state.completed.count !== previous.completed?.count;
  if (finished) return state.completed?.doneText ?? null;
  // A new seat or apparatus, also straight from another one (reduced motion moves in one frame).
  if (state.active !== null && state.active.id !== previous.active?.id)
    return state.active.startText;
  if (state.active === null && previous.active !== null) {
    return previous.active.endText ?? STAND_UP_TEXT;
  }
  return null;
}

/** The notice to show: the last one, for a while after it was given or until what it waits for begins. */
function useNotice(ready: boolean): string | null {
  const notice = useActivityStore((state) => state.notice);
  // One given before this page was opened (the visitor was in a house since) is over already.
  const [over, setOver] = useState(() => useActivityStore.getState().notice?.count ?? 0);
  const count = notice?.count ?? 0;
  useEffect(() => {
    if (count === 0) return undefined;
    const timer = setTimeout(() => setOver(count), NOTICE_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [count]);
  useEffect(
    () =>
      useActivityStore.subscribe((state, previous) => {
        // Boarded: why the character was waiting is no longer true.
        const began = state.active !== null && state.active.id !== previous.active?.id;
        const old = state.notice?.count === previous.notice?.count;
        if (began && old) setOver(state.notice?.count ?? 0);
      }),
    [],
  );
  return ready && notice !== null && over !== notice.count ? notice.text : null;
}

function standUp(): void {
  useActivityStore.getState().requestStand();
}

/**
 * The status of the character's activity (docs/adr/0019, 12C): a polite live region that says what
 * it does (WCAG 4.1.3), and, while it sits, uses an apparatus or drives the boat, a "Kalk" button
 * ("İn" for the boat, also out at sea) above the bar that ends it (Escape does the same, unless
 * something else used the key first). The name of the thing in use is written above the button; it
 * is plain text, outside the live region and the button's name, so it is not announced twice.
 */
export function ActivityStatus() {
  const ready = useSceneStore((state) => state.status === "ready");
  const active = useActivityStore((state) => state.active);
  const districtListOpen = useBarMenuStore((state) => state.districtListOpen);
  const [message, setMessage] = useState<{ text: string; id: number }>({ text: "", id: 0 });
  const shown = ready && active !== null;
  const notice = useNotice(ready);
  const standUpPanel = useRef<HTMLDivElement>(null);
  const standUpButton = useRef<HTMLButtonElement>(null);
  const focusLeave = active?.focusLeave === true;
  // Gone while it had the focus (stood up, or a route ran to its end): the focus goes to "Aletler".
  // Only once it is really gone: a refused request (a dialog, a transition) leaves it where it is.
  useFocusHandOff(shown, standUpPanel, activityMenuOrPage);

  // A ride of the fun fair boarded from the "Aletler" menu (which stays, the character is still in the
  // district): the focus goes on to the ride's "İn" button, as it does for the boat.
  useEffect(() => {
    if (!shown || !focusLeave) return;
    const menu = document.querySelector<HTMLElement>(`[${ACTIVITY_MENU_ATTRIBUTE}]`);
    if (menu !== null && document.activeElement === menu) {
      standUpButton.current?.focus({ preventScroll: true });
    }
  }, [shown, focusLeave]);

  useEffect(() => {
    if (!ready) return undefined;
    return useActivityStore.subscribe((state, previous) => {
      const text = activityAnnouncement(state, previous);
      if (text !== null) setMessage((last) => ({ text, id: last.id + 1 }));
    });
  }, [ready]);

  useEffect(() => {
    if (!shown) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      // The list of the bar and the settings dialog use Escape first (they prevent its default).
      if (event.key !== "Escape" || event.defaultPrevented) return;
      standUp();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [shown]);

  return (
    <>
      <div aria-live="polite" aria-atomic="true" data-testid="activity-status" className="sr-only">
        <span key={message.id}>{message.text}</span>
      </div>
      {/* Above the bar, at its right end: "Aletler" in a district with things to use, "Kalk" while
          the character uses one. Not in the bar itself, which has no room for them on a phone.
          Below the `lg` width the bar reaches the group's corner: while the "Bölgeler" list is open
          the group is invisible (not drawn, not focusable) instead of showing through the glass. It
          stays mounted, so nothing is handed the focus as if it had gone. */}
      {/* A box the size of the window: the container the variants of globals.css measure. */}
      <div className="pointer-events-none fixed inset-0 z-(--z-raised) [container:screen/size]">
        <div
          data-activity-group
          className={[
            // With large text the buttons go one above the other instead of off the screen (WCAG 1.4.4).
            "pointer-events-none absolute right-[max(0.75rem,var(--safe-right))] bottom-[max(7rem,calc(var(--safe-bottom)+6.5rem))] flex max-w-[calc(100vw-1.5rem)] flex-wrap items-end justify-end gap-2 *:pointer-events-auto has-data-activity-name:[--activity-name-height:1.5rem] sm:right-[max(1rem,var(--safe-right))] bar-icons:bottom-[max(5rem,calc(var(--safe-bottom)+4.5rem))]",
            districtListOpen ? "max-lg:invisible" : "",
          ].join(" ")}
        >
          {/* Over the buttons, one above the other: a notice and the panel of the balloon game. They
            end below the sound and settings buttons however tall the buttons under them are (large text,
            WCAG 1.4.4): the panel then scrolls. On a low screen a notice stands beside
            the buttons and the panel takes the top left corner. */}
          <div className="pointer-events-none! absolute right-0 bottom-full mb-2 flex max-h-[max(3.25rem,calc(100svh-100%-max(7rem,calc(var(--safe-bottom)+6.5rem))-4.5rem))] flex-col items-end gap-2 *:pointer-events-auto low-screen:static low-screen:mb-0 low-screen:max-h-none">
            {notice !== null ? (
              // The live region says it, this is for the eye.
              <GlassPanel
                aria-hidden
                data-activity-notice
                padding="none"
                className="w-max max-w-[min(20rem,calc(100vw-1.5rem))] px-3 py-2 text-sm text-foreground"
              >
                {notice}
              </GlassPanel>
            ) : null}
            <BalloonGameHud />
          </div>
          <DistrictLoading />
          <ActivityMenu />
          {shown ? (
            <GlassPanel
              {...{ [STAND_UP_ATTRIBUTE]: "" }}
              padding="none"
              // Wide enough for the longest name, so "Aletler" does not move from one thing to the
              // next; a share of the screen at most, so enlarged text does not widen it further.
              className="flex min-w-[min(8.5rem,35vw)] flex-col p-1 icon-buttons:min-w-0 low-screen:p-0.5"
              ref={standUpPanel}
            >
              {/* A long name is cut off instead of widening the group off a narrow screen. */}
              <p
                data-activity-name
                lang={active?.labelLang}
                className="max-w-40 self-center truncate px-2 pt-0.5 pb-1 text-xs font-semibold text-foreground-muted icon-buttons:max-w-28 lowest-screen:sr-only"
              >
                {active?.label}
              </p>
              <Button
                ref={standUpButton}
                variant="secondary"
                size="md"
                aria-label={active?.leave?.label ?? ACTIVITY_TEXT.standUpLabel}
                leadingIcon={<PersonStanding aria-hidden className="size-4" />}
                className="icon-buttons:px-3 low-screen:min-h-8"
                onClick={standUp}
              >
                <span className="icon-buttons:sr-only">
                  {active?.leave?.text ?? ACTIVITY_TEXT.standUp}
                </span>
              </Button>
            </GlassPanel>
          ) : null}
        </div>
      </div>
    </>
  );
}
