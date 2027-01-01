import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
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
  { mode: "lean4", lines: ["q₁₂", "q₀", "ε", "∅αβΩφϕϑϖϰϱ"] },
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
typst.advancedFillText("α", "α", 80, 250, null, "lean4");
typst.advancedFillMultilineText("$frac(a,b)$\n$q_0$", 120, 250, null, "typst", 20);
for (const exporter of [latex, typst]) {
  exporter.advancedFillText(String.raw`$\frac{α}{b}$`, String.raw`$\frac{α}{b}$`, 100, 370, null, "latex");
  exporter.advancedFillText("q_0 / even", "q_0 / even", 160, 370, null, "typst");
}
for (const input of ["$vec(a,b)$", "$vec(a)$", "$vec(frac(a,b),vec(c,d))$"]) {
  const converted = context.labelToLatexMath(input, "typst");
  assert.match(converted, /\\left\(\\begin\{matrix\}/, input);
  assert.doesNotMatch(converted, /\\vec/, input);
  latex.advancedFillText(input, input, 200, 400, null, "typst");
  typst.advancedFillText(input, input, 200, 400, null, "typst");
}
assert.match(context.labelToLatexMath('$"vec(a,b)"$', "typst"), /\\text\{vec\(a,b\)\}/);
assert.match(context.labelToLatexMath('$"without"$', "typst"), /\\text\{without\}/);
assert.match(context.labelToLatexMath('$vec("a:b",c)$', "typst"), /\\text\{a:b\}/);
assert.match(context.labelToLatexMath("$x-vec(a,b)$", "typst"), /\\begin\{matrix\}/);
assert.equal(context.typstRewriteVectors("αvec(a,b) + #vec(a,b)"), "αvec(a,b) + #vec(a,b)");
assert.equal(context.typstRewriteVectors("vec (a,b)"), "vec (a,b)");
assert.equal(context.typstRewriteVectors("`vec(a,b)`"), "`vec(a,b)`");
for (const input of ["$vec(delim: \"[\",a,b)$", "$vec(a,,b)$", "$vec(a;b)$", "$vec(`a,b`,c)$"]) {
  assert.throws(() => context.labelToLatexMath(input, "typst"), /vector/i, input);
}
for (const exporter of [latex, typst]) {
  exporter.advancedFillText("Σ ∖ {o}", String.raw`$\Sigma \setminus \{o\}$`, 160, 250, null, "latex");
  exporter.advancedFillText("Σ ∖ {o}", "$Sigma without {o}$", 190, 250, null, "typst");
  exporter.advancedFillText("#", String.raw`$\#$`, 160, 280, null, "latex");
  exporter.advancedFillText("#", '$"#"$', 190, 280, null, "typst");
  exporter.advancedFillText("alpha", '$"alpha"$', 220, 280, null, "typst");
  for (const [index, punctuation] of ["$", "%", "&", "_"].entries()) {
    exporter.advancedFillText(punctuation, "$\\" + punctuation + "$", 160 + index * 20, 310, null, "latex");
    exporter.advancedFillText(punctuation, '$"' + punctuation + '"$', 160 + index * 20, 340, null, "typst");
  }
}
assert.match(latex._texData, /\\text\{alpha\}/);
assert.match(typst._data, /frac\(a,b\)/);
assert.match(latex._texData, /\\frac\{α\}\{b\}/);
assert.match(latex._texData, /\\text\{\/\}.*\\text\{even\}/);
assert.match(typst._data, /q_0 "\/" "even"/);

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
    assert.match(text, /α/, `${pdf} lost a Unicode alpha label`);
    assert.match(text, /β/, `${pdf} lost a Unicode beta label`);
  }

} finally {
  for (const name of readdirSync(directory)) unlinkSync(path.join(directory, name));
  rmdirSync(directory);
}
console.log("PASS: label round trips and LaTeX/Typst compilation");
