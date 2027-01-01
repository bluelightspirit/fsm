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
