import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = new URL("../../../", import.meta.url);
const fixture = new URL(".", import.meta.url);
const directory = mkdtempSync(path.join(homedir(), "fsm-paper-"));
const context = {
  document: { getElementById: () => null },
  canvas: { getContext: () => ({ measureText: (text) => ({ width: text.length * 10 }) }) },
  nodes: [], links: [], styleStateColor: "", styleArrowColor: "",
  styleFontName: "Times New Roman", styleStateFontSize: 20, styleLinkFontSize: 18,
  styleFontCSS: () => "18px serif", nodeRadius: 30,
  fixed: (number, digits) => Number(number).toFixed(digits),
};
context.window = context;
for (const file of ["main/pages.js", "main/label.js", "export_as/latex.js", "export_as/typst.js"]) {
  vm.runInNewContext(readFileSync(new URL("src/" + file, root), "utf8"), context, { filename: file });
}
context.labelToLatexMath = (text) => text;

function compile(name, extension, input) {
  const source = path.join(directory, name + "." + extension);
  const pdf = path.join(directory, name + ".pdf");
  writeFileSync(source, input);
  if (extension === "tex") {
    execFileSync("xelatex", ["-no-shell-escape", "-interaction=nonstopmode", "-halt-on-error",
      "-output-directory", directory, source], { cwd: directory, stdio: "pipe", encoding: "utf8" });
  } else {
    execFileSync("typst", ["compile", source, pdf], { cwd: directory, stdio: "pipe", encoding: "utf8" });
  }
  return pdf;
}

function text(pdf) {
  return execFileSync("pdftotext", ["-layout", pdf, "-"], { encoding: "utf8" }).normalize("NFKC");
}

function measurements(pdf) {
  const report = execFileSync("python3", [fileURLToPath(new URL("scripts/measure_margins.py", root)),
    "--dpi", "96", pdf], { encoding: "utf8" });
  return [...report.matchAll(/solid\s+: left\s+([\d.]+)\s+top\s+([\d.]+)\s+right\s+([\d.]+)\s+bottom\s+([\d.]+)/g)]
    .map((match) => match.slice(1).map(Number));
}

function diagramColumnsHaveInk(pdf, page) {
  const image = path.join(directory, "page-" + path.basename(pdf) + "-" + page);
  execFileSync("pdftoppm", ["-f", String(page), "-l", String(page), "-r", "96",
    "-gray", "-singlefile", pdf, image], { stdio: "pipe" });
  const data = readFileSync(image + ".pgm");
  const header = /^P5\s+(\d+)\s+(\d+)\s+255\s/.exec(data.toString("latin1", 0, 100));
  assert.ok(header, "expected a grayscale PGM image");
  const width = Number(header[1]), height = Number(header[2]), offset = header[0].length;
  assert.deepEqual([width, height], [816, 1056]);
  return [[120, 320], [490, 680]].map(([left, right]) => {
    let count = 0;
    for (let y = 120; y < 450; y++) for (let x = left; x < right; x++) {
      if (data[offset + y * width + x] < 128) count++;
    }
    return count;
  });
}

function exporterPair() {
  return [new context.ExportAsLaTeX(), new context.ExportAsTypst()];
}

function label(exporter, x, y, value) {
  exporter.arc(x, y, 26, 0, Math.PI * 2, false);
  exporter.advancedFillText(value, value, x, y, null, "latex");
}

