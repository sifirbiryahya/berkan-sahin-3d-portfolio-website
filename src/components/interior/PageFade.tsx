"use client";

import { LazyMotion, domAnimation } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useState, type ReactNode } from "react";

import { PAGE_FADE_DURATION_S, PAGE_FADE_EASE } from "@/config/motion";
import { useMotionPreference } from "@/lib/useMotionPreference";
import { useNavigationStore } from "@/store/navigation";

/**
 * Set after the first mount. The very first render (the server HTML and its hydration) must not
 * start at opacity 0, or the content would be invisible until JavaScript ran and LCP would wait
 * for it. Later mounts come from client-side navigation, where the fade is wanted.
 */
let hasMounted = false;

/** Basic fade-in for interior pages; rendered by template.tsx, which remounts on navigation. */
export function PageFade({ children }: Readonly<{ children: ReactNode }>) {
  const reduceMotion = useMotionPreference();
  // The door transition brings the page in under its own light: no second fade on top of it. Read
  // once, when this page mounts (the machine is still in its sequence then, even though the route
  // has already changed).
  const [fadeIn] = useState(() => hasMounted && useNavigationStore.getState().sequence === null);

  useEffect(() => {
    hasMounted = true;
  }, []);

  return (
    <LazyMotion features={domAnimation} strict>
      <m.div
        initial={fadeIn ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        transition={{ duration: reduceMotion ? 0 : PAGE_FADE_DURATION_S, ease: PAGE_FADE_EASE }}
      >
        {children}
      </m.div>
    </LazyMotion>
  );
}
