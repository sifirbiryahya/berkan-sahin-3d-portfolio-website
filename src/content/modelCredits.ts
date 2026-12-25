import { z } from "@/lib/zod";

import creditsJson from "./modelCredits.json";

/**
 * The credits of the CC BY 4.0 3D models (Sketchfab, docs/adr/0023), shown on /kaynaklar. The
 * attribution licence asks for title, author, source, licence and a note that the model was changed.
 *
 * `modelCredits.json` is written by `npm run models:bake` from the credits each source file carries
 * (`asset.extras`); the bake refuses a model whose row in public/models/LICENSES.md does not name the
 * same author and source, and a test compares this list with LICENSES.md. Validated here when the
 * module loads, like the other content.
 */

const text = z.string().trim().min(1);
const SKETCHFAB_PROFILE = /^https:\/\/sketchfab\.com\/[^/\s]+$/;
const SKETCHFAB_MODEL = /^https:\/\/sketchfab\.com\/3d-models\/[a-z0-9-]+$/;
/** How Sketchfab writes the licence in a file: "CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)". */
const CC_BY_4 = /^CC-BY-4\.0\b/;

/** The parts of the site the list is split into, told apart by the manifest ids' prefix. */
export const CREDIT_GROUPS = [
  { id: "gym", prefix: "gym-", heading: "Spor salonu" },
  { id: "lunapark", prefix: "fair-", heading: "Lunapark" },
] as const;

export type CreditGroup = (typeof CREDIT_GROUPS)[number];

/** The group whose prefix every id of a credit starts with, if there is one. */
function groupOf(ids: readonly string[]): CreditGroup | undefined {
  return CREDIT_GROUPS.find((group) => ids.every((id) => id.startsWith(group.prefix)));
}

const creditShape = z.object({
  title: text,
  author: text,
  authorUrl: z.string().regex(SKETCHFAB_PROFILE).nullable(),
  source: z.string().regex(SKETCHFAB_MODEL),
  license: z.string().regex(CC_BY_4),
  /** The manifest ids baked from this source (one file may give several models). */
  ids: z.array(text).min(1),
});

/** A source that fits no heading would silently drop off the page: it is refused instead. */
export const modelCreditSchema = creditShape.refine(({ ids }) => groupOf(ids) !== undefined, {
  path: ["ids"],
  error: "the ids of a credit must share one known prefix (CREDIT_GROUPS)",
});

export type ModelCredit = z.infer<typeof modelCreditSchema>;

export const MODEL_CREDITS: readonly ModelCredit[] = z.array(modelCreditSchema).parse(creditsJson);

/** The credits under their headings, each group in the list's own order. */
export function groupCredits(
  credits: readonly ModelCredit[],
): { group: CreditGroup; credits: ModelCredit[] }[] {
  return CREDIT_GROUPS.map((group) => ({
    group,
    credits: credits.filter((credit) => groupOf(credit.ids) === group),
  })).filter((entry) => entry.credits.length > 0);
}

/** The page's text (Turkish). */
export const modelCreditsPage = {
  heading: "3D model kaynakları",
  intro:
    "Spor salonundaki aletlerin ve lunaparkın 3D modelleri Sketchfab'den alındı. Hepsi bu site için değiştirildi: sadeleştirildi, dokuları düz renklere çevrildi ya da ortak bir resimde toplandı, bazı parçaları sitenin paletine boyandı.",
  /** Before the one link to the licence text, which holds for the whole list. */
  licenceIntro: "Listedeki bütün modellerin lisansı:",
  byLabel: "Yazar",
  licence: { label: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
  /** Said once per heading, for every work listed under it (they share the one licence). */
  groupNote: "Bu başlıktaki bütün modeller CC BY 4.0 lisanslıdır ve değiştirilmiştir.",
  newTab: "(yeni sekmede açılır)",
  otherModels:
    "Diğer 3D modeller Kenney ve Poly Haven'dan gelir ve kamu malıdır (CC0 1.0); atıf gerekmez.",
} as const;
