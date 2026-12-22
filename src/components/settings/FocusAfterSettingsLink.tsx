"use client";

import { useEffect } from "react";

import { MAIN_CONTENT_ID } from "@/config/site";

import { takeSettingsLinkFollowed } from "./followedLink";

/**
 * On a page the settings panel links to: moves the focus to the page's content when it was opened
 * from there (WCAG 2.4.3). Opened any other way, the page leaves the focus alone.
 */
export function FocusAfterSettingsLink() {
  useEffect(() => {
    if (takeSettingsLinkFollowed()) document.getElementById(MAIN_CONTENT_ID)?.focus();
  }, []);
  return null;
}
