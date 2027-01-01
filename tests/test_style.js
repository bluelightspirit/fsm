"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const context = { nodeRadius: 30 };
vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, "../src/main/style.js"), "utf8"),
  context,
  { filename: "src/main/style.js" },
);

test("diagram scale and optional state/arrow colors survive style serialization", () => {
  context.applyStyle({ diagramScale: 1.4, stateColor: "#123456", arrowColor: "#abcdef" }, false);
  assert.equal(context.getStyle().diagramScale, 1.4);
  assert.equal(context.getStyle().stateColor, "#123456");
  assert.equal(context.getStyle().arrowColor, "#abcdef");
});

test("style scale is clamped and invalid colors preserve defaults", () => {
  context.applyStyle({ diagramScale: 20, stateColor: "red", arrowColor: "invalid" }, false);
  assert.equal(context.getStyle().diagramScale, 2);
  assert.equal(context.getStyle().stateColor, "");
  assert.equal(context.getStyle().arrowColor, "");
});

test("point controls reflect the effective font size and diagram scale", () => {
  const inputs = {
    "style-stateFontSize-pt": {},
    "style-linkFontSize-pt": {},
  };
  context.document = { getElementById: (id) => inputs[id] || null };
  context.applyStyle({ stateFontSize: 24, linkFontSize: 32, diagramScale: 1.5 }, false);
  context.syncStylePointInputs();
  assert.equal(inputs["style-stateFontSize-pt"].value, "27");
  assert.equal(inputs["style-linkFontSize-pt"].value, "36");
  assert.equal(inputs["style-stateFontSize-pt"].min, "4.5");
  assert.equal(inputs["style-stateFontSize-pt"].max, "216");
});

