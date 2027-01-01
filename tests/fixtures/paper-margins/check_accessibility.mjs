import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import vm from "node:vm";

const root = new URL("../../../", import.meta.url);
const directory = mkdtempSync(path.join(homedir(), "fsm-accessibility-"));
const context = {
  document: { getElementById: () => null },
  canvas: { getContext: () => ({ measureText: (text) => ({ width: text.length * 10 }) }) },
  nodes: [], links: [], styleStateColor: "", styleArrowColor: "",
  styleFontName: "Latin Modern Roman", styleStateFontSize: 20, styleLinkFontSize: 18,
  styleFontCSS: () => "18px serif", nodeRadius: 30,
  fixed: (number, digits) => Number(number).toFixed(digits),
};
context.window = context;
for (const file of ["main/pages.js", "main/label.js", "export_as/latex.js"]) {
  vm.runInNewContext(readFileSync(new URL("src/" + file, root), "utf8"), context, { filename: file });
}
const paperArg = process.argv.slice(2).find((arg) => arg.startsWith("--paper="));
context.pageSizeKey = paperArg ? paperArg.slice("--paper=".length) : "letter";
assert.ok(["letter", "a4"].includes(context.pageSizeKey), "paper must be letter or a4");
const pageArg = process.argv.slice(2).find((arg) => arg.startsWith("--pages="));
const pages = pageArg ? Number(pageArg.slice("--pages=".length)) : 1;
assert.ok(Number.isInteger(pages) && pages >= 1 && pages <= 20, "pages must be between 1 and 20");
context.pageCount = pages;
const columnArg = process.argv.slice(2).find((arg) => arg.startsWith("--columns="));
const columnProfile = columnArg ? columnArg.slice("--columns=".length) : "";
assert.ok(["", "custom", "ieee"].includes(columnProfile), "columns must be custom or ieee");
const columns = columnProfile ? 2 : 1;
if (columnProfile) {
  const preset = columnProfile === "ieee" ? "ieee2" : "custom2";
  const base = context.marginPresetValues(preset);
  context.setPageMargins({ preset, ...base }, false);
  if (process.argv.slice(2).includes("--offset-margins")) {
    context.setPageMarginMode("perPage", false);
    for (let page = 0; page < pages; page++) {
      context.setPageMarginPage(page * 2, { ...base, top: base.top + 0.5, left: base.left + 0.2, right: base.right + 0.1 }, false);
      context.setPageMarginPage(page * 2 + 1, { ...base, top: base.top + 0.25, left: base.left - 0.1, right: base.right + 0.2 }, false);
    }
  }
}
const exporter = new context.ExportAsLaTeX();
const clip = process.argv.slice(2).includes("--clip");
for (let page = 0; page < pages; page++) {
  const y = context.pageOrigin(page).y;
  if (clip) exporter.beginNodeClip(page, context.pageMarginsForExport(), 96, context.pageWidthPx(), context.pageHeightPx());
  if (columns === 2) {
    const rects = context.pageColumnRectsForExport(page, context.pageMarginsForExport());
    for (let column = 0; column < columns; column++) {
      exporter.strokeStyle = column ? "blue" : "red";
      exporter.fillStyle = exporter.strokeStyle;
      const x = rects[column].x + rects[column].width / 2;
      const label = `q_{${page * columns + column}}`;
      exporter.arc(x, y + 220, 30, 0, Math.PI * 2, false);
      exporter.advancedFillText(label, label, x, y + 220, null, "latex");
    }
    exporter.strokeStyle = exporter.fillStyle = "black";
  } else {
    for (const [x, label] of [[200, `q_{${page * 2}}`], [360, `q_{${page * 2 + 1}}`]]) {
      exporter.arc(x, y + 220, 30, 0, Math.PI * 2, false);
      exporter.advancedFillText(label, label, x, y + 220, null, "latex");
    }
    exporter.beginPath();
    exporter.moveTo(230, y + 220);
    exporter.lineTo(330, y + 220);
    exporter.stroke();
    exporter.advancedFillText("a", "a", 280, y + 200, null, "latex");
  }
  if (clip) exporter.endNodeClip();
}

const flow = {
  width: 496, contentWidth: 304, left: 96, right: 96, top: 96, bottom: 96, gap: 24,
  bounds: { x: 170, y: 180, width: 220, height: 80 },
  pageBounds: Array.from({ length: pages }, () => ({ x: 170, y: 180, width: 220, height: 80, empty: false })),
};
const descriptions = Array.from({ length: pages }, (_, page) =>
  Array.from({ length: columns }, (_, column) => columns === 2
    ? `Page ${page + 1}, ${column ? "right" : "left"} column: state q${page * columns + column}; {x}, 50% & #1, slash \\, ^ and ~.`
    : `Page ${page + 1}: state q${page * 2} connects to q${page * 2 + 1} on a; {x}, 50% & #1, underscore _, slash \\, ^ and ~.`));
