"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const cases = require("./fixtures/validation_cases.json");
const context = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src/main/automata.js"), "utf8"), context);

test("editor validation agrees with expected structural cases", () => {
  for (const item of cases) {
    const outputs = item.outputs || ["x"];
    const accepts = item.accepts || [0];
    const model = {
      nodes: outputs.map((output, id) => ({ id, name: "q" + id, output, accepting: accepts.includes(id) })),
      starts: item.starts || [0],
      accepts,
      edges: item.edges.map(([from, to, symbol]) => ({ from, to, symbol, labelMode: "latex" })),
    };
    const result = context.automataAnalyze(model, item.type, ["a"]);
    assert.equal(result.valid, item.valid, `${item.name}: ${result.errors.join("; ")}`);
  }
});

test("label diagnostics put individual issues on separate lines", () => {
  const model = {
    nodes: [{ id: 0, name: "q0", accepting: true }],
    starts: [0], accepts: [0], edges: [],
    labelIssues: [
      { description: "State 1", message: "Invalid subscript." },
      { description: "Arrow 1 → 1", message: "Invalid syntax." },
      { description: "Arrow 1 → 2", message: "Invalid command." },
      { description: "State 2", message: "Another issue." },
    ],
  };
  const result = context.automataAnalyze(model, "nfa", []);
  assert.equal(result.valid, false);
  assert.equal(result.errors[0],
    "4 label(s) may not match their selected input mode or could not be parsed:\n" +
    "• State 1: Invalid subscript.\n• Arrow 1 → 1: Invalid syntax.\n" +
    "• Arrow 1 → 2: Invalid command.\nSee highlighted labels in States & arrows for the remaining 1.");
});

test("stored weight diagnostics distinguish weighted and unweighted modes", () => {
  const checkbox = { checked: false };
  context.document = { getElementById: (id) => id === "pyfoma-include-weights" ? checkbox : null };
  const model = {
    nodes: [{ id: 0, name: "q0", accepting: true, finalWeight: "0" }],
    starts: [0], accepts: [0],
    edges: [{ from: 0, to: 0, symbol: "a", weight: "invalid" }],
  };
  const unweighted = context.automataAnalyze(model, "nfa", ["a"]);
  assert.equal(unweighted.valid, true);
  assert.match(unweighted.warnings.join(" "), /Invalid stored weights/);
  checkbox.checked = true;
  const weighted = context.automataAnalyze(model, "nfa", ["a"]);
  assert.equal(weighted.valid, false);
  assert.match(weighted.errors.join(" "), /Invalid stored weights/);
  delete context.document;
});

test("unsupported library export buttons are disabled and explain why", () => {
  const elements = {
    "btn-xstate": {},
    "btn-pynini": {},
    "btn-automatalib": {},
    "machine-export-availability": {},
  };
  context.document = { getElementById: (id) => elements[id] || null };
  const cases = [
    { type: "dfa", xstate: false, automatalib: false },
    { type: "nfa", xstate: true, automatalib: false },
    { type: "moore", xstate: true, automatalib: true },
    { type: "mealy", xstate: true, automatalib: true },
  ];
  for (const item of cases) {
    context.automataUpdateLibraryExportButtons(item.type, true);
    assert.equal(elements["btn-xstate"].disabled, item.xstate, item.type);
    assert.equal(elements["btn-automatalib"].disabled, item.automatalib, item.type);
    assert.equal(elements["btn-pynini"].disabled, false, item.type);
    assert.equal(elements["machine-export-availability"].hidden, !item.xstate, item.type);
    if (item.xstate) assert.match(elements["machine-export-availability"].textContent, /XState.*DFA only/);
    if (item.automatalib) assert.match(elements["machine-export-availability"].textContent, /automata-lib.*DFA and NFA only/);
  }
  context.automataUpdateLibraryExportButtons("dfa", false);
  for (const id of ["btn-xstate", "btn-pynini", "btn-automatalib"]) {
    assert.equal(elements[id].disabled, true, id);
    assert.match(elements[id].title, /Fix the listed machine property errors/);
  }
  context.automataUpdateLibraryExportButtons("dfa", true);
  assert.equal(elements["btn-xstate"].disabled, false);
  assert.equal(elements["btn-automatalib"].disabled, false);
  delete context.document;
});

test("Pynini and automata-lib DOT buttons match their machine exports", () => {
  const elements = Object.fromEntries(
    ["pyfoma", "pyformlang", "pynini", "automatalib"].map((style) => ["btn-dot-" + style, {}])
  );
  elements["btn-pynini"] = {};
  elements["btn-automatalib"] = {};
  context.document = { getElementById: (id) => elements[id] || null };
  for (const type of ["dfa", "nfa", "moore", "mealy"]) {
    for (const valid of [true, false]) {
      context.automataUpdateLibraryExportButtons(type, valid);
      context.automataUpdateDOTExportButtons(type, 1, valid);
      for (const style of ["pynini", "automatalib"]) {
        assert.equal(elements["btn-dot-" + style].disabled, elements["btn-" + style].disabled, `${type} ${valid} ${style}`);
        assert.equal(elements["btn-dot-" + style].hidden, false, type);
      }
      assert.equal(elements["btn-dot-pyfoma"].disabled, false);
      assert.equal(elements["btn-dot-pyformlang"].disabled, false);
    }
  }
  context.automataUpdateDOTExportButtons("moore", 1, true);
  assert.match(elements["btn-dot-automatalib"].title, /DFA and NFA only/);
  context.automataUpdateDOTExportButtons("dfa", 1, false);
  assert.match(elements["btn-dot-pynini"].title, /Fix the listed machine property errors/);
  context.automataUpdateDOTExportButtons("dfa", 1, true);
  assert.equal(elements["btn-dot-automatalib"].disabled, false);
  context.automataUpdateDOTExportButtons("dfa", 0, false);
  for (const style of ["pyfoma", "pyformlang", "pynini", "automatalib"]) assert.equal(elements["btn-dot-" + style].disabled, true);
  context.automataUpdateDOTExportButtons("other", 1, true);
  for (const style of ["pyfoma", "pyformlang", "pynini", "automatalib"]) assert.equal(elements["btn-dot-" + style].hidden, true);
  delete context.document;
});
