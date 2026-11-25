import { modelSize } from "./roomModels";
import { CLUTTER } from "./props";

/**
 * The Poly Haven bench of the garden and the park (`garden-bench`, `park-bench`; stage 15E', baked
 * so that its seat is as high as the square's bench, `CLUTTER.bench.seatHeight`) is about 1.04 m
 * long, the square's bench 1.8 m. Its length is stretched by this factor (x only: the seat's height
 * and depth stay) when it is placed, so a bench of either kind has the same footprint, the same
 * navigation obstacle and the same place to sit, and the procedural bench stands in for the model
 * where it did not load.
 */
export function benchModelStretchX(modelId: string): number {
  return CLUTTER.bench.length / modelSize(modelId).width;
}
