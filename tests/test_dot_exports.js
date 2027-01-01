"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");
const vm = require("node:vm");

const context = {};
for (const file of ["src/main/automata.js", "src/main/import_ui.js", "src/export_as/dot.js"]) {
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), context, { filename: file });
}

const model = {
  nodes: [{ id: 0, name: 'q"0' }, { id: 1, name: "q₁" }],
  starts: [0], accepts: [1],
  edges: [
    { from: 0, to: 1, symbol: "b" },
    { from: 0, to: 1, symbol: "a" },
    { from: 1, to: 1, symbol: "\\epsilon", labelMode: "latex" },
  ],
};
const snapshot = JSON.stringify({ nodes: [{ text: "q₀" }], links: [], automataAlphabet: "a,b" });
const generate = (style, data = model, type = "nfa") =>
  new context.ExportAsDOT().toDOT(style, data, type, ["a", "b"], ["Σ: {a,b}"], snapshot);

test("Pynini DOT uses bold start states and separate arcs", () => {
  const dot = generate("pynini");
  assert.match(dot, /"q0" \[label="q\\"0", shape=circle, style=bold/);
  assert.match(dot, /"q1" \[label="q₁", shape=doublecircle, style=solid/);
  assert.match(dot, /"q0" -> "q1" \[label="a"/);
  assert.match(dot, /"q0" -> "q1" \[label="b"/);
  assert.match(dot, /"q1" -> "q1" \[label="<eps>"/);
  assert.deepEqual(JSON.parse(context.extractFsmData(dot)), JSON.parse(snapshot));
});

test("automata-lib DOT uses a point start and sorted grouped edges", () => {
  const dot = generate("automatalib");
  assert.match(dot, /start_0 \[label="", shape=point/);
  assert.match(dot, /start_0 -> "q0"/);
  assert.match(dot, /"q1" \[label="q₁", shape=doublecircle/);
  assert.match(dot, /"q0" -> "q1" \[label="a,b"/);
  assert.match(dot, /"q1" -> "q1" \[label="ε"/);
  assert.deepEqual(JSON.parse(context.extractFsmData(dot)), JSON.parse(snapshot));
});

test("both styles preserve Moore and Mealy diagram labels", () => {
  const moore = { ...model, nodes: [{ id: 0, name: "q0", output: "x" }], starts: [0], accepts: [], edges: [] };
  const mealy = { ...model, edges: [{ from: 0, to: 1, symbol: "a/x" }] };
  for (const style of ["pynini", "automatalib"]) {
    assert.match(generate(style, moore, "moore"), /label="q0\/x"/);
    assert.ok(generate(style, mealy, "mealy").includes(style === "pynini" ? 'label="a:x"' : 'label="a/x"'));
  }
  assert.throws(() => generate("unknown"), /Unknown DOT export style/);
});

test("direct DOT exports reject unsupported types and invalid machines", () => {
  const ui = { window: {}, document: {}, automataBuildModel: () => model,
    automataAlphabet: () => ["a"], automataLibraryTypeError: context.automataLibraryTypeError };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src/main/fsm.js"), "utf8"), ui);
  let notice = "";
  ui.showToast = (message) => { notice = message; };
  ui.automataSelectedType = () => "mealy";
  assert.equal(ui.saveAsDOT("automatalib"), false);
  assert.match(notice, /DFA and NFA only/);
  ui.automataSelectedType = () => "dfa";
  ui.automataAnalyze = () => ({ valid: false });
  assert.equal(ui.saveAsDOT("automatalib"), false);
  assert.match(notice, /property errors/);
  assert.equal(ui.saveAsDOT("pynini"), false);
  assert.match(notice, /property errors/);
});

test("new DOT styles parse as Graphviz graphs", (t) => {
  const availability = spawnSync("python3", ["-c", "import pydot"], { encoding: "utf8" });
  if (availability.error || availability.status !== 0) return t.skip("optional pydot parser unavailable");
  for (const style of ["pynini", "automatalib"]) {
    const result = spawnSync("python3", ["-c",
      "import pydot, sys; graphs = pydot.graph_from_dot_data(sys.stdin.read()); assert len(graphs) == 1 and graphs[0].get_type() == 'digraph'"
    ], { input: generate(style), encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
  }
});
