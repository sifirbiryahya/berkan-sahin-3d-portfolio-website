/**
 * The botanical garden's configuration (stage 12B, docs/adr/0019), split by topic: `layout`
 * (paths and the plaza), `water` (pond, stream, bridge), `structures` (pergola, benches, rose
 * arch), `camp` (the fire-pit corner and the tool corner), `plants` (conifers, boxwood, ornamental
 * grass), `lamps` (the lamp posts), `roses` (the rose garden, the rim roses of the square), `beds` (flower beds) and
 * `obstacles` (the garden's solid parts for the navigation grid).
 */
export * from "./beds";
export * from "./camp";
export * from "./plants";
export * from "./lamps";
export * from "./layout";
export * from "./obstacles";
export * from "./roses";
export * from "./structures";
export * from "./water";
