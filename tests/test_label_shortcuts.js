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
  assert.equal(context.labelSegments(String.raw`\Sigma \setminus \{o\}`, "latex")[0].t.trim(), "Σ ∖ {o}");
  assert.equal(context.labelUnwrapMath('$"alpha"$', "typst"), '"alpha"');
  assert.equal(context.labelTypstAliasesToUnicode('"alpha" alpha'), '"alpha" α');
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
  assert.equal(context.labelToLatexMath("αβΩ", "lean4"), "\\alpha \\beta \\Omega ");
});

test("mode mismatch checks flag distinctive foreign markup but allow shared or literal syntax", () => {
  const latex = String.raw`$\Sigma \setminus \{a\}$`;
  const typst = "$Sigma without {a}$";
  assert.match(context.labelModeMismatch(latex, "typst"), /LaTeX/);
  assert.match(context.labelModeMismatch(latex, "lean4"), /Unicode mode/);
  assert.match(context.labelModeMismatch(typst, "latex"), /Typst math/);
  assert.match(context.labelModeMismatch("$q_{12}$", "typst"), /LaTeX subscript/);
  assert.match(context.labelModeMismatch("$q_(12)$", "latex"), /Typst math/);
  for (const [label, mode] of [
    [latex, "latex"], [typst, "typst"], ["$q_0$", "latex"], ["$q_0$", "typst"],
    ["q_{0}", "lean4"], [String.raw`\alpha`, "lean4"], [String.raw`\alpha`, "typst"],
    [' $"\\Sigma"$ ', "typst"],
    ["α", "lean4"], ["Σ ∖ {a}", "lean4"],
  ]) {
    assert.equal(context.labelModeMismatch(label, mode), "", `${mode}: ${label}`);
  }
});

test("compiler inputs preserve native math and normalize plain Typst labels", () => {
  assert.equal(context.labelPreviewExpression("$frac(a,b)$", "typst"), "frac(a,b)");
  assert.equal(context.labelPreviewExpression(String.raw`$\Sigma$`, "typst"), String.raw`\Sigma`);
  assert.equal(context.labelPreviewExpression("$Sigma$", "typst"), "Sigma");
  assert.equal(context.labelPreviewExpression(String.raw`$"\Sigma"$`, "typst"), String.raw`"\Sigma"`);
  assert.equal(context.labelPreviewExpression("q_0 / even", "typst"), 'q_0 "/" "even"');
  assert.equal(context.labelPreviewExpression(String.raw`\alpha`, "typst"), "α");
  assert.equal(context.labelToLatexMath(String.raw`$\frac{a}{b}$`, "latex"), String.raw`\frac{a}{b}`);
  assert.equal(context.labelToLatexMath(String.raw`\sqrt{x}`, "latex"), String.raw`\sqrt{x}`);
});

test("canvas draws mismatched labels literally, but keeps valid and export rendering", () => {
  context.window = context;
  context.document = {};
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "../src/main/fsm.js"), "utf8"),
    context,
    { filename: "src/main/fsm.js" },
  );
  context.styleStateFontSize = 20;
  context.styleLinkFontSize = 16;
  context.styleFontCSS = (size) => `${size}px serif`;
  context.constrainToMargins = false;
  const drawn = [];
  const canvas = {
    measureText: (text) => ({ width: text.length * 10 }),
    fillText: (text) => drawn.push(text),
  };
  const latex = String.raw`$\Sigma \setminus \{a\}$`;
  const typst = "$Sigma without {a}$";
  for (const [label, mode, angle] of [[latex, "typst", null], [latex, "lean4", 0], [typst, "latex", 0]]) {
    drawn.length = 0;
    context.drawText(canvas, label, 0, 0, angle, false, mode, true);
    assert.deepEqual(drawn, [label]);
  }
  drawn.length = 0;
  context.drawText(canvas, latex, 0, 0, null, false, "latex", true);
  assert.equal(drawn.join("").trim(), "Σ ∖ {a}");
  drawn.length = 0;
  context.drawText(canvas, "q_{0}", 0, 0, null, false, "lean4", true);
  assert.equal(drawn.join(""), "q_{0}");
  drawn.length = 0;
  context.drawText(canvas, "processed/3", 0, 0, null, false, "lean4", true, latex);
  assert.deepEqual(drawn, [latex]);
  const multiline = "$q_{12}$\n" + String.raw`a\nb`;
  drawn.length = 0;
  context.drawText(canvas, multiline, 0, 0, null, false, "typst", true);
  assert.deepEqual(drawn, ["$q_{12}$", String.raw`a\nb`]);
  assert.equal(context.labelCanvasWidth(canvas, multiline, "typst", true, 20), 80);

  const exported = [];
  const exporter = { measureText: canvas.measureText, advancedFillText: (text) => exported.push(text) };
  context.drawText(exporter, latex, 0, 0, null, false, "typst", true);
  assert.deepEqual(exported, [latex]);
});

