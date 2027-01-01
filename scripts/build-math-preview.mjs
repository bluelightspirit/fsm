import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const source = "node_modules/katex/dist";
const output = "www/vendor/katex";
mkdirSync(output, { recursive: true });
copyFileSync(join(source, "katex.min.js"), join(output, "katex.min.js"));
copyFileSync("node_modules/katex/LICENSE", join(output, "LICENSE"));
copyFileSync("node_modules/html2canvas/dist/html2canvas.min.js", join(output, "html2canvas.min.js"));
copyFileSync("node_modules/html2canvas/LICENSE", join(output, "html2canvas-LICENSE"));
let css = readFileSync(join(source, "katex.min.css"), "utf8");
css = css.replace(/url\(fonts\/([^)]*\.woff2)\) format\("woff2"\),url\(fonts\/[^)]*\.woff\) format\("woff"\),url\(fonts\/[^)]*\.ttf\) format\("truetype"\)/g,
  (_, name) => {
    const data = readFileSync(join(source, "fonts", name));
    return `url(data:font/woff2;base64,${data.toString("base64")}) format("woff2")`;
  });
writeFileSync(join(output, "katex-embedded.css"), css);
