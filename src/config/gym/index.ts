/**
 * The open-air gym's configuration (stage 12D, docs/adr/0019), split by topic: `layout` (the
 * platform, its rail and the paths), `equipment` (the stations' and the show equipment's numbers),
 * `stations` (what the character exercises on), `fit` (the equipment measured against the drawn
 * character), `decor` (palms, benches, the lifeguard tower, the shower), `usables` (the "Aletler"
 * menu) and `obstacles` (the solid parts for the navigation grid).
 */
export * from "./decor";
export * from "./equipment";
export * from "./fit";
export * from "./layout";
export * from "./obstacles";
export * from "./stations";
export * from "./usables";
