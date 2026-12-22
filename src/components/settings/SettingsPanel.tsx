"use client";

import Link from "next/link";
import { useEffect, useId, useRef, type KeyboardEvent, type RefObject } from "react";
import { createPortal } from "react-dom";

import {
  focusWhenPageFree,
  holdPageInert,
  SETTINGS_INERT_HOLDER,
} from "@/components/scene/pageInert";
import { isSimpleModeReason, simpleReasonForMode } from "@/components/scene/simpleDecision";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { X } from "@/components/ui/icons";
import { MUSIC, MUSIC_TEXT } from "@/config/audio";
import { ROUTES } from "@/config/routes";
import { SETTINGS_TEXT } from "@/config/settings";
import { trapTab } from "@/lib/focusTrap";
import { useMusicStore } from "@/store/music";
import { useSceneStore } from "@/store/scene";
import { useSettingsStore } from "@/store/settings";

import { ChoiceGroup } from "./ChoiceGroup";
import { markSettingsLinkFollowed } from "./followedLink";
import { RangeField } from "./RangeField";
import { SwitchField } from "./SwitchField";

const INERT_HOLDER = SETTINGS_INERT_HOLDER;

export interface SettingsPanelProps {
  open: boolean;
  onClose: () => void;
  /** The control that opened the panel: it gets the focus back when the panel closes. */
  returnFocusRef: RefObject<HTMLElement | null>;
}

/**
 * The settings dialog: `role="dialog"` and `aria-modal`, named by its title and described by its
 * subtitle. While it is open the page behind it is inert (holdPageInert), Tab stays inside it
 * (trapTab), Escape and a press outside the panel close it, and the focus goes back to the
 * control that opened it. It is portalled to <body>, outside the page that is made inert.
 */