const accessibility = process.argv.slice(2).includes("--untagged") ? null : {
  title: "Automaton {q₀} & 50% #1 \\ ^ ~",
  language: "en-US",
  description: descriptions[0][0],
  pageDescriptions: descriptions.map((row) => row[0]),
  columnDescriptions: descriptions,
};
const noProse = process.argv.slice(2).includes("--no-prose");
const document = exporter.toLaTeX(null, true, pages, context.pageMarginsForExport(), clip,
  "flow", noProse ? "" : "Text after the automaton.", flow,
  noProse ? "" : "Text before the automaton.", false, accessibility);
try {
  const source = path.join(directory, "export.tex");
  const pdf = path.join(directory, "export.pdf");
  writeFileSync(source, document);
  execFileSync("lualatex", ["-no-shell-escape", "-interaction=nonstopmode", "-halt-on-error",
    "-output-directory", directory, source], { cwd: directory, stdio: "pipe", encoding: "utf8" });
  if (columns === 2) {
    execFileSync("lualatex", ["-no-shell-escape", "-interaction=nonstopmode", "-halt-on-error",
      "-output-directory", directory, source], { cwd: directory, stdio: "pipe", encoding: "utf8" });
  }
  const text = execFileSync("pdftotext", ["-layout", pdf, "-"], { encoding: "utf8" }).normalize("NFKC");
  if (!noProse) {
    assert.match(text, /Text before the automaton/);
    assert.match(text, /Text after the automaton/);
  }
  assert.match(text, /q/);
  const info = execFileSync("pdfinfo", [pdf], { encoding: "utf8" });
  console.log(info.split("\n").filter((line) => /^(Tagged|Pages|Page size|PDF version):/.test(line)).join("\n"));
  const physicalPages = Number(/^Pages:\s+(\d+)$/m.exec(info)?.[1]);
  assert.ok(physicalPages >= pages, "PDF must contain every editor page");
  if (noProse) assert.equal(physicalPages, pages, "diagrams without prose should not add physical pages");
  if (accessibility) {
    const objects = execFileSync("mutool", ["show", "-g", pdf, "grep"], { encoding: "utf8" });
    const objectLines = new Map(objects.split("\n").map((line) => {
      const object = /^(\d+) 0 obj (.*)$/.exec(line);
      return object ? [object[1], object[2]] : null;
    }).filter(Boolean));
    const documentObject = [...objectLines.values()].find((line) => /\/S\/Document\b/.test(line));
    assert.ok(documentObject, "tagged document structure is missing");
    const figures = [], readingOrder = [];
    function collectFigures(line) {
      if (/\/S\/Figure\b/.test(line)) { figures.push(line); readingOrder.push({ type: "figure", line }); return; }
      if (/\/S\/text-block\b/.test(line) && /\/Pg \d+ 0 R/.test(line)) readingOrder.push({ type: "text", line });
      const children = /\/K\[([^\]]*)\]/.exec(line);
      const single = /\/K (\d+) 0 R/.exec(line);
      const ids = children ? [...children[1].matchAll(/(\d+) 0 R/g)].map((m) => m[1]) : single ? [single[1]] : [];
      for (const id of ids) {
        const child = objectLines.get(id);
        assert.ok(child, `missing structure object ${id}`);
        collectFigures(child);
      }
    }
    collectFigures(documentObject);
    const alts = figures.map((figure) => {
      const alt = /\/Alt<([0-9A-Fa-f]+)>/.exec(figure);
      assert.ok(alt, "tagged figure should have alternative text");
      const bytes = Buffer.from(alt[1], "hex");
      assert.deepEqual(Array.from(bytes.subarray(0, 2)), [0xfe, 0xff]);
      return bytes.subarray(2).swap16().toString("utf16le");
    });
    assert.deepEqual(alts, descriptions.flat(), "figure descriptions must appear in page and column reading order");
    const pageObjects = [...execFileSync("mutool", ["show", pdf, "pages"], { encoding: "utf8" })
      .matchAll(/page \d+ = (\d+) 0 R/g)].map((match) => match[1]);
    assert.equal(pageObjects.length, physicalPages);
    let previousPage = -1;
    for (let page = 0; page < pages; page++) {
      const physicalPage = pageObjects.findIndex((id) => new RegExp(`/Pg ${id} 0 R\\b`).test(figures[page * columns]));
      assert.ok(physicalPage > previousPage, `editor page ${page + 1} must be on a later physical page`);
      for (let column = 1; column < columns; column++) {
        assert.match(figures[page * columns + column], new RegExp(`/Pg ${pageObjects[physicalPage]} 0 R\\b`), "both columns must share a physical page");
      }
      if (columns === 2) {
        const image = path.join(directory, `page-${page}`);
        execFileSync("pdftoppm", ["-f", String(physicalPage + 1), "-l", String(physicalPage + 1),
          "-r", "72", "-singlefile", pdf, image], { stdio: "pipe" });
        const pixels = readFileSync(image + ".ppm");
        const header = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(pixels.toString("latin1", 0, 100));
        assert.ok(header, "expected a color PPM image");
        const width = Number(header[1]), height = Number(header[2]), offset = header[0].length;
        const counts = [[0, 0], [0, 0]], vertical = [{ min: height, max: 0 }, { min: height, max: 0 }];
        const horizontal = [{ min: width, max: 0 }, { min: width, max: 0 }];
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
          const pos = offset + 3 * (y * width + x);
          const [red, green, blue] = pixels.subarray(pos, pos + 3);
          const side = x < width / 2 ? 0 : 1;
          if (red > 150 && green < 100 && blue < 100) {
            counts[side][0]++;
            vertical[side].min = Math.min(vertical[side].min, y);
            vertical[side].max = Math.max(vertical[side].max, y);
            horizontal[side].min = Math.min(horizontal[side].min, x);
            horizontal[side].max = Math.max(horizontal[side].max, x);
          }
          if (blue > 150 && green < 100 && red < 100) {
            counts[side][1]++;
            vertical[side].min = Math.min(vertical[side].min, y);
            vertical[side].max = Math.max(vertical[side].max, y);
            horizontal[side].min = Math.min(horizontal[side].min, x);
            horizontal[side].max = Math.max(horizontal[side].max, x);
          }
        }
        assert.ok(counts[0][0] > 30 && counts[1][1] > 30, `both columns should be visible: ${JSON.stringify(counts)}`);
        assert.deepEqual([counts[0][1], counts[1][0]], [0, 0], "column content must not bleed into the other column");
        for (const [column, bounds] of vertical.entries()) {
          assert.ok(Math.abs((bounds.min + bounds.max) / 2 - 220 * 72 / 96) < 4,
            `column ${column + 1} must retain its editor vertical position: ${JSON.stringify(bounds)}`);
          const rect = context.pageColumnRectsForExport(page, context.pageMarginsForExport())[column];
          const expectedX = (rect.x - context.pageOrigin(page).x + rect.width / 2) * 72 / 96;
          assert.ok(Math.abs((horizontal[column].min + horizontal[column].max) / 2 - expectedX) < 1.5,
            `column ${column + 1} must retain its editor horizontal position: ${JSON.stringify(horizontal[column])}`);
        }
      }
      previousPage = physicalPage;
    }
    if (columns === 2 && !noProse) {
      const firstFigure = readingOrder.findIndex((entry) => entry.type === "figure");
      const lastFigure = readingOrder.findLastIndex((entry) => entry.type === "figure");
      assert.ok(readingOrder.slice(0, firstFigure).some((entry) => entry.type === "text" && entry.line.includes(`/Pg ${pageObjects[0]} 0 R`)), "preceding prose must be read before the figures");
      assert.ok(readingOrder.slice(lastFigure + 1).some((entry) => entry.type === "text" && entry.line.includes(`/Pg ${pageObjects[physicalPages - 1]} 0 R`)), "following prose must be read after the figures");
    }
    assert.equal(/^Title:\s*(.*)$/m.exec(info)?.[1], accessibility.title);
  }
  const check = spawnSync("pdfa11y", ["--strict", "--spec=pdfua2", pdf], { encoding: "utf8" });
  if (check.error) throw check.error;
  process.stdout.write(check.stdout);
  process.stderr.write(check.stderr);
  if (check.status === null) throw new Error(`pdfa11y terminated by ${check.signal}`);
  process.exitCode = check.status;
  if (process.argv.slice(2).includes("--verapdf")) {
    const vera = spawnSync("verapdf", ["--format", "json", "--flavour", "ua2", pdf], { encoding: "utf8" });
    if (vera.error) throw vera.error;
    if (vera.status !== 0 && vera.status !== 1) {
      throw new Error(`veraPDF failed (status ${vera.status}, signal ${vera.signal}): ${vera.stderr}`);
    }
    const jobs = JSON.parse(vera.stdout).report.jobs;
    assert.equal(jobs.length, 1, "veraPDF should report exactly one job");
    const result = jobs[0].validationResult;
    assert.equal(result.length, 1, "veraPDF should report one validation result");
    assert.equal(vera.status, result[0].compliant ? 0 : 1, "veraPDF status should match its report");
    console.log(`veraPDF ${result[0].profileName}: ${result[0].statement}`);
    if (!result[0].compliant) {
      console.error(JSON.stringify(result[0].details, null, 2));
      process.exitCode = 1;
    }
  }
} finally {
  for (const name of readdirSync(directory)) unlinkSync(path.join(directory, name));
  rmdirSync(directory);
}
