"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

vm.runInThisContext(
  fs.readFileSync(path.join(__dirname, "../src/main/label.js"), "utf8"),
  { filename: "src/main/label.js" },
);

vm.runInThisContext(
  fs.readFileSync(path.join(__dirname, "../src/main/automata.js"), "utf8"),
  { filename: "src/main/automata.js" },
);

vm.runInThisContext(
  fs.readFileSync(path.join(__dirname, "../src/export_as/pyfoma.js"), "utf8"),
  { filename: "src/export_as/pyfoma.js" },
);

vm.runInThisContext(
  fs.readFileSync(path.join(__dirname, "../src/export_as/pyformlang.js"), "utf8"),
  { filename: "src/export_as/pyformlang.js" },
);

const exporter = new ExportAsPyFoma();

test("weighted PyFoma export preserves transition and final-state weights", () => {
  const model = {
    nodes: [{ finalWeight: "0" }, { finalWeight: "-1.25" }],
    starts: [0],
    accepts: [1],
    edges: [{ from: 0, to: 1, symbol: "a", weight: "2.50" }],
  };
  const source = exporter.toPyFoma(model, "nfa", true);

  assert.match(source, /states\[1\]\.finalweight = -1\.25/);
  assert.match(source, /add_transition\(states\[1\], \("a",\), 2\.50\)/);
});

test("unweighted PyFoma export sets final weights to zero", () => {
  const model = {
    nodes: [{ finalWeight: "0" }, { finalWeight: "0" }],
    starts: [0],
    accepts: [1],
    edges: [{ from: 0, to: 1, symbol: "a", weight: "0" }],
  };
  const source = exporter.toPyFoma(model, "nfa", false);

  assert.match(source, /states\[1\]\.finalweight = 0/);
  assert.match(source, /states\[0\]\.add_transition\(states\[1\], \("a",\)\)/);
});

test("weighted Mealy export keeps slash as its input/output separator", () => {
  const model = {
    nodes: [{ finalWeight: "0" }, { finalWeight: "0.5" }],
    starts: [0],
    accepts: [],
    edges: [{ from: 0, to: 1, symbol: "a/accept", weight: "3" }],
  };
  const source = exporter.toPyFoma(model, "mealy", true);

  assert.match(source, /states\[0\]\.add_transition\(states\[1\], \("a", "accept"\), 3\)/);
  assert.match(source, /states\[1\]\.finalweight = 0\.5/);
});

test("weighted PyFoma export rejects invalid weights", () => {
  const model = {
    nodes: [{ finalWeight: "not a number" }],
    starts: [0],
    accepts: [0],
    edges: [],
  };

  assert.throws(() => exporter.toPyFoma(model, "nfa", true), /finite numeric weight/);
});

test("PyFoma rejects reserved backslash-dot and flag symbols", () => {
  for (const symbol of ["\\.", "[[$A=x]]", "[[$A=]]", "[[!$A]]", "[[$α=β]]"]) {
    const model = {
      nodes: [{}, {}], starts: [0], accepts: [1],
      edges: [{ from: 0, to: 1, symbol }],
    };
    assert.throws(() => exporter.toPyFoma(model, "dfa", false), /reserves|flag diacritic/);
  }
});

test("Pyformlang rejects its reserved epsilon output token", () => {
  for (const kind of ["moore", "mealy"]) {
    const model = {
      nodes: [{ output: "epsilon" }], starts: [0], accepts: [],
      edges: [{ from: 0, to: 0, symbol: "a/epsilon" }],
    };
    assert.throws(() => new ExportAsPyformlang().toPyformlang(model, kind), /reserves.*epsilon/);
  }
});

test("weight validation distinguishes zero, non-zero, and invalid values", () => {
  const zero = automataWeightStatus({
    nodes: [{ name: "q0", finalWeight: "0", accepting: true }],
    edges: [{ from: 0, to: 0, weight: "-0.0" }],
  }, "nfa");
  const nonzero = automataWeightStatus({
    nodes: [{ name: "q0", finalWeight: "0", accepting: true }],
    edges: [{ from: 0, to: 0, weight: "1.5" }],
  }, "nfa");
  const invalid = automataWeightStatus({
    nodes: [{ name: "q0", finalWeight: "", accepting: true }],
    edges: [],
  }, "nfa");

  assert.deepEqual(zero, { valid: true, invalid: [], hasNonzero: false });
  assert.equal(nonzero.hasNonzero, true);
  assert.equal(invalid.valid, false);
});

test("weighted PyFoma display preserves the user's decimal notation", () => {
  let weighted = false;
  global.document = {
    getElementById(id) {
      if (id === "pyfoma-include-weights") return { checked: weighted };
      if (id === "automata-type") return { value: "mealy" };
      return null;
    },
  };
  global.StartLink = function StartLink() {};
  global.SelfLink = function SelfLink() {};
  let machineType = "mealy";
  global.document.getElementById = function (id) {
    if (id === "pyfoma-include-weights") return { checked: weighted };
    if (id === "automata-type") return { value: machineType };
    return null;
  };
  const link = {
    text: "a/accept, b/reject",
    labelMode: "lean4",
    weight: "1.0",
  };
  assert.equal(automataDisplayTransitionLabel(link), "a/accept, b/reject");
  weighted = true;
  const text = automataDisplayTransitionLabel(link);
  assert.equal(text, "a:accept/1.0, b:reject/1.0");
  machineType = "dfa";
  assert.equal(automataDisplayStateLabel({ text: "q0", isAcceptState: true, finalWeight: "3.0" }), "q0/3.0");
  delete global.document;
  delete global.StartLink;
  delete global.SelfLink;
});

test("editing a transition weight redraws its canvas label", () => {
  class FakeElement {
    constructor() {
      this.style = {};
      this.listeners = {};
      this.children = [];
    }
    addEventListener(type, listener) {
      this.listeners[type] = listener;
    }
    appendChild(child) {
      this.children.push(child);
    }
    setAttribute() {}
  }
  let draws = 0;
  const link = { text: "a", weight: "0" };
  const context = {
    document: { createElement: () => new FakeElement() },
    links: [link],
    nodes: [],
    Node: function Node() {},
    SelfLink: function SelfLink() {},
    StartLink: function StartLink() {},
    Link: function Link() {},
    draw: () => { draws++; },
    commitHistoryDebounced() {},
  };
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "../src/main/names.js"), "utf8"),
    context,
    { filename: "src/main/names.js" },
  );

  const row = context.buildNamesRow(link);
  row.weightInput.value = "2.5";
  row.weightInput.listeners.input();

  assert.equal(link.weight, "2.5");
  assert.equal(draws, 1);
});
