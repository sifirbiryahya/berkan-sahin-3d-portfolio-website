/**
 * The garden's lamp posts (`LAMP_POST`, the park's): four round the plaza and one at each place a
 * path leads to. They stand on the grass beside the gravel, so the paths stay clear, and are built
 * on every quality tier. The fire-pit corner has the fire. World coordinates, metres.
 */
export interface GardenLamp {
  id: string;
  x: number;
  z: number;
}

export const GARDEN_LAMPS: readonly GardenLamp[] = [
  { id: "plaza-north-west", x: -72.6, z: -5.6 },
  { id: "plaza-north-east", x: -61.4, z: -5.6 },
  { id: "plaza-south-west", x: -73.2, z: 2.6 },
  { id: "plaza-south-east", x: -60.6, z: 2.6 },
  { id: "west-path", x: -82.5, z: 1.7 },
  { id: "east-gate", x: -49.5, z: 1.7 },
  { id: "pond", x: -78.5, z: -9.4 },
  { id: "pergola", x: -57, z: -8.5 },
  { id: "north-end", x: -70.9, z: -19.5 },
  { id: "south-path", x: -63.4, z: 8.4 },
];
