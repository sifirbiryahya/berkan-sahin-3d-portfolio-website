import {
  HalfFloatType,
  RGBAFormat,
  RGBFormat,
  UnsignedByteType,
  UnsignedInt101111Type,
  type PixelFormat,
  type TextureDataType,
} from "three";

import { ROOM_WINDOW_VIEW } from "@/config/interiorRooms";
import type { QualityTier } from "@/config/quality";

export interface WindowViewTarget {
  /** Edge of one face of the cube map, pixels. */
  size: number;
  format: PixelFormat;
  type: TextureDataType;
}

/**
 * What the window's cube map is made of on this device (`hasExtension` asks the WebGL context).
 * The square's light goes beyond white, so the faces want a float format: the packed one
 * (R11F_G11F_B10F) holds it in half the memory of half floats, which buys larger, sharper faces.
 */
export function windowViewTarget(
  tier: QualityTier,
  hasExtension: (name: string) => boolean,
): WindowViewTarget {
  // Only the full float extension makes the packed format renderable on WebGL2.
  if (hasExtension("EXT_color_buffer_float")) {
    return { size: ROOM_WINDOW_VIEW.size[tier], format: RGBFormat, type: UnsignedInt101111Type };
  }
  return {
    size: ROOM_WINDOW_VIEW.fallbackSize[tier],
    format: RGBAFormat,
    type: hasExtension("EXT_color_buffer_half_float") ? HalfFloatType : UnsignedByteType,
  };
}
