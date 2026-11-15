import { z } from "zod";

/**
 * The one place the app imports Zod from (`import { z } from "@/lib/zod"`; ESLint forbids the bare
 * package elsewhere, docs/adr/0005).
 *
 * Zod 4 speeds up object parsing by generating code with `new Function`, and first probes whether
 * that is allowed. Under an enforced Content-Security-Policy without `'unsafe-eval'` the probe is
 * caught, but the browser still logs a CSP violation on every page. `jitless` turns the generation
 * and the probe off; parsing then uses Zod's interpreter, which is plenty fast for the few small
 * objects validated here.
 *
 * The setting must be in place before the first schema is built (Zod reads it while an object
 * schema is constructed), so this module runs it at import time and consumers import `z` from here:
 * ES module evaluation then guarantees the order, on the client and on the server alike.
 */
z.config({ jitless: true });

export { z };
