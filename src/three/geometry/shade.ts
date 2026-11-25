import { Color } from "three";

const scratch = new Color();

/** A hex colour (sRGB) made brighter (`factor` above 1) or darker (below 1), as a hex string. */
export function shadeHex(hex: string, factor: number): string {
  scratch.set(hex).multiplyScalar(factor);
  return `#${scratch.getHexString()}`;
}
