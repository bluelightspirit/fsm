import { build } from "esbuild";
import { copyFile, mkdir, readdir, writeFile } from "node:fs/promises";

const output = "www/vendor/image-codecs";
await mkdir(output + "/licenses", { recursive: true });
await build({
  entryPoints: ["scripts/image-encoder-worker.mjs"],
  outfile: output + "/worker.mjs",
  bundle: true,
  format: "esm",
  platform: "browser",
  minify: true,
  legalComments: "inline",
});
for (const [source, destination] of [
  ["node_modules/@jsquash/avif/codec/enc/avif_enc.wasm", "avif_enc.wasm"],
  ["node_modules/@jsquash/jxl/codec/enc/jxl_enc.wasm", "jxl_enc.wasm"],
  ["node_modules/@jsquash/avif/LICENSE", "licenses/jsquash-apache.txt"],
  ["node_modules/gifenc/LICENSE.md", "licenses/gifenc.txt"],
  ["node_modules/upng-js/LICENSE", "licenses/upng-js.txt"],
  ["node_modules/utif/LICENSE", "licenses/utif.txt"],
  ["node_modules/pako/LICENSE", "licenses/pako.txt"],
]) {
  await copyFile(source, output + "/" + destination);
}
for (const name of await readdir("licenses/image-codecs")) {
  await copyFile("licenses/image-codecs/" + name, output + "/licenses/" + name);
}
await copyFile("NOTICE.md", output + "/licenses/NOTICE.md");
const notices = (await readdir(output + "/licenses")).filter((name) => name.endsWith(".txt") || name === "NOTICE.md").sort();
await writeFile(output + "/licenses/index.html", `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Image codec licenses</title></head>
<body><h1>Image codec licenses and notices</h1><ul>
${notices.map((name) => `<li><a href="${name}">${name}</a></li>`).join("\n")}
</ul></body></html>\n`);
console.log("Built browser image codecs in " + output);
