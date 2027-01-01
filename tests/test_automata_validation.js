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
