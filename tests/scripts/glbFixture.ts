/** A hand-made GLB for the tests of the bake scripts (`modelBake.test.ts`, `glbAtlas.test.ts`). */

export type Chunk = ArrayBufferView;

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const ALIGN = 4;

/**
 * A GLB from a glTF JSON document whose buffer views are the `chunks` in order (view i = chunk i,
 * each 4-byte aligned), the way an exporter writes one.
 */
export function glbFrom(json: Record<string, unknown>, chunks: readonly Chunk[]): Buffer {
  const parts: Buffer[] = [];
  const bufferViews: { buffer: number; byteOffset: number; byteLength: number }[] = [];
  let at = 0;
  for (const chunk of chunks) {
    const bytes = Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    bufferViews.push({ buffer: 0, byteOffset: at, byteLength: bytes.length });
    const padding = (ALIGN - (bytes.length % ALIGN)) % ALIGN;
    parts.push(bytes, Buffer.alloc(padding));
    at += bytes.length + padding;
  }
  const full = {
    asset: { version: "2.0" },
    scene: 0,
    ...json,
    bufferViews,
    buffers: [{ byteLength: at }],
  };
  const jsonBytes = Buffer.from(JSON.stringify(full));
  const jsonChunk = Buffer.concat([
    jsonBytes,
    Buffer.alloc((ALIGN - (jsonBytes.length % ALIGN)) % ALIGN, 0x20),
  ]);
  const bin = Buffer.concat(parts);
  const out = Buffer.alloc(12 + 8 + jsonChunk.length + 8 + bin.length);
  out.writeUInt32LE(GLB_MAGIC, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(jsonChunk.length, 12);
  out.writeUInt32LE(CHUNK_JSON, 16);
  jsonChunk.copy(out, 20);
  const binAt = 20 + jsonChunk.length;
  out.writeUInt32LE(bin.length, binAt);
  out.writeUInt32LE(CHUNK_BIN, binAt + 4);
  bin.copy(out, binAt + 8);
  return out;
}
