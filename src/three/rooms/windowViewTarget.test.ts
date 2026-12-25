import {
  HalfFloatType,
  RGBAFormat,
  RGBFormat,
  UnsignedByteType,
  UnsignedInt101111Type,
} from "three";
import { describe, expect, it } from "vitest";

import { ROOM_WINDOW_VIEW } from "@/config/interiorRooms";

import { windowViewTarget } from "./windowViewTarget";

const device =
  (...extensions: string[]) =>
  (name: string): boolean =>
    extensions.includes(name);

describe("windowViewTarget", () => {
  it("packs the bright view into four bytes and draws it larger where the device can", () => {
    expect(windowViewTarget("high", device("EXT_color_buffer_float"))).toEqual({
      size: ROOM_WINDOW_VIEW.size.high,
      format: RGBFormat,
      type: UnsignedInt101111Type,
    });
  });

  it("keeps the smaller eight-byte faces where only half floats can be drawn into", () => {
    expect(windowViewTarget("low", device("EXT_color_buffer_half_float"))).toEqual({
      size: ROOM_WINDOW_VIEW.fallbackSize.low,
      format: RGBAFormat,
      type: HalfFloatType,
    });
  });

  it("falls back to bytes where no float can be drawn into", () => {
    expect(windowViewTarget("medium", device())).toEqual({
      size: ROOM_WINDOW_VIEW.fallbackSize.medium,
      format: RGBAFormat,
      type: UnsignedByteType,
    });
  });
});
