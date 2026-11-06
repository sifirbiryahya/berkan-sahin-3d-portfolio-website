import { useEffect, useRef } from "react";

import { settingChange } from "@/config/quality";
import type { QualitySetting } from "@/config/settings";
import { useSceneStore } from "@/store/scene";
import { useSettingsStore } from "@/store/settings";

/**
 * Carries the "Kalite" setting into the running scene. The starting tier is decided before the
 * scene mounts (SceneHost, `qualityPlan`); this follows the setting from then on: a manual tier
 * applies at once and stays (the guard no longer steps it, `useResourceTier` rebuilds what the tier
 * builds in), "Otomatik" keeps the current tier and hands it back to the frame rate. A change made
 * here replaces the `?quality=` override of the URL.
 */
export function QualityController() {
  const setting = useSettingsStore((state) => state.quality);
  const seen = useRef<QualitySetting | null>(null);

  useEffect(() => {
    const { qualityOverride, touch, quality, setOverrides, setQuality, fxOff } =
      useSceneStore.getState();
    const change = settingChange({
      previous: seen.current,
      setting,
      override: qualityOverride,
      touch,
      current: quality,
    });
    seen.current = setting;
    if (change.dropOverride) setOverrides({ quality: null, fxOff });
    if (change.quality !== null) setQuality(change.quality);
  }, [setting]);

  return null;
}
