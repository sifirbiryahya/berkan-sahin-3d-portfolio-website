/**
 * The pier and its boat (stage 12E, docs/adr/0019 and 0020), split by topic: `layout` (the deck, the
 * head, the rail), `decor` (lamps, benches, bollards, the lifebuoy), `boat` (the boat, the mooring,
 * the simulation numbers, the sea and what is solid in it), `usables` (the "Aletler" menu) and
 * `obstacles` (the solid parts for the navigation grid).
 */
export * from "./boat";
export * from "./decor";
export * from "./layout";
export * from "./obstacles";
export * from "./usables";
