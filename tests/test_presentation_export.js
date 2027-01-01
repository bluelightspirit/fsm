"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function presentationExports(size, locked, fontSize, dark = false, custom = false) {
  const context = {
    window: null,
    document: { getElementById: () => null },
    nodes: [],
    links: [],
    styleStateColor: custom ? "#123456" : "",
    styleArrowColor: custom ? "#abcdef" : "",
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
  for (const exporter of [latex, typst]) {
    exporter.darkPage = dark;
    exporter.strokeStyle = custom ? "#123456" : dark ? "white" : "black";
    exporter.fillStyle = custom ? "#123456" : dark ? "white" : "black";
  }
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
      if (custom) exporter.fillStyle = "#abcdef";
      exporter.advancedFillText("a", "a", origin.x + 300, origin.y + 200, 0, "latex");
      if (custom) exporter.fillStyle = "#123456";
    }
    if (locked) {
      latex.endNodeClip();
      typst.endNodeClip();
    }
  }
  const flow = {
    width: 816, contentWidth: 624, left: 96, right: 96, top: 96, bottom: 96, gap: 24,
    bounds: { x: 100, y: 100, width: 300, height: 200 },
    pageBounds: [{ x: 100, y: 100, width: 300, height: 200, empty: false }],
    diagramTop: 120, diagramHeight: 320,
  };
  return {
    latex: latex.toLaTeX('{"test":true}', false, 2, margins, locked, false, "", null, "", true),
    typst: typst.toTypst('{"test":true}', false, 2, margins, locked, false, "", null, "", true),
    ordinaryLatex: latex.toLaTeX(null, true, 2, margins, locked, true),
    ordinaryTypst: typst.toTypst(null, true, 2, margins, locked, true),
    flowLatex: latex.toLaTeX(null, true, 1, margins, locked, "flow", "After", flow, "Before"),
    flowTypst: typst.toTypst(null, true, 1, margins, locked, "flow", "After", flow, "Before"),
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

test("dark document exports set page and diagram colors", () => {
  const output = presentationExports("letter-landscape", true, 20, true);
  const flow = presentationExports("letter-landscape", false, 20, true);
  for (const latex of [output.latex, output.ordinaryLatex, flow.flowLatex]) {
    assert.match(latex, /\\pagecolor\{black\}/);
    assert.match(latex, /\\color\{white\}/);
    assert.match(latex, /draw=white/);
    assert.match(latex, /text=white/);
  }
  for (const typst of [output.typst, output.ordinaryTypst, flow.flowTypst]) {
    assert.match(typst, /#set page\(fill: black\)/);
    assert.match(typst, /#set text\(fill: white\)/);
    assert.match(typst, /paint: white/);
    assert.match(typst, /text\(fill: white/);
  }
});

test("document exports retain independent custom state and transition label colors", () => {
  const output = presentationExports("letter-landscape", true, 20, true, true);
  assert.match(output.latex, /text=fsmStateColor/);
  assert.match(output.latex, /text=fsmArrowColor/);
  assert.match(output.latex, /\\definecolor\{fsmStateColor\}\{HTML\}\{123456\}/);
  assert.match(output.latex, /\\definecolor\{fsmArrowColor\}\{HTML\}\{ABCDEF\}/);
  assert.match(output.typst, /text\(fill: rgb\(7\.06%, 20\.39%, 33\.73%\)/);
  assert.match(output.typst, /text\(fill: rgb\(67\.06%, 80\.39%, 93\.73%\)/);
});

test("IEEE-sized labels export at 28 pt in Beamer and Touying", () => {
  const output = presentationExports("slide-ieee", true, 37.334);
  const latexSizes = [...output.latex.matchAll(/\\fontsize\{([\d.]+)\}/g)].map((match) => Number(match[1]));
  const typstSizes = [...output.typst.matchAll(/size: ([\d.]+)pt/g)].map((match) => Number(match[1]));
  assert.ok(latexSizes.length >= 4 && latexSizes.every((size) => size === 28));
  assert.ok(typstSizes.length >= 4 && typstSizes.every((size) => size === 28));
});

test("tagged LaTeX requires supported layout and explicit, valid metadata", () => {
  const c = {
    document: { getElementById: () => null }, nodes: [], links: [],
    styleStateColor: "", styleArrowColor: "", styleFontName: "Latin Modern Roman",
    fixed: (number, digits) => Number(number).toFixed(digits),
  };
  c.window = c;
  for (const file of ["main/pages.js", "export_as/latex.js"]) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src", file), "utf8"), c, { filename: file });
  }
  const options = { title: "Test", description: "Two states connected by a.", language: "en-US" };
  const margins = c.pageMarginsForExport();
  assert.equal(c.latexAccessibilityError(options, true, 1, margins, false), "");
  assert.match(c.latexAccessibilityError({ ...options, description: " " }, true, 1, margins, false), /description/);
  assert.match(c.latexAccessibilityError(options, true, 2, margins, false), /each editor page/);
  const multi = { ...options, pageDescriptions: ["First page.", "Second page."] };
  assert.equal(c.latexAccessibilityError(multi, true, 2, margins, false), "");
  assert.match(c.latexAccessibilityError({ ...multi, pageDescriptions: ["First page.", " "] }, true, 2, margins, false), /page 2/);
  assert.match(c.latexAccessibilityError({ ...multi, pageDescriptions: ["First page.", "bad\0"] }, true, 2, margins, false), /control characters/);
  assert.match(c.latexAccessibilityError({ ...options, title: "" }, true, 1, margins, false), /title/);
  assert.match(c.latexAccessibilityError({ ...options, title: "Test\0" }, true, 1, margins, false), /control characters/);
  assert.match(c.latexAccessibilityError({ ...options, language: "en_US" }, true, 1, margins, false), /language/);
  for (const [full, pages, columns, presentation] of [
    [false, 1, 1, false], [true, 1, 1, true],
  ]) {
    assert.match(c.latexAccessibilityError(options, full, pages, { columns }, presentation), /full document/);
  }
  const twoColumns = { ...options, columnDescriptions: [["Left page 1", "Right page 1"], ["Left page 2", "Right page 2"]] };
  assert.equal(c.latexAccessibilityError(twoColumns, true, 2, { columns: 2 }, false), "");
  assert.match(c.latexAccessibilityError({ ...twoColumns, columnDescriptions: [["Left", "Right"], ["Left", ""]] }, true, 2, { columns: 2 }, false), /page 2, right column/);
  assert.match(c.latexAccessibilityError({ ...twoColumns, columnDescriptions: [["Left", "Right"]] }, true, 2, { columns: 2 }, false), /each page and column/);
  assert.match(c.latexAccessibilityError({ ...twoColumns, columnDescriptions: [["Left", "Right"], ["Left", "bad\0"]] }, true, 2, { columns: 2 }, false), /control characters/);
  const exporter = new c.ExportAsLaTeX();
  const tagged = exporter.toLaTeX(null, true, 1, margins, false, "flow", "", null, "", false, options);
  assert.match(tagged, /^\\DocumentMetadata\{lang=en-US,pdfstandard=ua-2,tagging=on/);
  assert.match(tagged, /\\hypersetup\{pdftitle=\{Test\},pdfdisplaydoctitle\}/);
  assert.match(tagged, /alt=\{Two states connected by a\.\}/);
  c.pageCount = 2;
  const multiTagged = exporter.toLaTeX(null, true, 2, margins, false, "flow", "", null, "", false, multi);
  assert.match(multiTagged, /alt=\{First page\.\}[\s\S]*\\newpage[\s\S]*alt=\{Second page\.\}/);
  c.setPageMargins({ preset: "custom2", top: 1, bottom: 1, left: 1, right: 1 }, false);
  const taggedColumns = exporter.toLaTeX(null, true, 2, c.pageMarginsForExport(), false, "flow", "", null, "", false, twoColumns);
  assert.match(taggedColumns, /alt=\{Left page 1\}[\s\S]*alt=\{Right page 1\}[\s\S]*alt=\{Left page 2\}[\s\S]*alt=\{Right page 2\}/);
  assert.throws(() => exporter.toLaTeX(null, true, 1, margins, false, true, "", null, "", false, options), /fit-to-content/);
  assert.doesNotMatch(exporter.toLaTeX(null, true, 1, margins, false, "flow"), /\\DocumentMetadata/);
});

test("large LaTeX snapshots round-trip in bounded comment lines", () => {
  const c = { document: { getElementById: () => null }, nodes: [], links: [], styleStateColor: "", styleArrowColor: "" };
  c.window = c;
  for (const file of ["main/pages.js", "main/import_ui.js", "export_as/latex.js"]) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src", file), "utf8"), c, { filename: file });
  }
  const json = JSON.stringify({ nodes: [{ text: "😀  ".repeat(12000) }], links: [] });
  const latex = new c.ExportAsLaTeX().toLaTeX(json, true, 1, c.pageMarginsForExport(), false, true);
  assert.ok(latex.split("\n").filter((line) => line.startsWith("% fsm-data")).every((line) => Buffer.byteLength(line) < 20000));
  assert.equal(c.extractFsmData(latex), json);
  assert.equal(c.extractFsmData(latex.replaceAll("\n", "\r\n")), json);
  assert.equal(c.extractFsmData('% fsm-data: {"nodes":[],"links":[]}\n'), '{"nodes":[],"links":[]}');
});

module.exports = { presentationExports };
