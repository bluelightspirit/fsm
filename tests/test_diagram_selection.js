"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

class Element {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.style = {};
    this.children = [];
    this.listeners = {};
    this.attributes = {};
    this.value = "";
  }
  appendChild(child) { this.children.push(child); }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  dispatch(name, event = {}) {
    this.listeners[name]({ target: this, stopPropagation() {}, preventDefault() {}, ...event });
  }
}

function createContext() {
  class Node {
    constructor(text) { this.text = text; this.isAcceptState = false; }
  }
  class Link {
    constructor(nodeA, nodeB, text) { this.nodeA = nodeA; this.nodeB = nodeB; this.text = text; }
  }
  class SelfLink {}
  class StartLink {}
  const rows = new Element("div");
  const context = {
    Node, Link, SelfLink, StartLink,
    nodes: [], links: [],
    selectedCaption: null, textEntryActive: false,
    document: {
      activeElement: null,
      createElement: (tag) => new Element(tag),
      getElementById: (id) => id === "names-rows" ? rows : null,
    },
    flushHistory() {},
    commitHistory() { context.commits++; },
    commitHistoryDebounced() {},
    commits: 0,
    automataNodeIsFinal: (node) => node.isAcceptState,
    automataSelectedType: () => "dfa",
  };
  const fsm = fs.readFileSync(path.join(__dirname, "../src/main/fsm.js"), "utf8");
  vm.createContext(context);
  vm.runInContext(fsm.slice(fsm.indexOf("var selectedObject = null"), fsm.indexOf("function getDrawColors()")), context);
  vm.runInContext(fsm.slice(fsm.indexOf("function deleteSelected()"), fsm.indexOf("function clearAll()")), context);
  vm.runInContext(fsm.slice(fsm.indexOf("function isEditableTarget("), fsm.indexOf("function crossBrowserRelativeMousePos(")), context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/main/names.js"), "utf8"), context);
  context.draw = () => context.refreshNamesPanel();
  context.resetCaret = () => {};
  context.canvasHasFocus = () => !context.document.activeElement;
  return context;
}

test("mixed selection toggles individual objects and deletes selected arrows and states", () => {
  const c = createContext();
  const a = new c.Node("A"), b = new c.Node("B"), d = new c.Node("D");
  const ab = new c.Link(a, b, "x"), bd = new c.Link(b, d, "y");
  c.nodes.push(a, b, d);
  c.links.push(ab, bd);
  c.selectedObject = a;
  c.selectDiagramObject(ab, true);
  c.selectDiagramObject(d, true);
  assert.ok(c.isDiagramObjectSelected(a));
  assert.ok(c.isDiagramObjectSelected(ab));
  c.selectDiagramObject(a, true);
  assert.equal(c.isDiagramObjectSelected(a), false);
  assert.ok(c.isDiagramObjectSelected(ab));
  assert.ok(c.isDiagramObjectSelected(d));
  c.deleteSelected();
  assert.deepEqual(c.nodes.map((node) => node.text), ["A", "B"]);
  assert.equal(c.links.length, 0);
  assert.equal(c.selectedObject, null);
  assert.equal(c.selectedLinks.length, 0);
});

test("list selection and accepting checkboxes update the shared model without deleting other selections", () => {
  const c = createContext();
  const a = new c.Node("A"), b = new c.Node("B");
  const ab = new c.Link(a, b, "x");
  c.nodes.push(a, b);
  c.links.push(ab);
  c.draw();
  const [aRow, bRow, linkRow] = c.__namesRows;
  aRow.select.checked = true;
  aRow.select.dispatch("change");
  linkRow.row.dispatch("click", { target: linkRow.desc, ctrlKey: true });
  assert.ok(aRow.select.checked);
  assert.ok(linkRow.select.checked);
  bRow.accept.checked = true;
  bRow.accept.dispatch("change");
  assert.equal(b.isAcceptState, true);
  assert.equal(bRow.weightInput.disabled, false);
  assert.equal(c.commits, 1);
  bRow.accept.checked = false;
  bRow.accept.dispatch("change");
  assert.equal(b.isAcceptState, false);
  assert.equal(bRow.weightInput.disabled, true);
  linkRow.row.children[7].dispatch("click");
  assert.deepEqual(c.nodes.map((node) => node.text), ["A", "B"]);
  assert.equal(c.links.length, 0);
});

test("selection checkboxes support Escape, Backspace, and Delete", () => {
  const c = createContext();
  const a = new c.Node("A"), b = new c.Node("B");
  c.nodes.push(a, b);
  c.draw();
  const [aRow, bRow] = c.__namesRows;
  aRow.select.checked = true;
  aRow.select.dispatch("change");
  bRow.select.checked = true;
  bRow.select.dispatch("change");
  bRow.select.dispatch("keydown", { key: "Escape" });
  assert.equal(aRow.select.checked, false);
  assert.equal(bRow.select.checked, false);
  bRow.select.checked = true;
  bRow.select.dispatch("change");
  bRow.select.dispatch("keydown", { key: "Backspace" });
  assert.deepEqual(c.nodes.map((node) => node.text), ["A"]);
  aRow.select.checked = true;
  aRow.select.dispatch("change");
  aRow.select.dispatch("keydown", { key: "Delete" });
  assert.equal(c.nodes.length, 0);
});

test("Backspace edits a label while typing and deletes selections after typing ends", () => {
  const c = createContext();
  const a = new c.Node("A😀"), b = new c.Node("B");
  c.nodes.push(a, b);
  c.selectedObject = a;
  c.textEntryActive = true;
  let prevented = false;
  const keydown = (event) => c.document.onkeydown({
    target: { tagName: "BODY" },
    preventDefault() { prevented = true; },
    ...event,
  });
  keydown({ key: "Backspace" });
  assert.equal(a.text, "A");
  assert.equal(c.nodes.length, 2);
  assert.equal(prevented, true);

  c.textEntryActive = false;
  c.selectedNodes = [a, b];
  keydown({ keyCode: 8 });
  assert.equal(c.nodes.length, 0);
});

test("forward Delete and Cmd/Ctrl+Backspace delete while form fields retain their keys", () => {
  for (const event of [
    { key: "Delete" },
    { key: "Backspace", metaKey: true },
    { key: "Backspace", ctrlKey: true },
    { keyCode: 46 },
  ]) {
    const c = createContext();
    const a = new c.Node("A");
    c.nodes.push(a);
    c.selectedObject = a;
    c.textEntryActive = true;
    let prevented = false;
    const keydown = (target) => c.document.onkeydown({
      target,
      preventDefault() { prevented = true; },
      ...event,
    });
    const textarea = new Element("textarea");
    c.document.activeElement = textarea;
    assert.equal(keydown(textarea), true);
    assert.equal(prevented, false);
    assert.equal(c.nodes.length, 1);
    c.document.activeElement = null;
    keydown({ tagName: "BODY" });
    assert.equal(prevented, true);
    assert.equal(c.nodes.length, 0);
  }
});
