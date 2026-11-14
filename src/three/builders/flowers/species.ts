import { FLOWER_SPECIES, type FlowerSpeciesId } from "@/config/flowers";

import { daisyClump } from "./daisy";
import { hydrangeaClump } from "./hydrangea";
import { irisClump } from "./iris";
import { lavenderClump } from "./lavender";
import type { SpeciesBuilder } from "./parts";
import { poppyClump } from "./poppy";
import { sunflowerClump } from "./sunflower";
import { tulipClump } from "./tulip";

/** The builder of every species of the garden's flower beds (the roses are `roseBushParts`). */
export const SPECIES_BUILDERS: Record<FlowerSpeciesId, SpeciesBuilder> = {
  tulip: tulipClump,
  lavender: lavenderClump,
  daisy: daisyClump,
  poppy: poppyClump,
  hydrangea: hydrangeaClump,
  iris: irisClump,
  sunflower: sunflowerClump,
};

/** The colours a species' blooms may have (its palette), as listed in the config. */
export function speciesPalette(id: FlowerSpeciesId): readonly string[] {
  return FLOWER_SPECIES[id].palette;
}
