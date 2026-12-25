/** A share that goes evenly to 1 while `on` and to 0 while not, taking `durationS` for the whole way. */
export function rampShare(share: number, on: boolean, deltaS: number, durationS: number): number {
  const step = deltaS / durationS;
  return on ? Math.min(1, share + step) : Math.max(0, share - step);
}
