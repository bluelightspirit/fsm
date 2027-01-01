"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");
const vm = require("node:vm");

const context = { console };
for (const file of ["../src/main/pandoc.js", "../src/main/import_ui.js"]) {
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, file), "utf8"), context, { filename: file });
}

const snapshot = JSON.stringify({
  nodes: [{ x: 1, y: 2, text: "q₀\\-->α", labelMode: "lean4" }],
  links: [], automataAlphabet: "a,b",
});
const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL6GQAAAABJRU5ErkJggg==";
const layout = { width: 8.5, height: 11, margins: { top: 0.75, bottom: 1, left: 0.625, right: 0.625 }, columns: 2, gap: 0.25, typstPaper: "us-letter" };

test("Pandoc Markdown preserves diagram data and plain surrounding text", () => {
  const markdown = context.pandocMarkdown(snapshot, "Before *literal*.\nSecond line.", `![FSM](${png})`, "After #1.", false);
  assert.deepEqual(JSON.parse(context.extractFsmData(markdown)), JSON.parse(snapshot));
  assert.match(markdown, /Before \\\*literal\\\*\\\. Second line\\\./);
  assert.match(markdown, /After \\#1\\\./);
  assert.equal(markdown.slice(markdown.indexOf("<!--") + 4, markdown.indexOf("-->")).includes("--"), false);
});

test("TikZ Markdown has a raw LaTeX block without surrounding document commands", () => {
  const raw = context.pandocRawLatex("\\pagecolor{white}\n\\begin{tikzpicture}\n\\draw (0,0) circle (1);\n\\end{tikzpicture}\n");
  const markdown = context.pandocMarkdown(snapshot, "", raw, "", true);
  assert.match(markdown, /```{=latex}\n\\begingroup/);
  assert.match(markdown, /\\begin{tikzpicture}/);
  assert.doesNotMatch(markdown, /\\pagecolor/);
  assert.deepEqual(JSON.parse(context.extractFsmData(markdown)), JSON.parse(snapshot));
  assert.throws(() => context.pandocRawLatex("not a picture"), /did not produce/);
  const dark = context.pandocRawLatex("\\begin{tikzpicture}\n\\clip (0,0) rectangle (2,2);\n\\end{tikzpicture}", "black");
  assert.match(dark, /\\fill\[black\] \(current bounding box.south west\)/);
});

test("Pandoc document metadata carries page geometry and columns for both writers", () => {
  const markdown = context.pandocMarkdown(snapshot, "", "diagram", "", false, layout);
  assert.match(markdown, /paperwidth=8\.5in/);
  assert.match(markdown, /classoption: \[twocolumn\]/);
  assert.match(markdown, /\\setlength\{\\columnsep\}\{0\.25in\}/);
  assert.match(markdown, /margin: \{top: 0\.75in, bottom: 1in, left: 0\.625in, right: 0\.625in\}/);
  assert.match(markdown, /papersize: us-letter/);
  assert.match(markdown, /columns: 2/);
  assert.match(markdown, /#set columns\(gutter: 0\.25in\)/);
  assert.deepEqual(JSON.parse(context.extractFsmData(markdown)), JSON.parse(snapshot));
  const single = context.pandocMarkdown(snapshot, "", "diagram", "", false, { ...layout, columns: 1 });
  assert.doesNotMatch(single, /twocolumn|columnsep/);
  const landscape = context.pandocMarkdown(snapshot, "", "diagram", "", false, { ...layout, typstPaper: null });
  assert.match(landscape, /#panic\("This Pandoc Typst document requires a Letter or A4 portrait page size/);
  assert.throws(() => context.pandocDocumentHeader(false, { ...layout, width: NaN }), /Invalid Pandoc page layout/);
});

test("image export includes each requested page and reports failures", async () => {
  const downloads = [], calls = [], messages = [];
  Object.assign(context, {
    exportCopyEnabled: () => false, exportDownloadEnabled: () => true,
    selectedExportPpi: () => 96, selectedImageExportMode: () => "pages", pageCount: 2,
    exportPaged: () => false,
    renderAdditionalRasterImage: (...args) => {
      calls.push(args);
      return { canvas: { width: 816, toDataURL: () => png } };
    },
    fillExportBackground: () => {},
    snapshotJSON: () => snapshot, exportBeforeText: () => "Before", exportFollowingText: () => "After",
    exportStandalone: () => true, PAGE_SIZES: { letter: { w: 8.5, h: 11 } }, pageSizeKey: "letter",
    pageMarginsForExport: () => ({ base: layout.margins, columns: layout.columns, columnGap: layout.gap }),
    activeFSMFileName: () => "example.md",
    downloadBlob: (name, body) => { downloads.push({ name, body }); return true; },
    showToast: (...args) => messages.push(args),
  });
  await context.saveAsPandocMarkdown("image");
  assert.equal(downloads[0].name, "example-image.md");
  assert.equal((downloads[0].body.match(/data:image\/png/g) || []).length, 2);
  assert.match(downloads[0].body, /width=100%/);
  assert.match(downloads[0].body, /paperwidth=8\.5in/);
  assert.deepEqual(JSON.parse(context.extractFsmData(downloads[0].body)), JSON.parse(snapshot));
  assert.equal(calls.length, 2);
  assert.equal(calls[0][4], true);
  assert.match(messages[0][0], /downloaded/);
  context.renderAdditionalRasterImage = () => ({ canvas: { width: 1, toDataURL: () => "data:," } });
  context.console = { error() {} };
  await context.saveAsPandocMarkdown("image");
  assert.equal(downloads.length, 1);
  assert.match(messages[1][0], /failed.*PNG/);
});

test("Pandoc snippets omit document layout", async () => {
  let downloaded;
  Object.assign(context, {
    exportStandalone: () => false,
    renderAdditionalRasterImage: () => ({ canvas: { toDataURL: () => png } }),
    downloadBlob: (_, body) => { downloaded = body; return true; },
  });
  await context.saveAsPandocMarkdown("image");
  assert.doesNotMatch(downloaded, /paperwidth=|#set page\(/);
  assert.deepEqual(JSON.parse(context.extractFsmData(downloaded)), JSON.parse(snapshot));
});

test("Pandoc image export warns when its page size is unsupported by Typst", async () => {
  let downloaded, message;
  Object.assign(context, {
    exportStandalone: () => true,
    pageSizeKey: "landscape", PAGE_SIZES: { landscape: { w: 11, h: 8.5 } },
    downloadBlob: (_, body) => { downloaded = body; return true; },
    showToast: text => { message = text; },
  });
  await context.saveAsPandocMarkdown("image");
  assert.match(downloaded, /paperwidth=11in/);
  assert.match(downloaded, /#panic\("This Pandoc Typst document requires/);
  assert.match(message, /Typst conversion requires Letter or A4 portrait/);
});

test("paged Pandoc exports clip every page and column and expand margins when needed", async () => {
  const downloads = [], calls = [], notices = [];
  const originalSelection = {};
  const margins = { base: { top: 1, bottom: 1, left: 1, right: 1 }, columns: 2, columnGap: 0.25 };
  Object.assign(context, {
    exportPaged: () => true, constrainToMargins: true, selectedObject: originalSelection,
    exportStandalone: () => true, pageCount: 2, pageColumnCount: () => 2,
    PX_PER_INCH: 96, pageWidthPx: () => 816, pageHeightPx: () => 1056,
    pageOrigin: page => ({ x: 0, y: page * 1056 }),
    pageColumnRectsForExport: (page) => page === 0
      ? [{ x: 48, y: 48, width: 348, height: 912 }, { x: 420, y: 96, width: 300, height: 864 }]
      : [{ x: 96, y: 1152, width: 300, height: 864 }, { x: 420, y: 1152, width: 300, height: 864 }],
    pageMarginsForExport: () => margins, selectedImageExportMode: () => "pages",
    PAGE_SIZES: { letter: { w: 8.5, h: 11 } }, pageSizeKey: "letter",
    renderImageRegion: (scale, page, column) => {
      assert.equal(context.selectedObject, null);
      calls.push([scale, page, column]);
      return { canvas: { toDataURL: () => png } };
    },
    downloadBlob: (name, body) => { downloads.push({ name, body }); return true; },
    showToast: message => notices.push(message),
  });
  await context.saveAsPandocMarkdown("image");
  assert.deepEqual(calls, [[1, 0, 0], [1, 0, 1], [1, 1, 0], [1, 1, 1]]);
  assert.equal(context.selectedObject, originalSelection);
  assert.equal((downloads[0].body.match(/data:image\/png/g) || []).length, 4);
  assert.equal((downloads[0].body.match(/#colbreak\(\)/g) || []).length, 3);
  assert.match(downloads[0].body, /top=0\.5in/);
  assert.match(downloads[0].body, /left=0\.5in/);
  assert.match(notices[0], /margins were expanded/);
  assert.deepEqual(JSON.parse(context.extractFsmData(downloads[0].body)), JSON.parse(snapshot));

  context.hasTypstLabelsForLatexExport = () => false;
  context.exportColorTheme = () => "light";
  context.exportBackgroundColor = () => "white";
  context.getExportColors = () => ({});
  context.drawUsing = () => assert.equal(context.constrainToMargins, true);
  context.ExportAsLaTeX = function () {
    this.toLaTeX = (...args) => {
      assert.equal(args[5], "flow");
      return Array.from({ length: 4 }, () =>
        "\\begin{tikzpicture}\n\\path[use as bounding box] (0,0) rectangle (2,2);\n\\clip (0,0) rectangle (2,2);\n\\end{tikzpicture}").join("\n");
    };
  };
  await context.saveAsPandocMarkdown("tikz");
  assert.equal((downloads[1].body.match(/\\begin\{tikzpicture\}/g) || []).length, 4);
  assert.equal((downloads[1].body.match(/\\sbox0\{%/g) || []).length, 4);
  assert.equal((downloads[1].body.match(/\\newpage/g) || []).length, 3);
  assert.equal(context.constrainToMargins, true);
  assert.equal(context.selectedObject, originalSelection);

  context.exportStandalone = () => false;
  await context.saveAsPandocMarkdown("image");
  assert.equal(downloads.length, 2);
  assert.match(notices[2], /Enable Full document/);
});

test("paged Pandoc rejects overlapping column regions", () => {
  const previous = context.pageColumnRectsForExport;
  context.pageColumnRectsForExport = page => [
    { x: 96, y: page * 1056 + 96, width: 350, height: 864 },
    { x: 420, y: page * 1056 + 96, width: 300, height: 864 },
  ];
  try {
    assert.throws(() => context.pandocPagedMargins({
      base: { top: 1, bottom: 1, left: 1, right: 1 }, columns: 2, columnGap: 0.25,
    }), /overlap/);
  } finally { context.pageColumnRectsForExport = previous; }
});

const pandoc = process.env.PANDOC || "pandoc";
const pandocAvailable = spawnSync(pandoc, ["--version"]).status === 0;
test("Pandoc converts the image and TikZ Markdown forms", { skip: !pandocAvailable && "Pandoc is not installed" }, () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "fsm-pandoc-test-"));
  try {
    function convert(markdown, format, extra = []) {
      const result = spawnSync(pandoc, ["-f", "markdown", "-t", format, ...extra], { input: markdown, encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
      return result.stdout;
    }
    const imageMarkdown = context.pandocMarkdown(snapshot, "", `[![FSM](${png}){width=100%}]{.fsm-diagram}`, "", false);
    assert.match(convert(imageMarkdown, "html"), /<img[^>]+data:image\/png/s);
    assert.match(convert(imageMarkdown, "latex", ["--extract-media=" + directory]), /\\includegraphics/);
    assert.match(convert(imageMarkdown, "typst", ["--extract-media=" + directory]), /image\(/);
    const raw = context.pandocRawLatex("\\begin{tikzpicture}\n\\draw (0,0) circle (1);\n\\end{tikzpicture}");
    const latex = convert(context.pandocMarkdown(snapshot, "", raw, "", true), "latex", ["--standalone"]);
    assert.match(latex, /\\usepackage{tikz,graphicx}/);
    assert.match(latex, /\\begin{tikzpicture}/);
    const withLayout = context.pandocMarkdown(snapshot, "", `[![FSM](${png}){width=100%}]{.fsm-diagram}`, "", false, layout);
    const latexLayout = convert(withLayout, "latex", ["--standalone", "--extract-media=" + directory]);
    assert.match(latexLayout, /\\documentclass\[[^\]]*twocolumn/s);
    assert.match(latexLayout, /\\usepackage\[[^\]]*paperwidth=8\.5in[^\]]*left=0\.625in[^\]]*\]\{geometry\}/);
    assert.match(latexLayout, /\\setlength\{\\columnsep\}\{0\.25in\}/);
    const typstLayout = convert(withLayout, "typst", ["--standalone", "--extract-media=" + directory]);
    assert.match(typstLayout, /margin: \(bottom: 1in,left: 0\.625in,right: 0\.625in,top: 0\.75in,/);
    assert.match(typstLayout, /paper: "us-letter"/);
    assert.match(typstLayout, /cols: 2/);
    assert.match(typstLayout, /#set columns\(gutter: 0\.25in\)/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("paged TikZ retains physical column positions in a PDF", {
  skip: process.env.FSM_PANDOC_PDF_TEST !== "1" && "Set FSM_PANDOC_PDF_TEST=1 with Pandoc, XeLaTeX, and pdftotext installed",
}, () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "fsm-pandoc-pdf-"));
  try {
    const margins = { top: 1, bottom: 1, left: 1, right: 1 };
    const pdfLayout = { width: 8.5, height: 11, margins, columns: 2, gap: 0.25, typstPaper: "us-letter" };
    const pictures = ["P1L", "P1R", "P2L", "P2R"].map(label => {
      const picture = "\\begin{tikzpicture}[x=0.264583cm,y=0.264583cm]\n" +
        "\\path[use as bounding box] (0,0) rectangle (29.98,-86.38);\n" +
        "\\clip (0,-86.38) rectangle (29.98,0);\n" +
        "\\draw (10.4,-20.4) node {" + label + "};\n\\end{tikzpicture}";
      return "```{=latex}\n\\enlargethispage{1pt}\n```\n\n" + context.pandocRawLatex(picture, null, true);
    });
    const markdown = context.pandocMarkdown(snapshot, "", pictures.join("\n\n" + context.pandocColumnBreak() + "\n\n"), "", true, pdfLayout);
    const output = path.join(directory, "pages.pdf");
    const result = spawnSync(pandoc, ["-f", "markdown", "--pdf-engine=xelatex", "-o", output], { input: markdown, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const extracted = spawnSync("pdftotext", ["-bbox", output, "-"], { encoding: "utf8" });
    assert.equal(extracted.status, 0, extracted.stderr);
    const pages = [...extracted.stdout.matchAll(/<page\b[\s\S]*?<\/page>/g)];
    assert.equal(pages.length, 2);
    for (const [page, label, expectedX] of [[0, "P1L", 150], [0, "P1R", 393], [1, "P2L", 150], [1, "P2R", 393]]) {
      const match = new RegExp(`<word xMin="([\\d.]+)" yMin="([\\d.]+)" xMax="([\\d.]+)" yMax="([\\d.]+)">${label}</word>`).exec(pages[page][0]);
      assert.ok(match, `${label} missing on page ${page + 1}`);
      assert.ok(Math.abs((Number(match[1]) + Number(match[3])) / 2 - expectedX) < 1, label + " horizontal position");
      assert.ok(Math.abs((Number(match[2]) + Number(match[4])) / 2 - 225) < 2, label + " vertical position");
    }
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});