test("point and pixel inputs stay synchronized for suggested and custom sizes", () => {
  class Element {
    constructor(tag) {
      this.tagName = tag;
      this.children = [];
      this.style = {};
      this.listeners = {};
      this.value = "";
    }
    appendChild(child) { this.children.push(child); child.parentNode = this; return child; }
    addEventListener(type, handler) { this.listeners[type] = handler; }
    setAttribute(name, value) { this[name] = value; }
    get validity() {
      const value = Number(this.value);
      return { valid: this.value !== "" && Number.isFinite(value) && value >= Number(this.min) && value <= Number(this.max) };
    }
    reportValidity() { this.reported = true; }
    dispatch(type) { this.listeners[type]({ target: this }); }
  }
  const root = new Element("div");
  function findId(element, id) {
    if (element.id === id) return element;
    for (const child of element.children) {
      const found = findId(child, id);
      if (found) return found;
    }
    return null;
  }
  const c = {
    nodeRadius: 30,
    document: {
      getElementById: (id) => findId(root, id),
      createElement: (tag) => new Element(tag),
      createTextNode: (text) => Object.assign(new Element("#text"), { textContent: text }),
    },
    canvas: { parentNode: root },
    draw: () => {},
    commitHistory: () => {},
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src/main/style.js"), "utf8"), c);
  c.wireStyleUI();
  const point = c.document.getElementById("style-stateFontSize-pt");
  const pixels = c.document.getElementById("style-stateFontSize");
  const scale = c.document.getElementById("style-diagramScale");
  const stateColor = c.document.getElementById("style-stateColor");
  const arrowColor = c.document.getElementById("style-arrowColor");
  function groupOf(id) {
    let element = c.document.getElementById(id);
    while (element && element.tagName !== "fieldset") element = element.parentNode;
    return element && element.children[0].textContent;
  }
  for (const id of ["style-stateColor", "style-stateFontSize", "style-stateFontSize-pt", "style-nodeRadius", "style-stateLineWidth"]) {
    assert.equal(groupOf(id), "States");
  }
  for (const id of ["style-arrowColor", "style-linkFontSize", "style-linkFontSize-pt", "style-lineWidth", "style-arrowSize"]) {
    assert.equal(groupOf(id), "Transitions");
  }
  for (const id of ["style-fontName", "style-diagramScale", "style-editorZoom"]) {
    assert.equal(groupOf(id), "General");
  }
  assert.ok(c.document.getElementById("style-point-sizes").children.some((option) => option.value === "28"));
  point.value = "17.25";
  point.dispatch("input");
  point.dispatch("change");
  assert.equal(Number(pixels.value), 23);
  pixels.value = "32";
  pixels.dispatch("input");
  assert.equal(point.value, "24");
  assert.equal(c.getStyle().stateColor, "");
  assert.equal(c.getStyle().arrowColor, "");
  stateColor.value = "#123456";
  stateColor.dispatch("change");
  assert.equal(c.getStyle().stateColor, "#123456");
  assert.equal(c.getStyle().arrowColor, "");
  stateColor.parentNode.children.find((child) => child.textContent === "Auto").dispatch("click");
  assert.equal(c.getStyle().stateColor, "");
  assert.equal(arrowColor.value, "#000000");
  scale.value = "0.5";
  scale.dispatch("change");
  assert.equal(point.value, "12");
  point.value = "28";
  point.dispatch("change");
  assert.ok(Math.abs(Number(pixels.value) * 0.5 * 0.75 - 28) < 1e-10);
  point.value = "999";
  point.dispatch("change");
  assert.equal(point.reported, true);
  assert.ok(Math.abs(c.getStyle().stateFontSize * 0.5 * 0.75 - 28) < 1e-10);
});

test("pointer coordinates account for canvas scroll, zoom, border, and diagram scale", () => {
  const fsmContext = {
    window: null,
    document: {},
    canvasWidthPx: () => 2000,
    canvasHeightPx: () => 1000,
    styleDiagramScale: 2,
  };
  fsmContext.window = fsmContext;
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "../src/main/fsm.js"), "utf8"),
    fsmContext,
    { filename: "src/main/fsm.js" },
  );
  fsmContext.canvas = {
    getBoundingClientRect: () => ({ left: -600, top: 80 }),
    clientLeft: 1,
    clientTop: 1,
    clientWidth: 1000,
    clientHeight: 500,
  };
  const point = fsmContext.crossBrowserRelativeMousePos({ clientX: 101, clientY: 281 });
  assert.deepEqual([point.x, point.y], [1200, 450]);
});

test("diagram scale transforms each caption position once and restores it", () => {
  const fsmContext = {
    window: null,
    document: {},
    pageCount: 1,
    pageWidthPx: () => 1000,
    pageHeightPx: () => 800,
    canvasWidthPx: () => 1000,
    canvasHeightPx: () => 800,
    styleDiagramScale: 1.5,
    styleStateFontSize: 20,
    styleLinkFontSize: 18,
    styleStateLineWidth: 1,
    styleLineWidth: 1,
    styleArrowSize: 8,
    nodeRadius: 30,
    captionAlphabetX: 600,
    captionAlphabetY: 500,
    captionLanguageX: 400,
    captionLanguageY: 300,
  };
  fsmContext.window = fsmContext;
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "../src/main/fsm.js"), "utf8"),
    fsmContext,
    { filename: "src/main/fsm.js" },
  );

  const duringDraw = fsmContext.withDiagramScale(() => ({
    alphabet: [fsmContext.captionAlphabetX, fsmContext.captionAlphabetY],
    language: [fsmContext.captionLanguageX, fsmContext.captionLanguageY],
  }));

  assert.deepEqual(duringDraw.alphabet, [650, 550]);
  assert.deepEqual(duringDraw.language, [350, 250]);
  assert.equal(fsmContext.captionAlphabetX, 600);
  assert.equal(fsmContext.captionAlphabetY, 500);
  assert.equal(fsmContext.captionLanguageX, 400);
  assert.equal(fsmContext.captionLanguageY, 300);
});
