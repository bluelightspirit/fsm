"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const context = {};
vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, "../src/main/simulation.js"), "utf8"),
  context,
  { filename: "src/main/simulation.js" },
);

test("NFA simulation applies epsilon closure before and after each input symbol", () => {
  const result = context.automataSimulateNfa({
    nodes: [{ name: "q0" }, { name: "q1" }, { name: "q2" }, { name: "q3" }],
    starts: [0],
    accepts: [3],
    alphabet: ["a"],
    edges: [
      { from: 0, to: 1, symbol: "ε" },
      { from: 1, to: 2, symbol: "a" },
      { from: 1, to: 3, symbol: "a" },
      { from: 2, to: 3, symbol: "ε" },
    ],
  }, "a");

  assert.deepEqual(Array.from(result.steps[0].active), [0, 1]);
  assert.deepEqual(Array.from(result.steps[1].active), [2, 3]);
  assert.equal(result.accepted, true);
});

test("simulation rejects missing paths and accepts the empty word through epsilon closure", () => {
  const base = {
    nodes: [{ name: "start" }, { name: "final" }],
    starts: [0],
    accepts: [1],
    alphabet: ["a"],
    edges: [{ from: 0, to: 1, symbol: "ε" }],
  };
  assert.equal(context.automataSimulateNfa(base, "").accepted, true);
  assert.equal(context.automataSimulateNfa(base, "a").accepted, false);
});

test("simulation tokenizes multi-character alphabets and reports ambiguous input", () => {
  assert.deepEqual(
    Array.from(context.automataSimulationTokenize("abx", ["ab", "x"])),
    ["ab", "x"],
  );
  assert.throws(
    () => context.automataSimulationTokenize("aa", ["a", "aa"]),
    /more than one valid tokenization/,
  );
  assert.throws(
    () => context.automataSimulationTokenize("a,z", ["a", "b"]),
    /outside the alphabet/,
  );
});

test("weighted simulation minimizes path and final costs, including negative edges", () => {
  const model = {
    nodes: [{ finalWeight: "0" }, { finalWeight: "2" }, { finalWeight: "-2" }],
    starts: [0], accepts: [1, 2], alphabet: ["a"],
    edges: [
      { from: 0, to: 1, symbol: "a", weight: "1" },
      { from: 0, to: 2, symbol: "a", weight: "4" },
      { from: 0, to: 0, symbol: "ε", weight: "1" },
    ],
  };
  assert.equal(context.automataMinimumWeightedCost(model, "a").costText, "2");
  assert.equal(context.automataMinimumWeightedCost(model, "").accepted, false);
  model.edges.push({ from: 0, to: 0, symbol: "ε", weight: "-1" });
  assert.equal(context.automataMinimumWeightedCost(model, "a").unbounded, true);
  assert.equal(context.automataMinimumWeightedCost(model, "").unbounded, false);
});

test("weighted simulation ignores negative cycles that cannot reach acceptance", () => {
  const model = {
    nodes: [{}, { finalWeight: "0.5" }, {}],
    starts: [0], accepts: [1], alphabet: ["a"],
    edges: [
      { from: 0, to: 1, symbol: "a", weight: "2" },
      { from: 0, to: 2, symbol: "ε", weight: "0" },
      { from: 2, to: 2, symbol: "ε", weight: "-1" },
    ],
  };
  assert.equal(context.automataMinimumWeightedCost(model, "a").costText, "2.5");
  model.edges[0].weight = "1e308";
  model.nodes[1].finalWeight = "1e308";
  assert.equal(context.automataMinimumWeightedCost(model, "a").costText, "2e308");
});

test("weighted simulation detects tiny negative cycles without rounding zero cycles negative", () => {
  const model = {
    nodes: [{ finalWeight: "0" }, {}, {}],
    starts: [0], accepts: [0], alphabet: [],
    edges: [
      { from: 0, to: 1, symbol: "ε", weight: "-0.3" },
      { from: 1, to: 2, symbol: "ε", weight: "0.1" },
      { from: 2, to: 0, symbol: "ε", weight: "0.2" },
    ],
  };
  assert.equal(context.automataMinimumWeightedCost(model, "").costText, "0");
  model.edges[2].weight = "0.199999999999999999999999999999";
  assert.equal(context.automataMinimumWeightedCost(model, "").unbounded, true);
  model.edges = [{ from: 0, to: 0, symbol: "ε", weight: "-1e-400" }];
  assert.equal(context.automataMinimumWeightedCost(model, "").unbounded, true);
  model.edges[0].weight = "1e-999999";
  assert.throws(() => context.automataMinimumWeightedCost(model, ""), /precision limit/);
});