export function SettingsPanel({ open, onClose, returnFocusRef }: SettingsPanelProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const quality = useSettingsStore((state) => state.quality);
  const motion = useSettingsStore((state) => state.motion);
  const mode = useSettingsStore((state) => state.mode);
  const hints = useSettingsStore((state) => state.hints);
  const letterKeys = useSettingsStore((state) => state.letterKeys);
  const timeOfDay = useSettingsStore((state) => state.timeOfDay);
  const music = useSettingsStore((state) => state.music);
  const musicVolume = useSettingsStore((state) => state.musicVolume);
  const musicUnavailable = useMusicStore((state) => state.unavailable);
  const fixedVolume = useMusicStore((state) => state.fixedVolume);
  const {
    setQuality,
    setMotion,
    setMode,
    setHints,
    setLetterKeys,
    setTimeOfDay,
    setMusic,
    setMusicVolume,
  } = useSettingsStore.getState();

  useEffect(() => {
    if (!open) return undefined;
    // The saved values are what the controls must show, whichever page this is opened on.
    useSettingsStore.getState().hydrate();
    const returnTo = returnFocusRef.current;
    holdPageInert(INERT_HOLDER, true);
    // The scene behind the dialog rests (no frames, out of reach) until it closes.
    useSceneStore.getState().setPaused(true);
    dialogRef.current?.focus();

    // A press that starts and ends outside the panel (the backdrop) closes it. It closes on the
    // click, not on the press: closing on pointerdown would hand the focus back to the gear and
    // the browser's own mousedown handling would then drop it on <body>.
    let pressStartedOutside = false;
    const isOutside = (target: EventTarget | null) =>
      target instanceof Node && dialogRef.current !== null && !dialogRef.current.contains(target);
    const onPointerDown = (event: PointerEvent) => {
      pressStartedOutside = isOutside(event.target);
    };
    const onClick = (event: MouseEvent) => {
      if (pressStartedOutside && isOutside(event.target)) onClose();
      pressStartedOutside = false;
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("click", onClick);
      // The page must be free again before the focus goes back to a control inside it.
      holdPageInert(INERT_HOLDER, false);
      useSceneStore.getState().setPaused(false);
      if (returnTo) {
        returnTo.focus();
        // The loading screen may hold the page (simple mode was just switched off): then the button
        // cannot take the focus yet, and gets it when the page is free.
        if (document.activeElement === null || document.activeElement === document.body) {
          focusWhenPageFree(returnTo);
        }
      }
    };
  }, [open, onClose, returnFocusRef]);

  if (!open || typeof document === "undefined") return null;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      // Not also "cancel the walk" (WalkStatus listens on the document for Escape).
      event.stopPropagation();
      event.preventDefault();
      onClose();
      return;
    }
    if (dialogRef.current) trapTab(event, dialogRef.current);
  };

  // "On" means the square runs without the 3D scene, whether the visitor chose it or the device did.
  const simpleOn = isSimpleModeReason(simpleReasonForMode(mode));
  const toggleSimple = (on: boolean) => {
    if (on) {
      setMode("simple");
      return;
    }
    // Off: back to "auto" unless "auto" would switch it on again (a weak device): then 3D, on purpose.
    setMode(simpleReasonForMode("auto") === "device" ? "3d" : "auto");
  };

  return createPortal(
    <div className="fixed inset-0 z-(--z-popover) flex items-center justify-center bg-background/70 p-4">
      <GlassPanel
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        padding="lg"
        className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto overscroll-contain outline-none"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="font-serif text-2xl font-semibold text-secondary">
              {SETTINGS_TEXT.title}
            </h2>
            <p id={descriptionId} className="mt-1 text-sm text-foreground-muted">
              {SETTINGS_TEXT.description}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={SETTINGS_TEXT.close}
            className="inline-grid size-11 shrink-0 place-items-center rounded-full border border-secondary/40 text-secondary transition-[background-color,border-color] duration-(--duration-base) ease-out-soft hover:border-secondary hover:bg-secondary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <div className="mt-6 flex flex-col gap-6">
          <ChoiceGroup
            legend={SETTINGS_TEXT.quality.legend}
            help={SETTINGS_TEXT.quality.help}
            choices={SETTINGS_TEXT.quality.choices}
            value={quality}
            onChange={setQuality}
          />
          <ChoiceGroup
            legend={SETTINGS_TEXT.motion.legend}
            help={SETTINGS_TEXT.motion.help}
            choices={SETTINGS_TEXT.motion.choices}
            value={motion}
            onChange={setMotion}
          />
          <ChoiceGroup
            legend={SETTINGS_TEXT.timeOfDay.legend}
            help={SETTINGS_TEXT.timeOfDay.help}
            choices={SETTINGS_TEXT.timeOfDay.choices}
            value={timeOfDay}
            onChange={setTimeOfDay}
          />
          <SwitchField
            label={SETTINGS_TEXT.simple.label}
            help={SETTINGS_TEXT.simple.help}
            checked={simpleOn}
            onChange={toggleSimple}
          />
          <SwitchField
            label={SETTINGS_TEXT.hints.label}
            help={SETTINGS_TEXT.hints.help}
            checked={hints}
            onChange={setHints}
          />
          <SwitchField
            label={SETTINGS_TEXT.letterKeys.label}
            help={SETTINGS_TEXT.letterKeys.help}
            checked={letterKeys}
            onChange={setLetterKeys}
          />
          {/* Music that cannot play here (its file is missing) is not offered (docs/adr/0018). */}
          {musicUnavailable ? null : (
            <SwitchField
              label={MUSIC_TEXT.label}
              help={MUSIC_TEXT.help}
              checked={music}
              onChange={setMusic}
            />
          )}
          {musicUnavailable ? null : fixedVolume ? (
            // The device sets the volume itself (iOS ignores it): a slider would do nothing.
            <p className="text-sm text-foreground-muted">{MUSIC_TEXT.fixedVolume}</p>
          ) : (
            <RangeField
              label={MUSIC_TEXT.volume}
              value={musicVolume}
              min={MUSIC.minVolume}
              max={MUSIC.maxVolume}
              step={MUSIC.volumeStep}
              valueText={MUSIC_TEXT.volumeText}
              disabled={!music}
              onChange={setMusicVolume}
            />
          )}
        </div>

        {/* The CC BY models must be credited where a visitor can find them (docs/adr/0023). */}
        <p className="mt-6 border-t border-border pt-4 text-sm">
          <Link
            href={ROUTES.credits}
            prefetch={false}
            onClick={(event) => {
              // With a modifier key the link opens elsewhere and this page stays.
              const elsewhere = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
              markSettingsLinkFollowed(!elsewhere);
              onClose();
            }}
            className="inline-flex min-h-11 items-center font-medium text-link underline underline-offset-4 hover:text-foreground focus-visible:rounded-sm"
          >
            {SETTINGS_TEXT.creditsLink}
          </Link>
        </p>
      </GlassPanel>
    </div>,
    document.body,
  );
}
