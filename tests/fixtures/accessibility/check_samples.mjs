import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
for (const arg of args) assert.ok(["--slides", "--keep"].includes(arg), `Unknown option: ${arg}`);
const fixtureDir = path.dirname(fileURLToPath(import.meta.url));
const outputDir = mkdtempSync(path.join(tmpdir(), "fsm-accessibility-samples-"));
const samples = [
  {
    name: "browser-even",
    title: "Even number of ones",
    alts: ["A two-state DFA over 0 and 1 accepts exactly the strings with an even number of ones. State q0 is initial and accepting; q1 is not accepting. A 0 loops on each state, and a 1 moves to the other state."],
  },
  {
    name: "snippet-host",
    title: "Snippet prototype",
    alts: ["State q0 connects to accepting state q1 on a."],
  },
];
if (args.includes("--slides")) samples.push({
  name: "slides-host",
  title: "Slide prototype",
  alts: ["Slide one: state q0 connects to q1 on a.", "Slide two: state q1 loops on b."],
});

function run(command, commandArgs) {
  return execFileSync(command, commandArgs, { cwd: fixtureDir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function figureAlt(line) {
  const hex = /\/Alt<([0-9A-Fa-f]+)>/.exec(line)?.[1];
  assert.ok(hex, "Figure lacks alternative text");
  const bytes = Buffer.from(hex, "hex");
  assert.deepEqual([...bytes.subarray(0, 2)], [0xfe, 0xff], "Expected UTF-16BE alternative text");
  return bytes.subarray(2).swap16().toString("utf16le");
}

try {
  for (const sample of samples) {
    const source = path.join(fixtureDir, sample.name + ".tex");
    const pdf = path.join(outputDir, sample.name + ".pdf");
    for (let pass = 0; pass < 2; pass++) {
      run("lualatex", ["-no-shell-escape", "-interaction=nonstopmode", "-halt-on-error", "-output-directory", outputDir, source]);
    }
    const info = run("pdfinfo", [pdf]);
    assert.match(info, /^Tagged:\s+yes$/m);
    assert.equal(/^Title:\s*(.*)$/m.exec(info)?.[1], sample.title);
    assert.equal(Number(/^Pages:\s*(\d+)$/m.exec(info)?.[1]), sample.alts.length);

    const pages = [...run("mutool", ["show", pdf, "pages"]).matchAll(/page \d+ = (\d+) 0 R/g)].map((match) => match[1]);
    const objects = run("mutool", ["show", "-g", pdf, "grep"]);
    const figures = objects.split("\n").filter((line) => /\/S\/Figure\b/.test(line));
    assert.equal(figures.length, sample.alts.length);
    for (const [index, alt] of sample.alts.entries()) {
      const figure = figures.find((line) => figureAlt(line) === alt);
      assert.ok(figure, `Missing figure description: ${alt}`);
      assert.match(figure, new RegExp(`/Pg ${pages[index]} 0 R\\b`), "Figure must belong to its expected page");
    }

    if (sample.name === "snippet-host") {
      const text = run("pdftotext", ["-layout", pdf, "-"]);
      assert.ok(text.indexOf("Text before the diagram.") >= 0);
      assert.ok(text.indexOf("Text after the diagram.") > text.indexOf("Text before the diagram."));
    }
    if (sample.name === "slides-host") {
      const bbox = run("pdftotext", ["-f", "2", "-l", "2", "-bbox", pdf, "-"]).normalize("NFKC");
      const label = /<word xMin="([^"]+)" yMin="([^"]+)" xMax="([^"]+)" yMax="([^"]+)">b<\/word>/.exec(bbox);
      assert.ok(label, "Slide 2 loop label is missing");
      const page = /<page width="([^"]+)" height="([^"]+)">/.exec(bbox);
      assert.ok(page);
      assert.ok(Number(label[1]) > 0 && Number(label[2]) > 0 &&
        Number(label[3]) < Number(page[1]) && Number(label[4]) < Number(page[2]),
      "Slide 2 loop label must fit within the page");
    }

    const validation = run("pdfa11y", ["--strict", "--spec=pdfua2", pdf]);
    assert.match(validation, /Verdict:\s+PASS/);
    console.log(`${sample.name}: tagged PDF, expected descriptions and pages, pdfa11y PASS`);
  }
} catch (error) {
  if (error.stdout) process.stderr.write(error.stdout);
  if (error.stderr) process.stderr.write(error.stderr);
  throw error;
} finally {
  if (args.includes("--keep")) {
    console.log(`Sample PDFs and compiler files: ${outputDir}`);
  } else {
    for (const name of readdirSync(outputDir)) unlinkSync(path.join(outputDir, name));
    rmdirSync(outputDir);
  }
}
