"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const context = {
  greekLetterNames: [
    "Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta",
    "Iota", "Kappa", "Lambda", "Mu", "Nu", "Xi", "Omicron", "Pi", "Rho",
    "Sigma", "Tau", "Upsilon", "Phi", "Chi", "Psi", "Omega",
  ],
};
vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, "../src/main/label.js"), "utf8"),
  context,
  { filename: "src/main/label.js" },
);

test("FormalSketch Greek and subscript shortcuts work directly in labels", () => {
  assert.equal(context.labelSegments("\\beta", "latex")[0].t, "β");
  const state = context.labelSegments("S_0", "latex");
  assert.equal(state[0].t, "S");
  assert.equal(state[1].sub, true);
  assert.equal(state[1].t, "0");
});

test("common set symbols, ASCII arrows, and Unicode subscripts remain supported", () => {
  assert.equal(context.labelSegments("\\emptyset", "latex")[0].t, "∅");
  assert.equal(context.labelSegments("\\cup", "latex")[0].t, "∪");
  assert.equal(context.labelSegments("->", "latex")[0].t, "→");
  assert.equal(context.labelToLatexMath("q₁₂", "lean4"), "q_{12}");
});
