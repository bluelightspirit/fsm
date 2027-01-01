"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const context = {
  TylaxConverter: {
    typstToLatex: (text) => text,
  },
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
vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, "../src/main/label_catalog.js"), "utf8"),
  context,
  { filename: "src/main/label_catalog.js" },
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

test("the full LaTeX and Typst catalogs render named symbols", () => {
  assert.equal(context.labelSegments("\\nrightarrow", "latex")[0].t, "↛");
  assert.equal(context.labelSegments("$arrow.r$", "typst")[0].t, "→");
  assert.equal(context.labelToLatexMath("$arrow.r$", "typst"), "$→$");
  assert.equal(context.labelSegments("$epsilon$", "typst")[0].t, "ε");
  assert.equal(context.labelSegments("$alpha$", "typst")[0].t, "α");
});

test("Lean aliases and direct Unicode handle literal braces and supplementary symbols", () => {
  assert.equal(context.labelSegments("\\emptyset", "lean4")[0].t, "∅");
  assert.equal(context.labelSegments("q_{0}", "lean4")[0].t, "q_{0}");
  assert.equal(context.labelToLatexMath("q_12", "lean4"), "q_{12}");
  const supplementary = context.labelSegments("𝔸", "lean4")[0];
  assert.equal(supplementary.t, "𝔸");
  assert.equal(supplementary.atoms.length, 1);
  assert.equal(context.labelToLatexMath("𝔸", "lean4"), "\\BbbA");
});
