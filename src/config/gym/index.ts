/**
 * The open-air gym's configuration (stage 12D, docs/adr/0019), split by topic: `layout` (the
 * platform, its rail and the paths), `equipment` (the stations' and the show equipment's numbers),
 * `stations` (what the character exercises on), `fit` (the equipment measured against the drawn
 * character), `decor` (palms, benches, the lifeguard tower, the shower), `usables` (the "Aletler"
 * menu) and `obstacles` (the solid parts for the navigation grid). Stage 15E' (the iron gym) added `detail` (the
 * detail per quality tier and the finish of the parts) and `gear` (the decor equipment: power rack,
 * cable crossover, plate tree, kettlebells, heavy bag, plyo boxes, battle rope, tyre, medicine
 * balls, chalk bucket, mirror). Stage 16 added `machines` (the baked Sketchfab machines and where
 * they stand) and `hall` (the machine hall's floor and awning).
 */
export * from "./decor";
export * from "./detail";
export * from "./equipment";
export * from "./floodlights";
export * from "./fit";
export * from "./gear";
export * from "./hall";
export * from "./layout";
export * from "./machines";
export * from "./obstacles";
export * from "./stations";
export * from "./usables";
