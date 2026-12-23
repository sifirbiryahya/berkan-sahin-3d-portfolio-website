import { BUMPER_VEHICLE } from "./lunapark/bumper";
import { BOAT_VEHICLE } from "./pier/boat";
import type { VehicleId, VehicleSpec } from "./vehicleTypes";

/** What the character can drive, by id (docs/adr/0020): one row per vehicle, the driving code is shared. */
export const VEHICLES: Record<VehicleId, VehicleSpec> = {
  boat: BOAT_VEHICLE,
  bumper: BUMPER_VEHICLE,
};
