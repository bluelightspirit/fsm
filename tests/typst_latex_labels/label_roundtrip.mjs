import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import vm from "node:vm";
import init, { typstToLatex } from "../../www/vendor/tylax/tylax.js";

await init({ module_or_path: readFileSync(new URL("../../www/vendor/tylax/tylax_bg.wasm", import.meta.url)) });

const root = new URL("../../", import.meta.url);
const context = {
  styleStateColor: "", styleArrowColor: "", styleFontName: "DejaVu Sans",
  styleStateFontSize: 20, styleLinkFontSize: 18,
  styleFontCSS: () => "18px serif",
  canvas: { getContext: () => ({ measureText: (text) => ({ width: text.length * 10 }) }) },
  fixed: (number, digits) => Number(number).toFixed(digits),
  greekLetterNames: [
    "Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta",
    "Iota", "Kappa", "Lambda", "Mu", "Nu", "Xi", "Omicron", "Pi", "Rho",
    "Sigma", "Tau", "Upsilon", "Phi", "Chi", "Psi", "Omega",
  ],
};
for (const file of [
  "src/main/label.js", "src/main/label_catalog.js", "src/main/tylax.js",
  "src/export_as/latex.js", "src/export_as/typst.js",
]) {
  vm.runInNewContext(readFileSync(new URL(file, root), "utf8"), context, { filename: file });
}
context.TylaxConverter = { typstToLatex: (text) => context.typstMathToLatex(text, typstToLatex) };

const cases = [
  { mode: "latex", lines: ["q_{12}", "q_{0}", "\\epsilon", "\\emptyset\\cup\\alpha"] },
  { mode: "typst", lines: ["$q_(12)$", "$q_0$", "$epsilon$", "$emptyset union alpha$"] },
  { mode: "lean4", lines: ["q₁₂", "q₀", "ε", "∅"] },
];
function segments(text, mode) {
  return Array.from(context.labelSegments(text, mode), (part) => ({
    text: part.t.replace(/\s/g, ""), sub: part.sub, sup: part.sup,
  })).filter((part) => part.text);
}

for (const { mode, lines } of cases) {
  for (const line of lines) {
    const latex = context.labelToLatexMath(line, mode);
    assert.deepEqual(segments(latex, "latex"), segments(line, mode), `${mode}: ${line} → ${latex}`);
  }
}
for (const [mode, escaped, expected] of [
  ["latex", String.raw`q_{12}\\a`, "q_{12}\na"],
  ["typst", String.raw`q_(12)\a`, "q_(12)\na"],
  ["lean4", String.raw`q₁₂\na`, "q₁₂\na"],
]) {
  assert.equal(context.labelTextWithLineBreakEscapes(escaped, mode, true), expected);
  assert.equal(context.labelTextWithLineBreakEscapes(escaped, mode, false), escaped);
}

const latex = new context.ExportAsLaTeX();
const typst = new context.ExportAsTypst();
for (const [index, { mode, lines }] of cases.entries()) {
  for (const exporter of [latex, typst]) {
    exporter.advancedFillText(lines[0], lines[0], 25, 40 + index * 60, null, mode);
    exporter.advancedFillMultilineText(lines.join("\n"), 75, 40 + index * 60, null, mode, 20);
    exporter.advancedFillMultilineText(lines.join("\n"), 120, 40 + index * 60, 0, mode, 18);
  }
}
assert.match(latex._texData, /align=center/);
assert.match(latex._texData, /\\\\\n/);
assert.match(typst._data, /\\\n/);

const latexDocument = String.raw`\documentclass{article}
\usepackage{amsmath,unicode-math,tikz}
\setmathfont{Latin Modern Math}
\begin{document}
\begin{tikzpicture}
` + latex._texData + String.raw`\end{tikzpicture}
\end{document}
`;
const typstDocument = `#import "@preview/cetz:0.4.2"\n#import "@preview/mitex:0.2.8": mi\n` +
  `#cetz.canvas({\n  import cetz.draw: *\n${typst._data}})\n`;

const directory = mkdtempSync(path.join(homedir(), "fsm-labels-"));
try {
  writeFileSync(path.join(directory, "labels.tex"), latexDocument);
  writeFileSync(path.join(directory, "labels.typ"), typstDocument);
  execFileSync("xelatex", ["-no-shell-escape", "-interaction=nonstopmode", "-halt-on-error", "labels.tex"], {
    cwd: directory, stdio: "pipe",
  });
  execFileSync("typst", ["compile", "labels.typ", "labels-typst.pdf"], { cwd: directory, stdio: "pipe" });
  for (const pdf of ["labels.pdf", "labels-typst.pdf"]) {
    const text = execFileSync("pdftotext", [pdf, "-"], { cwd: directory, encoding: "utf8" }).normalize("NFKC");
    assert.ok((text.match(/q/g) || []).length >= 9, `${pdf} lost a state or transition label: ${text}`);
    assert.match(text, /12/);
    assert.ok((text.match(/[εϵ]/g) || []).length >= 6, `${pdf} lost a multiline epsilon label: ${text}`);
  }

  const unsupported = new context.ExportAsTypst();
  unsupported.advancedFillText("α", "α", 80, 80, null, "lean4");
  writeFileSync(path.join(directory, "unicode-alpha.typ"),
    `#import "@preview/cetz:0.4.2"\n#import "@preview/mitex:0.2.8": mi\n` +
    `#cetz.canvas({\n  import cetz.draw: *\n${unsupported._data}})\n`);
  const alpha = spawnSync("typst", ["compile", "unicode-alpha.typ", "unicode-alpha.pdf"], {
    cwd: directory, encoding: "utf8",
  });
  if (alpha.error) throw alpha.error;
  if (alpha.status !== 0) {
    assert.match(alpha.stderr, /unknown command: \\mupalpha/);
    console.warn("Known limitation: MiTeX rejects Unicode-mode α exported as \\\\mupalpha.");
  } else {
    console.log("Unicode-mode α compiled; recheck the documented MiTeX limitation.");
  }
} finally {
  for (const name of readdirSync(directory)) unlinkSync(path.join(directory, name));
  rmdirSync(directory);
}
console.log("PASS: label round trips and LaTeX/Typst compilation");
if (typstToLatex("vec(a,b)") === String.raw`\vec{a}{b}`) {
  console.warn("Known limitation: Tylax converts Typst vec(a,b) to \\\\vec{a}{b}, not a two-element vector.");
}
if (context.labelToTypstMath("$frac(a,b)$", "typst").includes('"frac"')) {
  console.warn("Known limitation: the canvas parser treats Typst frac(a,b) as text in multiline Typst exports.");
}