test("compiler status changes invalidate labels and drive the canvas preview", () => {
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "../src/main/label_preview.js"), "utf8"),
    context,
    { filename: "src/main/label_preview.js" },
  );
  context.setTimeout = () => 1;
  const text = "$q_0$";
  let check = context.labelCompilerCheck(text, "latex", true);
  assert.equal(check.state, "pending");
  const entry = check.entries[0];
  entry.state = "invalid";
  entry.message = "parse error";
  assert.equal(context.labelCompilerCheck(text, "latex", true).message, "parse error");
  const drawn = [], images = [];
  const canvas = {
    measureText: (value) => ({ width: value.length * 10 }),
    fillText: (value) => drawn.push(value),
    drawImage: (...args) => images.push(args),
    fillStyle: "#000000",
  };
  context.drawText(canvas, text, 0, 0, null, false, "latex", true);
  assert.deepEqual(drawn, [text]);
  entry.state = "ready";
  entry.image = { width: 48, height: 48 };
  entry.scale = 2;
  context.labelPreviewColoredImage = () => entry.image;
  drawn.length = 0;
  context.drawText(canvas, text, 0, 0, null, false, "latex", true);
  assert.equal(drawn.length, 0);
  assert.equal(images.length, 1);
  assert.equal(images[0][3], 20);
  const typst = String.raw`$\Sigma$`;
  const typstCheck = context.labelCompilerCheck(typst, "typst", true);
  assert.equal(typstCheck.entries[0].expression, String.raw`\Sigma`);
  typstCheck.entries[0].state = "invalid";
  typstCheck.entries[0].message = "unknown variable: igma";
  drawn.length = 0;
  context.drawText(canvas, typst, 0, 0, null, false, "typst", true);
  assert.deepEqual(drawn, [typst]);
  assert.equal(context.labelCompilerCheck("q_{0}", "lean4", true), null);
});

test("unavailable Typst preview shows a clearly unverified simple fraction", async () => {
  context.labelPreviewCache.clear();
  context.labelPreviewQueue.length = 0;
  context.labelPreviewRunning = false;
  context.AbortController = AbortController;
  context.clearTimeout = () => {};
  context.fetch = async () => ({ ok: false, status: 404 });
  const image = { width: 48, height: 72 };
  context.TylaxConverter = { load: async () => {}, typstToLatex: () => String.raw`\frac{a}{b}` };
  context.labelPreviewFrame = async () => ({ renderLatexPreview: async () => image });
  context.labelPreviewColoredImage = () => image;
  const entry = context.labelPreviewLine("$frac(a,b)$", "typst");
  context.labelPreviewProcessQueue();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(entry.state, "unavailable");
  assert.match(entry.message, /KaTeX approximation.*not been verified/);
  assert.equal(entry.image, image);

  const drawn = [], images = [];
  const canvas = {
    measureText: text => ({ width: text.length * 10 }),
    fillText: text => drawn.push(text),
    drawImage: (...args) => images.push(args),
    fillStyle: "#000000",
  };
  context.drawText(canvas, "$frac(a,b)$", 0, 0, null, false, "typst", true);
  assert.equal(images.length, 1);
  assert.deepEqual(drawn, []);
  assert.equal(context.labelCanvasWidth(canvas, "$frac(a,b)$", "typst", true, 20), 20);
  assert.equal(context.labelCompilerCheck("$frac(a,b)$", "typst", true).state, "unavailable");

  for (const expression of ['frac (a,b)', 'frac(a+b,c)', 'frac(a,"b")', 'frac(a,b)+c']) {
    assert.equal(context.labelFallbackTypstFraction(expression), false, expression);
  }
  const syntaxError = Object.assign(new Error("invalid Typst"), { labelSyntaxError: true });
  await assert.rejects(context.labelPreviewFractionFallback({ mode: "typst", expression: "frac(a,b)" }, syntaxError), /invalid Typst/);
  context.TylaxConverter.load = async () => { throw new Error("Tylax unavailable"); };
  await assert.rejects(context.labelPreviewFractionFallback(
    { mode: "typst", expression: "frac(a,b)" }, new Error("server unavailable")
  ), /server unavailable.*Tylax unavailable/);
});

test("LaTeX conversion errors restore the editor state and report the failure", async () => {
  const selected = {};
  const messages = [];
  Object.assign(context, {
    exportCopyEnabled: () => false, exportDownloadEnabled: () => true,
    exportPresentation: () => false, exportLatexAccessibility: () => null, exportStandalone: () => true,
    latexAccessibilityError: () => "", pageMarginsForExport: () => ({}), pageCount: 1,
    hasTypstLabelsForLatexExport: () => false, exportColorTheme: () => "light",
    ExportAsLaTeX: function () {}, pageColumnCount: () => 1,
    exportFlow: () => false, exportPaged: () => true, constrainToMargins: true,
    selectedObject: selected, getExportColors: () => ({}),
    drawUsing: () => { throw new Error("Typst vector options not supported"); },
    showToast: (...args) => messages.push(args), console: { error() {} },
  });
  await context.saveAsLaTeX();
  assert.equal(context.selectedObject, selected);
  assert.equal(context.constrainToMargins, true);
  assert.match(messages[0][0], /LaTeX export failed: Typst vector options/);
  assert.equal(messages[0][1], "error");
});
