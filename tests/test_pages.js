"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const context = {
  document: { getElementById: () => null },
  canvas: { width: 0, height: 0, style: {} },
  nodes: [],
  links: [],
  constrainToMargins: false,
  pageCount: 2,
};
context.window = context;
vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, "../src/main/pages.js"), "utf8"),
  context,
  { filename: "src/main/pages.js" },
);
context.constrainToMargins = false;

test("presentation pages use a horizontal canvas and preserve page order when changing layouts", () => {
  context.pageSizeKey = "letter";
  context.pageCount = 2;
  context.nodes = [{ x: 160, y: 1156 }, { x: 180, y: 1500 }];
  context.links = [{
    nodeA: context.nodes[0],
    nodeB: context.nodes[1],
    labelDx: 3,
    labelDy: 5,
    perpendicularPart: 7,
    curvePoints: [{ t: 0.5, perpendicular: 9 }],
  }, {
    labelDx: 11,
    labelDy: 13,
    deltaX: 17,
    deltaY: -19,
  }, {
    labelDx: 23,
    labelDy: 29,
    anchorAngle: 0,
  }];
  context.currentLink = { labelDx: 31, labelDy: 37 };
  context.captionAlphabetX = 160;
  context.captionAlphabetY = 1156;

  context.setPageSize("slide-16-9", false);

  assert.ok(Math.abs(context.nodes[0].x - 1401.2121212121212) < 1e-8);
  assert.ok(Math.abs(context.nodes[0].y - 141.1764705882353) < 1e-8);
  assert.ok(context.nodes[1].x > context.nodes[0].x);
  assert.deepEqual([context.captionAlphabetX, context.captionAlphabetY], [context.nodes[0].x, context.nodes[0].y]);
  assert.deepEqual([context.links[0].labelDx, context.links[0].labelDy, context.links[0].perpendicularPart], [5, 3, -7]);
  assert.equal(context.links[0].curvePoints[0].perpendicular, -9);
  assert.ok(context.links[0].nodeB.x > context.links[0].nodeA.x);
  assert.deepEqual([context.links[1].deltaX, context.links[1].deltaY], [-19, 17]);
  assert.equal(context.links[2].anchorAngle, Math.PI / 2);
  assert.deepEqual([context.currentLink.labelDx, context.currentLink.labelDy], [37, 31]);
  assert.deepEqual([context.canvasWidthPx(), context.canvasHeightPx()], [2560, 720]);
  assert.deepEqual([context.canvas.width, context.canvas.height], [2560, 720]);
  assert.equal(context.canvas.style.width, "2560px");
  assert.equal(context.canvas.style.maxWidth, "none");
  assert.deepEqual([context.pageOrigin(1).x, context.pageOrigin(1).y], [1280, 0]);
  assert.equal(context.pageIndexForPosition(context.nodes[0].x, context.nodes[0].y), 1);

  context.setPageSize("letter", false);
  assert.ok(Math.abs(context.nodes[0].x - 160) < 1e-8);
  assert.ok(Math.abs(context.nodes[0].y - 1156) < 1e-8);
  assert.deepEqual([context.links[0].labelDx, context.links[0].labelDy, context.links[0].perpendicularPart], [3, 5, 7]);
  assert.equal(context.links[0].curvePoints[0].perpendicular, 9);
  assert.ok(Math.abs(context.links[0].nodeA.x - 160) < 1e-8);
  assert.ok(Math.abs(context.links[0].nodeB.x - 180) < 1e-8);
  assert.deepEqual([context.links[1].deltaX, context.links[1].deltaY], [17, -19]);
  assert.ok(Math.abs(context.links[2].anchorAngle) < 1e-8);
  assert.deepEqual([context.currentLink.labelDx, context.currentLink.labelDy], [31, 37]);
  assert.ok(Math.abs(context.captionAlphabetX - 160) < 1e-8);
  assert.ok(Math.abs(context.captionAlphabetY - 1156) < 1e-8);
  assert.deepEqual([context.canvas.width, context.canvas.height], [816, 2112]);
  assert.equal(context.canvas.style.width, "100%");
  assert.equal(context.canvas.style.maxWidth, "816px");
  context.currentLink = null;
});

test("presentation presets include the classic 4:3 size and keep slides horizontal", () => {
  context.pageSizeKey = "letter";
  context.pageCount = 2;
  context.nodes = [];

  context.setPageSize("slide-4-3", false);

  assert.equal(context.pagesLayOutHorizontally(), true);
  assert.deepEqual([context.pageWidthPx(), context.pageHeightPx()], [960, 720]);
  assert.deepEqual([context.canvasWidthPx(), context.canvasHeightPx()], [1920, 720]);
  assert.deepEqual([context.canvas.width, context.canvas.height], [1920, 720]);
  assert.equal(context.canvas.style.width, "1920px");
});

