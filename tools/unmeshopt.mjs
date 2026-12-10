// Decode EXT_meshopt_compression so Blender can read the file. Usage: node unmeshopt.mjs in.glb out.glb
import fs from 'node:fs';
import { MeshoptDecoder } from './meshopt_decoder.mjs';
const [, , inp, out] = process.argv;
const buf = fs.readFileSync(inp);
const jsonLen = buf.readUInt32LE(12);
const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
const binStart = 20 + jsonLen + 8;
const bin = buf.subarray(binStart, binStart + buf.readUInt32LE(20 + jsonLen));
await MeshoptDecoder.ready;
const chunks = [];
let off = 0;
const push = (data) => {
  const pad = (4 - (off % 4)) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; }
  const at = off; chunks.push(Buffer.from(data)); off += data.byteLength; return at;
};
for (const bv of json.bufferViews) {
  const ext = bv.extensions?.EXT_meshopt_compression;
  if (ext) {
    const src = new Uint8Array(bin.buffer, bin.byteOffset + (ext.byteOffset || 0), ext.byteLength);
    const dst = new Uint8Array(ext.count * ext.byteStride);
    MeshoptDecoder.decodeGltfBuffer(dst, ext.count, ext.byteStride, src, ext.mode, ext.filter || 'NONE');
    bv.byteOffset = push(dst); bv.byteLength = dst.byteLength; if (ext.mode === 'ATTRIBUTES') bv.byteStride = ext.byteStride;
    delete bv.extensions;
  } else {
    if (bv.buffer !== 0 && json.buffers[bv.buffer]?.extensions?.EXT_meshopt_compression?.fallback) throw new Error('view on fallback buffer');
    const src = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    bv.byteOffset = push(src);
  }
  bv.buffer = 0;
}
json.buffers = [{ byteLength: off }];
json.extensionsUsed = (json.extensionsUsed || []).filter((e) => e !== 'EXT_meshopt_compression');
json.extensionsRequired = (json.extensionsRequired || []).filter((e) => e !== 'EXT_meshopt_compression');
if (!json.extensionsRequired.length) delete json.extensionsRequired;
// meshopt-quantised attributes may be normalized ints; Blender handles KHR_mesh_quantization
const body = Buffer.concat(chunks, off);
const binPad = Buffer.concat([body, Buffer.alloc((4 - (body.length % 4)) % 4)]);
let js = Buffer.from(JSON.stringify(json));
js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + binPad.length, 8);
const c1 = Buffer.alloc(8); c1.writeUInt32LE(js.length, 0); c1.writeUInt32LE(0x4e4f534a, 4);
const c2 = Buffer.alloc(8); c2.writeUInt32LE(binPad.length, 0); c2.writeUInt32LE(0x004e4942, 4);
fs.writeFileSync(out, Buffer.concat([head, c1, js, c2, binPad]));
console.log('ok', out, fs.statSync(out).size, 'ext', json.extensionsUsed);
