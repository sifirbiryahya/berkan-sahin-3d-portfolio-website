# Stage 16 progress (16C–16E)

One line per meaningful step: part | done | next | known red tests.

- 16C | manifest: drop boxes for gym-weight-bench (bar, plates) and gym-squat-rack (bar, plates), box part `bar` for gym-lat-pulldown; re-baked and previewed (clean). Leg-press sled split tried and reverted (box cut the rails/foot plate badly). | next: machines config, hall, platform swaps | none known
- 16C | stations.ts: addBenchPress removed (model bench), barbellParts uses gym-plate-45 plates (procedural fallback) | next: show.ts, freeWeights.ts, createGym.ts, night pools, tests | typecheck not run yet
- 16C | show.ts (parallel bars, squat rack out), freeWeights.ts (dumbbell rack out, dumbbellParts exported on HEX_DUMBBELL), createGym.ts (addHall, addMachines platform/hall, barbell with model plates); typecheck green | next: hall night pools, tests | tests not run yet
- 16C | night pools for hall bulbs (+test), gym.test updated (hall zone, camera lane GYM_CAMERA_LANE, machine fronts reachable, GYM_BUDGET per tier with low models, bounds vs files); power tower moved to (4.2,60.4) so the cable trainer's front is clear; gym.test + nightPools.test green | next: full vitest, lint | none known
- 16C | full vitest green (garden-budget test now skips the gym), lint + typecheck green | next: report 16C, wait for go-ahead for 16D | none known