test("IEEE presentation selection sets 28 pt at each diagram scale without overriding saved styles", () => {
  const c = {
    document: { getElementById: () => null },
    canvas: { width: 0, height: 0, style: {} },
    nodeRadius: 30,
    nodes: [],
    links: [],
    normalizeLabelMode: (mode) => mode || "latex",
    draw: () => {},
  };
  c.window = c;
  for (const file of ["main/style.js", "main/pages.js", "main/save.js"]) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src", file), "utf8"), c, { filename: file });
  }
  c.constrainToMargins = false;
  for (const scale of [0.5, 1, 2]) {
    c.applyStyle({ diagramScale: scale, fontName: "Arial" }, false);
    c.selectPageSize("slide-ieee");
    const style = c.getStyle();
    assert.equal(c.pagesLayOutHorizontally(), true);
    assert.deepEqual([c.pageWidthPx(), c.pageHeightPx()], [1280, 720]);
    assert.equal(style.fontName, "Arial");
    for (const size of [style.stateFontSize, style.linkFontSize]) {
      assert.ok(size * scale * 0.75 >= 28 && size * scale * 0.75 < 28.01);
    }
  }
  c.applyStyle({ stateFontSize: 24, linkFontSize: 25 }, true);
  const saved = c.serializeState();
  c.setPageSize("letter", false);
  c.deserializeState(saved);
  assert.equal(c.pageSizeKey, "slide-ieee");
  assert.equal(c.getStyle().stateFontSize, 24);
  assert.equal(c.getStyle().linkFontSize, 25);
});

test("IEEE presentation selection clears paper margins and preserves later margin edits", () => {
  const c = {
    document: { getElementById: () => null },
    canvas: { width: 0, height: 0, style: {} },
    nodeRadius: 30,
    nodes: [],
    links: [],
    normalizeLabelMode: (mode) => mode || "latex",
    draw: () => {},
  };
  c.window = c;
  for (const file of ["main/style.js", "main/pages.js", "main/save.js"]) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src", file), "utf8"), c, { filename: file });
  }
  c.constrainToMargins = false;
  c.setPageCount(2);
  c.setPageMargins({ preset: "ieee2", top: 0.75, bottom: 1, left: 0.625, right: 0.625 }, false);
  c.setPageMarginMode("perPage", false);
  c.setPageMarginPage(1, { top: 2, bottom: 1, left: 1, right: 1 }, false);
  c.setPageMarginEdges({ firstTop: 1.5, lastBottom: 2 }, false);
  c.selectPageSize("slide-ieee");

  assert.equal(c.pageColumnCount(), 1);
  assert.equal(c.pageMargins.preset, "custom");
  assert.equal(c.pageMarginMode, "all");
  assert.deepEqual(Array.from(c.pageMarginPages), []);
  assert.deepEqual([c.pageMarginEdges.firstTop, c.pageMarginEdges.lastBottom], [null, null]);
  for (let page = 0; page < 2; page++) {
    const margins = c.marginsForPage(page);
    assert.deepEqual([margins.top, margins.bottom, margins.left, margins.right], [0, 0, 0, 0]);
    const rect = c.printableColumnRects(page, c.pageMarginsForExport())[0];
    assert.deepEqual([rect.width, rect.height], [1280, 720]);
  }

  c.setPageMargins({ preset: "custom", top: 0.3, bottom: 0.4, left: 0.2, right: 0.2 }, false);
  c.setPageMarginMode("edges", false);
  c.setPageMarginEdges({ firstTop: 0.5 }, false);
  const saved = c.serializeState();
  c.setPageSize("letter", false);
  c.deserializeState(saved);
  assert.equal(c.pageSizeKey, "slide-ieee");
  assert.equal(c.pageMargins.top, 0.3);
  assert.equal(c.pageMarginMode, "edges");
  assert.equal(c.pageMarginEdges.firstTop, 0.5);
});

