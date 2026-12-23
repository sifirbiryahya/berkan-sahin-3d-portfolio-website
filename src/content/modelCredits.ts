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

export const modelCreditSchema = z.object({
  title: text,
  author: text,
  authorUrl: z.string().regex(SKETCHFAB_PROFILE).nullable(),
  source: z.string().regex(SKETCHFAB_MODEL),
  license: z.string().regex(CC_BY_4),
  /** The manifest ids baked from this source (one file may give several models). */
  ids: z.array(text).min(1),
});

export type ModelCredit = z.infer<typeof modelCreditSchema>;

export const MODEL_CREDITS: readonly ModelCredit[] = z.array(modelCreditSchema).parse(creditsJson);

/** The page's text (Turkish). */
export const modelCreditsPage = {
  heading: "3D model kaynakları",
  intro:
    "Spor salonundaki aletlerin ve lunaparkın 3D modelleri Sketchfab'den alındı. Hepsi bu site için değiştirildi: sadeleştirildi, dokuları düz renklere çevrildi ya da ortak bir resimde toplandı, bazı parçaları sitenin paletine boyandı.",
  /** Before the one link to the licence text, which holds for the whole list. */
  licenceIntro: "Listedeki bütün modellerin lisansı:",
  listLabel: "Modeller",
  byLabel: "Yazar",
  licence: { label: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
  modifiedNote: "değiştirildi",
  newTab: "(yeni sekmede açılır)",
  otherModels:
    "Diğer 3D modeller Kenney ve Poly Haven'dan gelir ve kamu malıdır (CC0 1.0); atıf gerekmez.",
} as const;
