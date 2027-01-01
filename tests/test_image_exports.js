"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const UPNG = require("upng-js");
const UTIF = require("utif");

test("worker produces decodable still images and reports encoder errors", async () => {
  let response;
  global.self = { postMessage: (message) => { response = message; } };
  await import("../www/vendor/image-codecs/worker.mjs");
  const width = 3, height = 2;
  const rgba = new Uint8Array([
    0, 0, 0, 0, 20, 80, 160, 128, 30, 60, 90, 255,
    255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255,
  ]);
  const png = UPNG.encode([rgba.buffer], width, height, 0, undefined, true);
  async function encode(format, overrides = {}) {
    response = null;
    await global.self.onmessage({ data: {
      id: 7, format, width, height, pixels: rgba.buffer, png, ...overrides,
    } });
    assert.equal(response.id, 7);
    return response;
  }

  const tiff = (await encode("tiff")).result;
  const ifd = UTIF.decode(tiff)[0];
  assert.deepEqual(ifd.t338, [2]);
  UTIF.decodeImage(tiff, ifd);
  assert.deepEqual([ifd.width, ifd.height], [width, height]);
  assert.deepEqual(Array.from(UTIF.toRGBA8(ifd)), Array.from(rgba));

  const apng = (await encode("apng")).result;
  const apngBytes = new Uint8Array(apng);
  const apngView = new DataView(apng);
  const types = [];
  for (let offset = 8; offset < apngBytes.length;) {
    const length = apngView.getUint32(offset);
    const type = Buffer.from(apngBytes.subarray(offset + 4, offset + 8)).toString("ascii");
    types.push(type);
    assert.equal(apngView.getUint32(offset + 8 + length),
      UPNG.crc.crc(apngBytes, offset + 4, length + 4) >>> 0);
    offset += length + 12;
  }
  assert.ok(types.indexOf("acTL") < types.indexOf("fcTL"));
  assert.ok(types.indexOf("fcTL") < types.indexOf("IDAT"));
  const decoded = UPNG.decode(apng);
  assert.equal(decoded.frames.length, 1);
  assert.deepEqual(Array.from(new Uint8Array(UPNG.toRGBA8(decoded)[0])), Array.from(rgba));

  const ico = new DataView((await encode("ico", { width: 256, height: 256 })).result);
  assert.equal(ico.getUint16(2, true), 1);
  assert.equal(ico.getUint16(4, true), 1);
  assert.equal(ico.getUint32(18, true), 22);
  assert.deepEqual(Array.from(new Uint8Array(ico.buffer, 22, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);

  const bmp = new DataView((await encode("bmp")).result);
  assert.equal(bmp.getInt32(18, true), width);
  assert.equal(bmp.getInt32(22, true), height);
  assert.deepEqual(Array.from(new Uint8Array(bmp.buffer, 54 + 12, 6)), [255, 255, 255, 207, 167, 137]);

  const gif = new Uint8Array((await encode("gif")).result);
  assert.equal(Buffer.from(gif.subarray(0, 6)).toString(), "GIF89a");
  assert.equal(gif[6], width);
  assert.equal(gif[8], height);
  assert.equal(gif[gif.length - 1], 0x3b);
  assert.match((await encode("gif", { width: 65536 })).error, /dimensions/);
  assert.match((await encode("unknown")).error, /Unsupported image format/);
  delete global.self;
});

test("additional raster downloads preserve image modes, page names, and error reporting", async () => {
  const source = fs.readFileSync(path.join(__dirname, "../src/main/fsm.js"), "utf8");
  const fragment = source.slice(source.indexOf("var ADDITIONAL_RASTER_FORMATS"), source.indexOf("function saveAsPNG()"));
  const downloads = [], messages = [];
  const selected = {};
  const context = {
    selectedObject: selected,
    constrainToMargins: true,
    pageCount: 2,
    pageWidthPx: () => 100,
    pageHeightPx: () => 80,
    canvasWidthPx: () => 220,
    canvasHeightPx: () => 80,
    pageOrigin: (page) => ({ x: page * 110, y: 0 }),
    activeFSMFileName: (extension) => "diagram." + extension,
    getExportColors: () => ({}),
    fillExportBackground: () => {},
    drawUsing: () => {},
    document: { createElement: () => ({
      getContext: () => ({ scale: () => {}, translate: () => {} }),
    }) },
    exportCopyEnabled: () => false,
    exportDownloadEnabled: () => true,
    selectedExportPpi: () => 96,
    selectedImageExportMode: () => "pages",
    downloadBlob: (name, data, mime) => { downloads.push([name, mime]); return true; },
    showToast: (message, kind) => messages.push([message, kind]),
    console,
  };
  vm.runInNewContext(fragment, context);
  const full = context.renderAdditionalRasterImage("full", 2, 0, "gif");
  assert.deepEqual([full.canvas.width, full.canvas.height, full.filename], [440, 160, "diagram.gif"]);
  assert.equal(context.selectedObject, selected);
  assert.equal(context.constrainToMargins, true);

  context.prepareRasterCanvas = (canvas) => canvas;
  context.encodeImageInWorker = async () => new ArrayBuffer(1);
  await context.saveAsAdditionalRaster("gif");
  assert.deepEqual(downloads, [["diagram-1.gif", "image/gif"], ["diagram-2.gif", "image/gif"]]);
  assert.match(messages.pop()[0], /2 GIF pages downloaded/);

  context.encodeImageInWorker = async () => { throw new Error("encoder unavailable"); };
  context.console = { error: () => {} };
  await context.saveAsAdditionalRaster("gif");
  assert.match(messages.pop()[0], /GIF export failed: encoder unavailable/);
});

test("export theme uses contrasting default colors and preserves custom colors", () => {
  const select = { value: "light" };
  const c = {
    window: null,
    document: { getElementById: () => select },
    styleStateColor: "",
    styleArrowColor: "",
  };
  c.window = c;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src/main/fsm.js"), "utf8"), c);
  assert.equal(c.exportBackgroundColor(), "white");
  assert.equal(c.getExportColors().state, "black");
  select.value = "dark";
  assert.equal(c.exportBackgroundColor(), "black");
  assert.equal(c.getExportColors().state, "white");
  c.styleStateColor = "#123456";
  assert.equal(c.getExportColors().state, "#123456");
  assert.equal(c.getExportColors().arrow, "white");
  c.styleArrowColor = "#abcdef";
  assert.equal(c.getExportColors().arrow, "#abcdef");
});

test("SVG backgrounds and fit-content text use the export theme", () => {
  const c = {
    fixed: (number, digits) => Number(number).toFixed(digits),
    pageHeightPx: () => 100,
    pageWidthPx: () => 200,
    canvasWidthPx: () => 200,
    canvasHeightPx: () => 100,
    pageOrigin: () => ({ x: 0, y: 0 }),
    styleFontName: "Arial",
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src/export_as/svg.js"), "utf8"), c);
  const svg = new c.ExportAsSVG();
  svg.backgroundColor = "black";
  svg.textColor = "white";
  assert.match(svg.toSVG(1, {}, false, false), /<rect width="100%" height="100%" fill="black"\/>/);
  const flow = svg.toSVG(1, {}, false, false, 0, {
    width: 200, height: 100, left: 0, top: 0, bounds: { x: 0, y: 0 },
    diagramTop: 0, diagramHeight: 50, gap: 0,
    beforeLines: [{ text: "Before" }], afterLines: [{ text: "After" }],
  });
  assert.match(flow, /<rect width="100%" height="100%" fill="black"\/>/);
  assert.match(flow, /<g fill="white"[^>]*>[\s\S]*Before/);
  assert.match(flow, /<g fill="white"[^>]*>[\s\S]*After/);
});
