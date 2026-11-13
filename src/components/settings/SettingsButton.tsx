"use client";

import { useCallback, useRef, useState } from "react";

import { MusicToggle } from "@/components/audio/MusicToggle";
import { IconButton } from "@/components/ui/IconButton";
import { Settings } from "@/components/ui/icons";
import { SETTINGS_TEXT } from "@/config/settings";

import { SettingsPanel } from "./SettingsPanel";

/**
 * The gear that opens the settings dialog, with the quick music switch beside it (docs/adr/0018).
 * It is fixed to a corner by the caller (`className` positions the wrapper); the dialog itself is
 * portalled, so it is the same on every page.
 */
export function SettingsButton({ className }: Readonly<{ className?: string }>) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);

  return (
    // data-js-only: a dead control without scripts, so globals.css and the <noscript> style hide it there.
    <div className={className} data-js-only data-modal-inert>
      <div className="pointer-events-auto flex gap-1 rounded-full glass-surface p-0.5">
        <MusicToggle />
        <IconButton
          ref={buttonRef}
          icon={Settings}
          label={SETTINGS_TEXT.openLabel}
          pressed={open}
          aria-haspopup="dialog"
          onClick={() => setOpen((value) => !value)}
        />
      </div>
      <SettingsPanel open={open} onClose={close} returnFocusRef={buttonRef} />
    </div>
  );
}
