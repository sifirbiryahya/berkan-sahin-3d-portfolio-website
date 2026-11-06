import { useMemo } from "react";

import { qualityPlan, type QualityPlan } from "@/config/quality";
import { useSceneStore } from "@/store/scene";
import { useSettingsStore } from "@/store/settings";

/** The plan as it is right now, read without subscribing (event handlers, effects). */
export function readQualityPlan(): QualityPlan {
  const { qualityOverride, touch } = useSceneStore.getState();
  return qualityPlan({
    setting: useSettingsStore.getState().quality,
    override: qualityOverride,
    touch,
  });
}

/**
 * What decides the tier right now: the "Kalite" setting, the URL override and the kind of device,
 * as a plan (locked or not, which automatic steps are allowed). Follows all three live.
 */
export function useQualityPlan(): QualityPlan {
  const setting = useSettingsStore((state) => state.quality);
  const override = useSceneStore((state) => state.qualityOverride);
  const touch = useSceneStore((state) => state.touch);
  return useMemo(() => qualityPlan({ setting, override, touch }), [setting, override, touch]);
}
