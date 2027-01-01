import { createEncode as createAvifEncoder } from "@jsquash/avif/encode.core.js";
import avifFactory from "@jsquash/avif/codec/enc/avif_enc.js";
import { createEncode as createJxlEncoder } from "@jsquash/jxl/encode.core.js";
import jxlFactory from "@jsquash/jxl/codec/enc/jxl_enc.js";
import { GIFEncoder, quantize, applyPalette } from "gifenc";
import UPNG from "upng-js";
import UTIF from "utif";

const avif = createAvifEncoder(async () => ({ factory: avifFactory }));
const jxl = createJxlEncoder(async () => ({ factory: jxlFactory }));
let avifReady;
let jxlReady;

function pngChunk(type, payload) {
  const chunk = new Uint8Array(payload.length + 12);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, payload.length);
  for (let i = 0; i < 4; i++) chunk[4 + i] = type.charCodeAt(i);
  chunk.set(payload, 8);
  view.setUint32(payload.length + 8, UPNG.crc.crc(chunk, 4, payload.length + 4));
  return chunk;
}

function singleFrameApng(png, width, height) {
  const bytes = new Uint8Array(png);
  const view = new DataView(png);
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    if (offset + 12 + length > bytes.length) throw new Error("Invalid PNG data.");
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (type === "IDAT") break;
    offset += length + 12;
  }
  if (offset + 12 > bytes.length) throw new Error("PNG has no image data.");
  const animation = new Uint8Array(8);
  new DataView(animation.buffer).setUint32(0, 1);
  const frame = new Uint8Array(26);
  const frameView = new DataView(frame.buffer);
  frameView.setUint32(4, width);
  frameView.setUint32(8, height);
  frameView.setUint16(20, 1);
  frameView.setUint16(22, 100);
  const actl = pngChunk("acTL", animation);
  const fctl = pngChunk("fcTL", frame);
  const out = new Uint8Array(bytes.length + actl.length + fctl.length);
  out.set(bytes.subarray(0, offset));
  out.set(actl, offset);
  out.set(fctl, offset + actl.length);
  out.set(bytes.subarray(offset), offset + actl.length + fctl.length);
  return out.buffer;
}

function iconFromPng(png) {
  const out = new Uint8Array(22 + png.byteLength);
  const view = new DataView(out.buffer);
  view.setUint16(2, 1, true);
  view.setUint16(4, 1, true);
  view.setUint16(10, 1, true);
  view.setUint16(12, 32, true);
  view.setUint32(14, png.byteLength, true);
  view.setUint32(18, 22, true);
  out.set(new Uint8Array(png), 22);
  return out.buffer;
}

function encodeBmp(rgba, width, height) {
  const stride = Math.ceil(width * 3 / 4) * 4;
  const size = 54 + stride * height;
  if (size > 0xffffffff) throw new Error("Image is too large for BMP.");
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  out[0] = 0x42;
  out[1] = 0x4d;
  view.setUint32(2, size, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, stride * height, true);
  for (let y = 0; y < height; y++) {
    let dest = 54 + (height - y - 1) * stride;
    for (let x = 0; x < width; x++) {
      const source = (y * width + x) * 4;
      const alpha = rgba[source + 3];
      out[dest++] = Math.round((rgba[source + 2] * alpha + 255 * (255 - alpha)) / 255);
      out[dest++] = Math.round((rgba[source + 1] * alpha + 255 * (255 - alpha)) / 255);
      out[dest++] = Math.round((rgba[source] * alpha + 255 * (255 - alpha)) / 255);
    }
  }
  return out.buffer;
}

function encodeGif(rgba, width, height) {
  if (width > 65535 || height > 65535) throw new Error("GIF dimensions cannot exceed 65535 pixels.");
  const palette = quantize(rgba, 256, { format: "rgba4444", oneBitAlpha: true });
  const indexed = applyPalette(rgba, palette, "rgba4444");
  const transparentIndex = palette.findIndex((color) => color[3] === 0);
  const gif = GIFEncoder();
  gif.writeFrame(indexed, width, height, {
    palette,
    transparent: transparentIndex >= 0,
    transparentIndex: Math.max(0, transparentIndex),
    repeat: -1,
  });
  gif.finish();
  return gif.bytes().buffer;
}

async function encode(format, width, height, pixels, png) {
  if (format === "apng") return singleFrameApng(png, width, height);
  if (format === "ico") return iconFromPng(png);
  const rgba = new Uint8ClampedArray(pixels);
  if (format === "bmp") return encodeBmp(rgba, width, height);
  if (format === "gif") return encodeGif(rgba, width, height);
  if (format === "tiff") return UTIF.encodeImage(pixels, width, height, { t338: [2] });
  if (format !== "avif" && format !== "jxl") throw new Error("Unsupported image format: " + format);
  const image = new ImageData(rgba, width, height);
  if (format === "avif") {
    if (!avifReady) avifReady = avif.init({ locateFile: () => new URL("avif_enc.wasm", import.meta.url).href }).catch((error) => {
      avifReady = undefined;
      throw error;
    });
    await avifReady;
    return avif.encode(image, { quality: 90, qualityAlpha: 100, subsample: 3, speed: 8 });
  }
  if (!jxlReady) jxlReady = jxl.init({ locateFile: () => new URL("jxl_enc.wasm", import.meta.url).href }).catch((error) => {
    jxlReady = undefined;
    throw error;
  });
  await jxlReady;
  return jxl.encode(image, { lossless: true, effort: 3 });
}

self.onmessage = async (event) => {
  const { id, format, width, height, pixels, png } = event.data;
  try {
    const result = await encode(format, width, height, pixels, png);
    self.postMessage({ id, result }, [result]);
  } catch (error) {
    self.postMessage({ id, error: error.message || String(error) });
  }
};