try {
  for (const extension of ["tex", "typ"]) {
    const pdf = compile("existing-" + extension, extension,
      readFileSync(new URL("margintesting3_ieee_sample." + extension, fixture), "utf8"));
    const pages = measurements(pdf);
    assert.equal(pages.length, 2, extension + " fixture page count");
    assert.ok(text(pdf).includes("An automaton for"), extension + " fixture prose");
    console.log(`${extension} existing fixture: two pages; ink margins ${JSON.stringify(pages)}`);
  }

  context.pageSizeKey = "letter";
  context.pageCount = 2;
  context.setPageMargins({ preset: "custom", top: 1, bottom: 1, left: 1, right: 1 }, false);
  context.setPageMarginMode("edges", false);
  context.setPageMarginEdges({ firstTop: 1.5, lastBottom: 2 }, false);
  const margins = context.pageMarginsForExport();
  for (const [index, exporter] of exporterPair().entries()) {
    for (let page = 0; page < 2; page++) {
      exporter.beginNodeClip(page, margins, 96, context.pageWidthPx(), context.pageHeightPx());
      const y = context.pageOrigin(page).y;
      exporter.beginPath();
      exporter.moveTo(160, y);
      exporter.lineTo(160, y + context.pageHeightPx());
      exporter.stroke();
      label(exporter, 240, y + 300, page ? "B" : "A");
      exporter.endNodeClip();
    }
    const extension = index ? "typ" : "tex";
    const output = index
      ? exporter.toTypst(null, true, 2, margins, true, true)
      : exporter.toLaTeX(null, true, 2, margins, true, true);
    const pages = measurements(compile("edges-" + extension, extension, output));
    assert.equal(pages.length, 2, extension + " edge page count");
    for (const [page, top, bottom] of [[0, 144, 96], [1, 96, 192]]) {
      assert.ok(Math.abs(pages[page][1] - top) <= 2, `${extension} page ${page + 1} top: ${pages[page][1]}`);
      assert.ok(Math.abs(pages[page][3] - bottom) <= 2, `${extension} page ${page + 1} bottom: ${pages[page][3]}`);
    }
    console.log(`${extension} generated edge margins: ${JSON.stringify(pages)}`);
  }

  context.pageCount = 1;
  context.setPageMarginMode("all", false);
  const flowMargins = context.pageMarginsForExport();
  const flow = {
    width: 496, contentWidth: 304, left: 96, right: 96, top: 96, bottom: 96, gap: 24,
    bounds: { x: 120, y: 180, width: 304, height: 100 },
    pageBounds: [{ x: 120, y: 180, width: 304, height: 100, empty: false }],
    diagramTop: 144, diagramHeight: 244,
  };
  for (const [index, exporter] of exporterPair().entries()) {
    label(exporter, 200, 220, "Q");
    const extension = index ? "typ" : "tex";
    const output = index
      ? exporter.toTypst(null, true, 1, flowMargins, false, "flow", "AfterMarker", flow, "BeforeMarker")
      : exporter.toLaTeX(null, true, 1, flowMargins, false, "flow", "AfterMarker", flow, "BeforeMarker");
    const content = text(compile("flow-" + extension, extension, output));
    assert.match(content, /BeforeMarker/);
    assert.match(content, /AfterMarker/);
    assert.ok(content.indexOf("Q") > content.indexOf("BeforeMarker"), `${extension} flow order: ${content}`);
    assert.ok(content.indexOf("AfterMarker") > content.indexOf("Q"), `${extension} flow order: ${content}`);
    console.log(`${extension} generated flow: before, state label, after`);
  }

  context.pageCount = 2;
  const typstFlow = new context.ExportAsTypst();
  label(typstFlow, 200, 220, "A");
  label(typstFlow, 200, context.pageHeightPx() + 220, "B");
  const tallPdf = compile("flow-multipage-typ", "typ",
    typstFlow.toTypst(null, true, 2, context.pageMarginsForExport(), false,
      "flow", "AfterMarker", flow, "BeforeMarker"));
  const tallInfo = execFileSync("pdfinfo", [tallPdf], { encoding: "utf8" });
  assert.match(tallInfo, /Pages:\s+1\b/);
  const tallSize = /Page size:\s+[\d.]+\s+x\s+([\d.]+)\s+pts/.exec(tallInfo);
  assert.ok(tallSize && Number(tallSize[1]) > 792, "Typst flow page should be taller than Letter");
  const tallText = text(tallPdf);
  for (const value of ["BeforeMarker", "A", "B", "AfterMarker"]) assert.ok(tallText.includes(value));
  console.log(`typ multi-page fit-content flow: one ${tallSize[1]} pt tall page`);

  context.pageCount = 2;
  context.setPageMargins({ preset: "ieee2", top: 0.75, bottom: 1, left: 0.625, right: 0.625 }, false);
  context.setPageMarginMode("edges", false);
  context.setPageMarginEdges({ firstTop: 1.5, lastBottom: 2 }, false);
  const ieeeMargins = context.pageMarginsForExport();
  for (const [index, exporter] of exporterPair().entries()) {
    for (let page = 0; page < 2; page++) {
      exporter.beginNodeClip(page, ieeeMargins, 96, context.pageWidthPx(), context.pageHeightPx());
      const rects = context.pageColumnRectsForExport(page, ieeeMargins);
      for (let column = 0; column < 2; column++) {
        const rect = rects[column];
        label(exporter, rect.x + rect.width / 2, rect.y + 140, ["A", "B", "C", "D"][page * 2 + column]);
      }
      exporter.endNodeClip();
    }
    const extension = index ? "typ" : "tex";
    const output = index
      ? exporter.toTypst(null, true, 2, ieeeMargins, true, "flow", "AfterMarker", flow, "BeforeMarker")
      : exporter.toLaTeX(null, true, 2, ieeeMargins, true, "flow", "AfterMarker", flow, "BeforeMarker");
    const pdf = compile("ieee-" + extension, extension, output);
    const content = text(pdf);
    const pages = content.split("\f").filter((page) => page.trim());
    const firstDiagram = pages.findIndex((page) => page.replaceAll("BeforeMarker", "").includes("A"));
    const lastDiagram = pages.findIndex((page) => page.replaceAll("AfterMarker", "").includes("C"));
    assert.ok(firstDiagram >= 0 && lastDiagram > firstDiagram, `${extension} IEEE page order: ${content}`);
    assert.ok(pages[firstDiagram].replaceAll("BeforeMarker", "").includes("B"), `${extension} IEEE missing B`);
    assert.ok(pages[lastDiagram].replaceAll("AfterMarker", "").includes("D"), `${extension} IEEE missing D`);
    assert.ok(pages.findIndex((page) => page.includes("BeforeMarker")) <= firstDiagram);
    assert.ok(pages.findIndex((page) => page.includes("AfterMarker")) >= lastDiagram);
    for (const page of [firstDiagram + 1, lastDiagram + 1]) {
      const ink = diagramColumnsHaveInk(pdf, page);
      assert.ok(ink.every((count) => count > 100), `${extension} page ${page} missing column ink: ${ink}`);
    }
    console.log(`${extension} IEEE flow: ${pages.length} pages, both diagram columns visible on pages ${firstDiagram + 1} and ${lastDiagram + 1}`);
  }
} finally {
  for (const name of readdirSync(directory)) unlinkSync(path.join(directory, name));
  rmdirSync(directory);
}
