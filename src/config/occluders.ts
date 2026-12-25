import { HOUSE_VARIANTS } from "./builders";
import { CAROUSEL } from "./lunapark/carousel";
import { COASTER, COASTER_LINE } from "./lunapark/coaster";
import { FAIR_PLACES } from "./lunapark/places";
import { WORLD_HOUSE_LIST } from "./world";

/**
 * What can stand between the camera and the walking character, as upright boxes: the character's
 * beacon shows through them (`src/three/character/occlusion.ts`), so a visitor never loses the
 * character on a screen where it is otherwise large enough to do without the mark. Only things one
 * can walk behind and that hide a whole person. World coordinates, metres, degrees.
 */
export interface OccluderBox {
  x: number;
  z: number;
  yawDeg: number;
  width: number;
  depth: number;
  bottomY: number;
  topY: number;
}

/** The top of a house's walls by its number of floors: the sloping roof over them is left out. */
const HOUSE_WALL_TOP_M = { 1: 3.2, 2: 6 } as const;

/**
 * The share of a fair place's box that really covers: the fun house and the tent taper to a point and
 * the stalls are open at the corners, and a mark on a character in plain sight is worse than none.
 */
const FAIR_COVER_SHARE = { width: 0.72, height: 0.85 } as const;

/** The square under the carousel's round rim, as a share of the rim's width. */
const RIM_SQUARE_SHARE = 0.8;

/**
 * The roller coaster is a curtain of posts from the ground up to the rails: a box under every
 * `everyPoints`-th point of its line, wide enough to meet the next one.
 */
const COASTER_CURTAIN = { everyPoints: 4, sizeM: 2.4 } as const;

const houses = WORLD_HOUSE_LIST.map(({ id, position, yawDeg, footprint }): OccluderBox => ({
  x: position.x,
  z: position.z,
  yawDeg,
  ...footprint,
  bottomY: 0,
  topY: HOUSE_WALL_TOP_M[HOUSE_VARIANTS[id].floors],
}));

const fairPlaces = FAIR_PLACES.map(({ x, z, yawDeg, footprint, heightM }): OccluderBox => ({
  x,
  z,
  yawDeg,
  width: footprint.width * FAIR_COVER_SHARE.width,
  depth: footprint.depth * FAIR_COVER_SHARE.width,
  bottomY: 0,
  topY: heightM * FAIR_COVER_SHARE.height,
}));

/** The painted band under the carousel's rim and the foot of its roof: zoomed in it hides a walker. */
const [rim, shoulder] = CAROUSEL.canopy.profile;
const rimSideM = 2 * rim.radiusM * RIM_SQUARE_SHARE;
const carouselRim: OccluderBox = {
  ...CAROUSEL.center,
  yawDeg: 0,
  width: rimSideM,
  depth: rimSideM,
  bottomY: rim.y - CAROUSEL.canopy.rimBandM,
  topY: shoulder.y,
};

const coaster = COASTER_LINE.points
  .filter((_, index) => index % COASTER_CURTAIN.everyPoints === 0)
  .map(({ x, y, z }): OccluderBox => ({
    x,
    z,
    yawDeg: 0,
    width: COASTER_CURTAIN.sizeM,
    depth: COASTER_CURTAIN.sizeM,
    bottomY: 0,
    topY: y,
  }));

const { center, width, height, thickness } = COASTER.signBoard;
const coasterSign: OccluderBox = {
  x: center.x,
  z: center.z,
  yawDeg: 0,
  width,
  depth: thickness,
  bottomY: center.y - height / 2,
  topY: center.y + height / 2,
};

export const OCCLUDERS: readonly OccluderBox[] = [
  ...houses,
  ...fairPlaces,
  carouselRim,
  ...coaster,
  coasterSign,
];
