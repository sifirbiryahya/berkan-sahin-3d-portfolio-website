import type { HouseId } from "@/config/routes";
import { cv } from "@/content/cv";
import { screenSummary, type ScreenSummary } from "@/lib/screenSummary";

/**
 * What the projection screen of a house's room shows, or null when there is nothing to show yet
 * (the screen is then left out). A room that gets a screen later adds its summary here.
 */
export function screenSummaryFor(houseId: HouseId): ScreenSummary | null {
  return houseId === "cv" ? screenSummary(cv) : null;
}
