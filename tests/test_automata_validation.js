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
