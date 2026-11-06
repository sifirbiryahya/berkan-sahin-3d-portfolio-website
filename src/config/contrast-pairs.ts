import type { ContrastPair } from "@/lib/contrast";

/** WCAG 2.2 AA thresholds. */
export const TEXT_MIN_RATIO = 4.5;
export const UI_MIN_RATIO = 3;

const text = (
  id: string,
  usage: string,
  foreground: string,
  background: string,
  extra: Partial<ContrastPair> = {},
): ContrastPair => ({ id, usage, foreground, background, minRatio: TEXT_MIN_RATIO, ...extra });

const ui = (
  id: string,
  usage: string,
  foreground: string,
  background: string,
  extra: Partial<ContrastPair> = {},
): ContrastPair => ({ id, usage, foreground, background, minRatio: UI_MIN_RATIO, ...extra });

const GLASS = { translucentOverWhite: "--glass-opacity" } as const;

/**
 * Every colour pairing the UI is allowed to use. `tokens.contrast.test.ts` checks them against
 * `src/styles/tokens.css`, and /design-system renders the same list as the contrast report.
 */
export const CONTRAST_PAIRS: readonly ContrastPair[] = [
  // Body and secondary text on the three dark surfaces.
  text("fg-bg", "Gövde metni / sayfa zemini", "--color-foreground", "--color-background"),
  text("fg-surface", "Gövde metni / yüzey", "--color-foreground", "--color-surface"),
  text(
    "fg-raised",
    "Gövde metni / yükseltilmiş yüzey",
    "--color-foreground",
    "--color-surface-raised",
  ),
  text("muted-bg", "Soluk metin / sayfa zemini", "--color-foreground-muted", "--color-background"),
  text(
    "muted-raised",
    "Soluk metin / yükseltilmiş yüzey",
    "--color-foreground-muted",
    "--color-surface-raised",
  ),

  // Brand colours as text or icons.
  text(
    "secondary-bg",
    "Amber metin (metin düğmesi, ikincil düğme)",
    "--color-secondary",
    "--color-background",
  ),
  text(
    "secondary-raised",
    "Amber metin / yükseltilmiş yüzey",
    "--color-secondary",
    "--color-surface-raised",
  ),
  text("accent-bg", "Yeşil metin (başarı)", "--color-accent", "--color-background"),
  text(
    "accent-raised",
    "Yeşil metin / yükseltilmiş yüzey",
    "--color-accent",
    "--color-surface-raised",
  ),
  text("link-bg", "Bağlantı (mavi ton, primary-300)", "--color-link", "--color-background"),
  text("link-raised", "Bağlantı / yükseltilmiş yüzey", "--color-link", "--color-surface-raised"),
  text("danger-bg", "Hata metni", "--color-danger", "--color-background"),
  text(
    "danger-raised",
    "Hata metni / yükseltilmiş yüzey",
    "--color-danger",
    "--color-surface-raised",
  ),

  // Text on fills.
  text(
    "on-secondary",
    "Ana düğme: koyu yazı / amber dolgu",
    "--color-on-secondary",
    "--color-secondary",
  ),
  text("on-accent", "Yeşil rozet: koyu yazı / yeşil dolgu", "--color-on-accent", "--color-accent"),
  text("on-primary", "Mavi dolgu üstünde açık yazı", "--color-on-primary", "--color-primary"),
  text(
    "danger-badge",
    "Hata rozeti: hata metni / hata zemini",
    "--color-danger",
    "--color-danger-surface",
  ),

  // Text over the translucent glass panel, worst case = white behind it.
  text(
    "glass-fg",
    "Cam panel: gövde metni (arkası beyaz)",
    "--color-foreground",
    "--color-background",
    GLASS,
  ),
  text(
    "glass-muted",
    "Cam panel: soluk metin (arkası beyaz)",
    "--color-foreground-muted",
    "--color-background",
    GLASS,
  ),
  text(
    "glass-secondary",
    "Cam panel: amber metin (arkası beyaz)",
    "--color-secondary",
    "--color-background",
    GLASS,
  ),

  // Non-text UI (WCAG 1.4.11): focus ring, control boundary.
  ui("ring-bg", "Odak halkası (amber) / sayfa zemini", "--color-ring", "--color-background"),
  ui("ring-raised", "Odak halkası / yükseltilmiş yüzey", "--color-ring", "--color-surface-raised"),
  ui(
    "control-bg",
    "Form alanı kenarlığı / sayfa zemini",
    "--color-control-border",
    "--color-background",
  ),
  ui(
    "control-raised",
    "Form alanı kenarlığı / yükseltilmiş yüzey",
    "--color-control-border",
    "--color-surface-raised",
  ),

  // Settings dialog and simple mode (stage 9): choice buttons and switches on the glass panel.
  ui(
    "choice-border-surface",
    "Ayar seçeneği kenarlığı / yüzey",
    "--color-control-border",
    "--color-surface",
  ),
  ui(
    "switch-thumb-on",
    "Anahtar açık: yuvarlak (koyu) / iz (amber)",
    "--color-background",
    "--color-secondary",
  ),
  ui(
    "switch-thumb-off",
    "Anahtar kapalı: yuvarlak (soluk) / iz (yükseltilmiş yüzey)",
    "--color-foreground-muted",
    "--color-surface-raised",
  ),
  ui(
    "switch-track-off",
    "Anahtar kapalı: iz kenarlığı / yükseltilmiş yüzey",
    "--color-control-border",
    "--color-surface-raised",
  ),

  // Parchment (light paper, dark ink): labels, hints, errors and controls of the contact form.
  text("ink-parchment", "Parşömen: yazı / kâğıt", "--color-ink", "--color-parchment"),
  text("ink-field", "Parşömen: yazı / form alanı", "--color-ink", "--color-parchment-field"),
  text(
    "ink-muted-parchment",
    "Parşömen: soluk yazı / kâğıt",
    "--color-ink-muted",
    "--color-parchment",
  ),
  text(
    "ink-muted-field",
    "Parşömen: yer tutucu / form alanı",
    "--color-ink-muted",
    "--color-parchment-field",
  ),
  text(
    "ink-danger-parchment",
    "Parşömen: hata metni / kâğıt",
    "--color-ink-danger",
    "--color-parchment",
  ),
  text(
    "ink-danger-field",
    "Parşömen: hata metni / form alanı",
    "--color-ink-danger",
    "--color-parchment-field",
  ),
  ui(
    "parchment-border-paper",
    "Parşömen: form alanı kenarlığı / kâğıt",
    "--color-parchment-border",
    "--color-parchment",
  ),
  ui(
    "parchment-border-field",
    "Parşömen: form alanı kenarlığı / alan dolgusu",
    "--color-parchment-border",
    "--color-parchment-field",
  ),
  ui(
    "ink-ring-parchment",
    "Parşömen: odak halkası (mürekkep) / kâğıt",
    "--color-ink",
    "--color-parchment",
  ),
  ui(
    "ink-ring-field",
    "Parşömen: odak halkası (mürekkep) / alan",
    "--color-ink",
    "--color-parchment-field",
  ),

  // Documented failures: the brand blue on the dark background (BRIEF palette, #1E3ABA).
  text(
    "primary-text-bg",
    "BULGU: Mavi (#1E3ABA) metin / koyu zemin",
    "--color-primary",
    "--color-background",
    { expectedToFail: true },
  ),
  ui(
    "primary-ring-bg",
    "BULGU: Mavi (#1E3ABA) kenarlık veya odak halkası / koyu zemin",
    "--color-primary",
    "--color-background",
    { expectedToFail: true },
  ),
];
