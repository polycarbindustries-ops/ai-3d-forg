import { Buffer } from "node:buffer";

export function createValidGlb() {
  const json = Buffer.from(JSON.stringify({ asset: { version: "2.0" } }), "utf8");
  const padding = (4 - (json.length % 4)) % 4;
  const jsonChunk = Buffer.concat([json, Buffer.alloc(padding, 0x20)]);
  const totalLength = 12 + 8 + jsonChunk.length;
  const header = Buffer.alloc(12);
  header.write("glTF", 0, "ascii");
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLength, 8);
  const chunkHeader = Buffer.alloc(8);
  chunkHeader.writeUInt32LE(jsonChunk.length, 0);
  chunkHeader.writeUInt32LE(0x4E4F534A, 4);
  return Buffer.concat([header, chunkHeader, jsonChunk]);
}

export const validGlb = createValidGlb();
export const invalidGlb = Buffer.from("not-a-glb");
