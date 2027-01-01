"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function presentationExports(size, locked, fontSize) {
  const context = {
    window: null,
    document: { getElementById: () => null },
    nodes: [],
    links: [],
    styleStateColor: "",
    styleArrowColor: "",
    styleFontName: "Latin Modern Roman",
    styleStateFontSize: fontSize || 20,
    styleLinkFontSize: fontSize || 18,
    styleFontCSS: () => "18px serif",
    canvas: { getContext: () => ({ measureText: (text) => ({ width: text.length * 10 }) }) },
    labelToLatexMath: (text) => text,
    fixed: (number, digits) => Number(number).toFixed(digits),
  };
  context.window = context;
  for (const file of ["main/pages.js", "main/label.js", "export_as/latex.js", "export_as/typst.js"]) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src", file), "utf8"), context, { filename: file });
  }
  context.labelToLatexMath = (text) => text;
  context.pageSizeKey = size;
  context.pageCount = 2;
  context.constrainToMargins = locked;
  const margins = context.pageMarginsForExport();
  const latex = new context.ExportAsLaTeX();
  const typst = new context.ExportAsTypst();
  for (let page = 0; page < 2; page++) {
    const origin = context.pageOrigin(page);
    if (locked) {
      latex.beginNodeClip(page, margins, 96, context.pageWidthPx(), context.pageHeightPx());
      typst.beginNodeClip(page);
    }
    for (const exporter of [latex, typst]) {
      exporter.beginPath();
      exporter.arc(origin.x + 200, origin.y + 200, 30, 0, Math.PI * 2, false);
      exporter.stroke();
      exporter.advancedFillText("q0", "q_0", origin.x + 200, origin.y + 200, null, "typst");
      exporter.advancedFillText("a", "a", origin.x + 300, origin.y + 200, 0, "latex");
    }
    if (locked) {
      latex.endNodeClip();
      typst.endNodeClip();
    }
  }
  return {
    latex: latex.toLaTeX('{"test":true}', false, 2, margins, locked, false, "", null, "", true),
    typst: typst.toTypst('{"test":true}', false, 2, margins, locked, false, "", null, "", true),
    ordinaryLatex: latex.toLaTeX(null, true, 2, margins, locked, true),
    ordinaryTypst: typst.toTypst(null, true, 2, margins, locked, true),
  };
}

test("presentation export wraps TikZ and CeTZ in one Beamer or Touying slide per page", () => {
  for (const locked of [false, true]) {
    const output = presentationExports("letter-landscape", locked);
    assert.match(output.latex, /\\documentclass\{beamer\}/);
    assert.equal((output.latex.match(/\\begin\{frame\}/g) || []).length, 2);
    assert.match(output.latex, /\\usepackage\{tikz\}/);
    assert.match(output.latex, /paperwidth=11\.00000in,paperheight=8\.50000in/);
    assert.match(output.typst, /@preview\/touying:0\.8\.1/);
    assert.match(output.typst, /@preview\/cetz:0\.4\.2/);
    assert.equal((output.typst.match(/#centered-slide\[/g) || []).length, 2);
    assert.match(output.typst, /width: 11\.0000in, height: 8\.5000in/);
    assert.doesNotMatch(output.ordinaryLatex, /\\documentclass\{beamer\}/);
    assert.doesNotMatch(output.ordinaryTypst, /@preview\/touying/);
  }
});

test("IEEE-sized labels export at 28 pt in Beamer and Touying", () => {
  const output = presentationExports("slide-ieee", true, 37.334);
  const latexSizes = [...output.latex.matchAll(/\\fontsize\{([\d.]+)\}/g)].map((match) => Number(match[1]));
  const typstSizes = [...output.typst.matchAll(/size: ([\d.]+)pt/g)].map((match) => Number(match[1]));
  assert.ok(latexSizes.length >= 4 && latexSizes.every((size) => size === 28));
  assert.ok(typstSizes.length >= 4 && typstSizes.every((size) => size === 28));
});

module.exports = { presentationExports };
