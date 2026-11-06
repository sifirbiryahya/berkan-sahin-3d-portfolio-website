import { QUALITY_NEXT_LOAD_NOTE } from "./quality";
import type { HouseId } from "./routes";

/**
 * Visitor settings (stage 9): keys, allowed values, defaults, the storage format and every Turkish
 * string of the settings panel and of the simple mode. Plain data, no React and no three types.
 * There is no sound option on purpose: the site has no sound.
 */

export const QUALITY_SETTING_VALUES = ["auto", "low", "medium", "high"] as const;
export type QualitySetting = (typeof QUALITY_SETTING_VALUES)[number];

export const MOTION_SETTING_VALUES = ["system", "reduce"] as const;
export type MotionSetting = (typeof MOTION_SETTING_VALUES)[number];

export const MODE_SETTING_VALUES = ["auto", "simple", "3d"] as const;
export type ModeSetting = (typeof MODE_SETTING_VALUES)[number];

export interface SettingsValues {
  quality: QualitySetting;
  motion: MotionSetting;
  mode: ModeSetting;
  /** Show the control hints ("Sağ tık → Hedef seç"). */
  hints: boolean;
}

export const DEFAULT_SETTINGS: SettingsValues = {
  quality: "auto",
  motion: "system",
  mode: "auto",
  hints: true,
};

/**
 * localStorage entry. The version is part of the key and of the payload: a format change bumps it
 * and old data is then ignored (the defaults apply) instead of being misread.
 */
export const SETTINGS_STORAGE = {
  key: "berkan-portfolio:settings",
  version: 1,
} as const;

/**
 * Simple mode starts by itself on a device with at most this much memory (GB, `navigator.deviceMemory`,
 * which browsers round to a power of two) or when the visitor asked to save data.
 */
export const SIMPLE_MODE_MAX_DEVICE_MEMORY_GB = 2;

/** Why the square runs without the 3D scene (null: it does not). "unsupported" is a real failure. */
export type SimpleReason = "unsupported" | "setting" | "device";

/** Value of the `data-motion` attribute on <html> while the reduced-motion setting is on. */
export const MOTION_ATTRIBUTE = { name: "data-motion", reduce: "reduce" } as const;

/** Id of the <nav> of the square (the second skip link targets it). */
export const SQUARE_MENU_ID = "meydan-menusu";
/** Id of the region that describes the square in words. */
export const SQUARE_REGION_ID = "meydan-aciklamasi";

export interface Choice<T extends string> {
  readonly value: T;
  readonly label: string;
}

export const SETTINGS_TEXT = {
  openLabel: "Ayarlar",
  title: "Ayarlar",
  description: "Tercihleriniz yalnızca bu tarayıcıda saklanır.",
  close: "Kapat",
  quality: {
    legend: "Kalite",
    help: `Düşük kalite daha az güç harcar. Otomatik, cihazınızın hızına göre kendini ayarlar. ${QUALITY_NEXT_LOAD_NOTE}`,
    choices: [
      { value: "auto", label: "Otomatik" },
      { value: "low", label: "Düşük" },
      { value: "medium", label: "Orta" },
      { value: "high", label: "Yüksek" },
    ] satisfies readonly Choice<QualitySetting>[],
  },
  motion: {
    legend: "Hareketi azalt",
    help: "Açıkken dalgalar, kamera ve geçişler sakinleşir. Sistem, cihazınızın ayarını izler.",
    choices: [
      { value: "system", label: "Sistem" },
      { value: "reduce", label: "Açık" },
    ] satisfies readonly Choice<MotionSetting>[],
  },
  simple: {
    label: "Basit mod",
    help: "3D meydan yerine sayfaların kart listesini gösterir; 3D dosyaları indirilmez.",
  },
  hints: {
    label: "Kontrol ipuçları",
    help: "Meydanda kısa kullanım ipuçlarını gösterir.",
  },
} as const;

export const SKIP_LINKS = {
  toContent: "İçeriğe geç",
  toMenu: "3D meydanı atla → menüye geç",
} as const;

/** Text alternative of the square (the canvas itself is hidden from assistive technology). */
export const SQUARE_REGION_TEXT = {
  label: "Meydan",
  body: "Dört evin çevrelediği meydan: Hakkımda, CV, Paylaşımlar ve İletişim evleri. 3D sahne yalnızca görseldir; tüm sayfalara menüden ulaşabilirsiniz.",
} as const;

export const SIMPLE_TEXT = {
  menuLabel: "Sayfalar",
  title: "Basit mod",
  /** Neutral explanation shown by the fallback panel when simple mode was chosen or started by itself. */
  bodySetting:
    "Basit mod açık. Sayfalara kartlardan ulaşabilirsiniz; 3D meydanı istediğinizde açabilirsiniz.",
  bodyDevice:
    "Cihazınıza ve bağlantınıza uygun olarak basit mod açıldı. Sayfalara kartlardan ulaşabilirsiniz; 3D meydanı istediğinizde açabilirsiniz.",
  openScene: "3D'yi aç",
  home: { title: "Ana Sayfa", description: "Berkan Şahin ve kişisel web sitesi" },
  descriptions: {
    about: "Ben kimim ve neler yapıyorum.",
    cv: "Eğitim, deneyim ve yetenekler.",
    posts: "Yazılarım ve notlarım.",
    contact: "Bana mesaj gönderin.",
  } satisfies Record<HouseId, string>,
} as const;
