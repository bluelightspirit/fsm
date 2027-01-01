import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import init, { typstToLatex } from "../../www/vendor/tylax/tylax.js";

const wasm = await readFile(new URL("../../www/vendor/tylax/tylax_bg.wasm", import.meta.url));
await init({ module_or_path: wasm });

vm.runInThisContext(await readFile(new URL("../../src/main/tylax.js", import.meta.url), "utf8"));
globalThis.TylaxConverter = {
  typstToLatex: (text) => globalThis.typstMathToLatex(text, typstToLatex),
};
vm.runInThisContext(await readFile(new URL("../../src/main/label.js", import.meta.url), "utf8"));
vm.runInThisContext(await readFile(new URL("../../src/main/label_catalog.js", import.meta.url), "utf8"));

const cases = [
  ["epsilon", /\\(?:epsilon|varepsilon)/],
  ["Sigma without {3}", /\\Sigma.*\\setminus/],
  ["alpha_0^2", /\\alpha/],
  ["frac(a + b, c)", /\\frac/],
  ["sqrt(x)", /\\sqrt/],
  ["root(3, x)", /\\sqrt/],
  ["$vec(a,b)$", /\\begin\{matrix\}[\s\S]*a\s*\\\\[\s\S]*b[\s\S]*\\end\{matrix\}/],
];

for (const [input, expected] of cases) {
  const output = labelToLatexMath(input, "typst");
  assert.match(output, expected, `Tylax did not convert ${input}: ${output}`);
  console.log(`${input} => ${output}`);
}
