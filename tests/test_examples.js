"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const pako = require("../www/vendor/pako/pako.min.js");

const values = new Map();
const context = {
  pako, btoa, atob,
  localStorage: {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  },
};
for (const file of ["../src/main/workspace.js", "../src/main/examples.js"]) {
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, file), "utf8"),
    context,
    { filename: file },
  );
}
context.Workspace.init();

test("built-in FSM examples have valid, editable graph data", () => {
  for (const example of context.FSM_EXAMPLES) {
    assert.doesNotThrow(() => context.Workspace.createWithData(example.name, example.data));
  }
  assert.ok(context.FSM_EXAMPLES.some((example) => example.name === "Even number of 1s"));
  assert.ok(context.FSM_EXAMPLES.some((example) => example.name === "Contains 101"));
  assert.ok(context.FSM_EXAMPLES.some((example) => example.name === "ε-NFA for a or b"));
});

test("example label preference updates a copy without changing the preset", () => {
  const example = context.FSM_EXAMPLES[0];
  const data = context.fsmExampleDataWithLabelMode(example, "typst");

  assert.equal(data.labelModeDefault, "typst");
  assert.ok(data.nodes.every((node) => node.labelMode === "typst"));
  assert.ok(data.links.every((link) => link.labelMode === "typst"));
  assert.ok(example.data.nodes.every((node) => node.labelMode === "lean4"));
});

test("Mealy and Moore examples are editable, valid, and produce their documented outputs", () => {
  class Node {
    constructor(x, y) { this.x = x; this.y = y; }
  }
  class Link {
    constructor(nodeA, nodeB) { this.nodeA = nodeA; this.nodeB = nodeB; }
  }
  class SelfLink {
    constructor(node) { this.node = node; }
  }
  class StartLink {
    constructor(node) { this.node = node; }
  }
  const storage = new Map(), fields = {
    "automata-type": { value: "" }, "automata-alphabet": { value: "" },
  };
  const c = {
    Node, Link, SelfLink, StartLink, nodes: [], links: [], pako, btoa, atob,
    localStorage: {
      getItem: (key) => storage.has(key) ? storage.get(key) : null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
    },
    document: { getElementById: (id) => fields[id] || null },
    normalizeLabelMode: (mode) => mode,
    applyStyle() {}, setPageSize() {}, setPageCount() {}, setPageMargins() {},
    setConstrainToMargins() {}, PAGE_MARGIN_PRESETS: { apa: {} }, constrainToMargins: false,
  };
  for (const file of ["workspace.js", "examples.js", "label.js", "automata.js", "save.js"]) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src/main", file), "utf8"), c);
  }
  c.Workspace.init();

  function run(model, type, input) {
    let state = model.starts[0];
    const outputs = type === "moore" ? [model.nodes[state].output] : [];
    for (const symbol of input) {
      const edges = model.edges.filter((edge) => edge.from === state &&
        c.automataTransitionParts(edge.symbol, type).symbol === symbol);
      assert.equal(edges.length, 1, `${type}: state ${state}, input ${symbol}`);
      if (type === "mealy") outputs.push(c.automataTransitionParts(edges[0].symbol, type).output);
      state = edges[0].to;
      if (type === "moore") outputs.push(model.nodes[state].output);
    }
    return outputs;
  }

  for (const [type, traces] of [
    ["moore", [["", ["even"]], ["101", ["even", "odd", "odd", "even"]], ["000", ["even", "even", "even", "even"]]]],
    ["mealy", [["", []], ["0011", ["0", "0", "1", "0"]], ["0101", ["0", "1", "0", "1"]]]],
  ]) {
    const example = c.FSM_EXAMPLES.find((item) => item.data.automataType === type);
    assert.ok(example, `missing ${type} example`);
    for (const labelMode of ["lean4", "latex", "typst"]) {
      const data = c.fsmExampleDataWithLabelMode(example, labelMode);
      const id = c.Workspace.createWithData(example.name, data);
      c.Workspace.switchTo(id);
      c.deserializeState(c.Workspace.loadActive());
      const model = c.automataBuildModel();
      const report = c.automataAnalyze(model, type, c.automataAlphabet(model));
      assert.equal(fields["automata-type"].value, type);
      assert.equal(report.valid, true, report.errors.join("; "));
      for (const [input, expected] of traces) assert.deepEqual(run(model, type, input), expected);

      const edited = c.Workspace.loadActive();
      edited.nodes[0].text = "edited";
      c.Workspace.saveActive(edited);
      assert.equal(c.Workspace.loadActive().nodes[0].text, "edited");
      assert.notEqual(example.data.nodes[0].text, "edited");
    }
  }
});

test("regex output preference can use a preset, NFA, or DFA", () => {
  const example = { mode: "dfa" };

  assert.equal(context.fsmRegexExampleOutputMode(example, "suggested"), "dfa");
  assert.equal(context.fsmRegexExampleOutputMode(example, "nfa"), "nfa");
  assert.equal(context.fsmRegexExampleOutputMode(example, "dfa"), "dfa");
});

test("regex example catalog stays within backend conversion limits", () => {
  assert.ok(context.FSM_REGEX_EXAMPLES.length >= 20);
  for (const example of context.FSM_REGEX_EXAMPLES) {
    assert.ok(example.states > 0 && example.states <= 512, example.name);
    assert.ok(example.transitions >= 0 && example.transitions <= 2048, example.name);
    assert.equal(typeof example.regex, "string");
  }
});