test("landscape Letter and A4 use presentation layout and reflow between portrait and landscape", () => {
  for (const key of ["letter-landscape", "a4-landscape"]) {
    context.pageSizeKey = "letter";
    context.pageCount = 2;
    context.nodes = [{ x: 200, y: 1200 }];
    context.links = [];
    context.setPageSize(key, false);
    assert.equal(context.pagesLayOutHorizontally(), true);
    assert.equal(context.pageIndexForPosition(context.nodes[0].x, context.nodes[0].y), 1);
    assert.equal(context.canvasWidthPx(), context.pageWidthPx() * 2);
    assert.equal(context.canvasHeightPx(), context.pageHeightPx());
    context.setPageSize("letter", false);
    assert.ok(Math.abs(context.nodes[0].x - 200) < 1e-8);
    assert.ok(Math.abs(context.nodes[0].y - 1200) < 1e-8);
  }
});

test("old landscape snapshots keep their page-local layout and new snapshots stay horizontal", () => {
  context.normalizeLabelMode = (mode) => mode || "latex";
  context.applyStyle = () => {};
  context.getStyle = () => ({});
  context.Node = function (x, y) { this.x = x; this.y = y; };
  context.Link = function (a, b) { this.nodeA = a; this.nodeB = b; };
  context.SelfLink = function (node) { this.node = node; };
  context.StartLink = function (node) { this.node = node; };
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "../src/main/save.js"), "utf8"),
    context,
    { filename: "src/main/save.js" },
  );
  const legacy = {
    pageSize: "letter-landscape",
    pages: 2,
    constrainToMargins: false,
    nodes: [{ x: 200, y: 916 }, { x: 400, y: 1016 }],
    links: [{ type: "Link", nodeA: 0, nodeB: 1, parallelPart: 0.5, perpendicularPart: 10 }],
    caption: { alphabetX: 300, alphabetY: 920 },
  };
  context.deserializeState(legacy);
  assert.deepEqual([context.nodes[0].x, context.nodes[0].y], [1256, 100]);
  assert.deepEqual([context.nodes[1].x, context.nodes[1].y], [1456, 200]);
  assert.deepEqual([context.captionAlphabetX, context.captionAlphabetY], [1356, 104]);
  assert.equal(context.links[0].perpendicularPart, 10);
  const updated = context.serializeState();
  assert.equal(updated.pageLayout, "horizontal");
  context.deserializeState(updated);
  assert.deepEqual([context.nodes[0].x, context.nodes[0].y], [1256, 100]);
  assert.deepEqual([context.captionAlphabetX, context.captionAlphabetY], [1356, 104]);
});

test("page settings and label list stay outside the horizontally scrolling canvas", () => {
  class Element {
    constructor(tag) {
      this.tagName = tag;
      this.children = [];
      this.parentNode = null;
      this.style = {};
      this.id = "";
    }
    get nextSibling() {
      if (!this.parentNode) return null;
      const siblings = this.parentNode.children;
      return siblings[siblings.indexOf(this) + 1] || null;
    }
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    insertBefore(child, reference) {
      if (child === reference) return child;
      if (child.parentNode) {
        const oldSiblings = child.parentNode.children;
        oldSiblings.splice(oldSiblings.indexOf(child), 1);
      }
      child.parentNode = this;
      const index = this.children.indexOf(reference);
      this.children.splice(index < 0 ? this.children.length : index, 0, child);
      return child;
    }
    addEventListener() {}
    setAttribute() {}
  }
  const area = new Element("section");
  const wrap = area.appendChild(new Element("div"));
  wrap.id = "canvas-wrap";
  const canvas = wrap.appendChild(new Element("canvas"));
  const guide = area.appendChild(new Element("details"));
  guide.id = "standards-guide";
  const exports = area.appendChild(new Element("section"));
  exports.id = "export-area";
  function findId(element, id) {
    if (element.id === id) return element;
    for (const child of element.children) {
      const found = findId(child, id);
      if (found) return found;
    }
    return null;
  }
  const testContext = {
    canvas,
    document: {
      getElementById: (id) => findId(area, id),
      createElement: (tag) => new Element(tag),
      createTextNode: (text) => Object.assign(new Element("#text"), { textContent: text }),
    },
    nodes: [],
    links: [],
  };
  testContext.window = testContext;
  for (const file of ["main/pages.js", "main/names.js"]) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src", file), "utf8"), testContext);
  }
  testContext.refreshNamesPanel = () => {};
  testContext.wireCanvasScroll = () => {};
  testContext.setPageCount = () => {};
  testContext.syncMarginModeUI = () => {};
  testContext.wireTypstHelp = () => {};
  testContext.wireNamesUI();
  testContext.wirePagesUI();

  assert.deepEqual(wrap.children.map((child) => child.tagName), ["canvas"]);
  assert.deepEqual(area.children.map((child) => child.id), [
    "canvas-wrap", "pages-row", "page-settings-row", "page-margin-modes", "standards-guide", "names-panel", "export-area",
  ]);
});
