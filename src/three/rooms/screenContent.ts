import type { HouseId } from "@/config/routes";
import { cv } from "@/content/cv";
import { cvProjection, type CvProjection } from "@/lib/cvProjection";

/**
 * What the projection of a house's room shows, or null when there is nothing to show yet (the
 * projection is then left out). A room that gets a projection later adds its content here.
 */
export function projectionFor(houseId: HouseId): CvProjection | null {
  return houseId === "cv" ? cvProjection(cv) : null;
}
