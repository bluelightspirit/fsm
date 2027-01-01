// Tylax is built to WebAssembly as part of the GitHub Pages workflow.
// Load it only when a LaTeX export contains at least one Typst-mode label.
var TylaxConverter = (function () {
  var wasmModule = null;
  var loadPromise = null;

  function load() {
    if (wasmModule) return Promise.resolve(wasmModule);
    if (loadPromise) return loadPromise;

    var jsUrl = new URL("vendor/tylax/tylax.js", document.baseURI);
    var wasmUrl = new URL("vendor/tylax/tylax_bg.wasm", document.baseURI);
    loadPromise = import(jsUrl.href)
      .then(function (module) {
        return Promise.resolve(module.default({ module_or_path: wasmUrl.href })).then(function () {
          if (typeof module.typstToLatex !== "function") {
            throw new Error("The Tylax WebAssembly module does not expose typstToLatex.");
          }
          wasmModule = module;
          return module;
        });
      })
      .catch(function (error) {
        loadPromise = null;
        throw error;
      });
    return loadPromise;
  }

  return {
    load: load,
    typstToLatex: function (math) {
      if (!wasmModule) throw new Error("Tylax has not finished loading.");
      return typstMathToLatex(math, wasmModule.typstToLatex);
    },
  };
})();

function typstMathToLatex(text, convert) {
  var source = String(text == null ? "" : text).trim();
  var wrapped = /^\$([\s\S]*)\$$/.exec(source);
  if (wrapped) source = wrapped[1].trim();
  source = typstRewriteVectors(source);
  // "without" is the editor's readable spelling for Typst set difference.
  source = source.replace(/"(?:\\.|[^"\\])*"|\bwithout\b/g, function (match) {
    return match === "without" ? "∖" : match;
  });
  // Tylax preserves this Unicode operator; use the portable LaTeX command.
  return String(convert(source)).replace(/∖/g, "\\setminus ");
}

function typstRewriteVectors(source) {
  function rewrite(start, end) {
    var out = "", i = start;
    while (i < end) {
      var c = source.charAt(i);
      if (c === '"') {
        var quote = i++;
        while (i < end && source.charAt(i) !== '"') {
          if (source.charAt(i) === "\\") i++;
          i++;
        }
        if (i < end) i++;
        out += source.slice(quote, i);
        continue;
      }
      if (c === "`") {
        var rawStart = i;
        while (i < end && source.charAt(i) === "`") i++;
        var delimiter = source.slice(rawStart, i);
        var rawEnd = source.indexOf(delimiter, i);
        if (rawEnd < 0 || rawEnd + delimiter.length > end) throw new Error("Unbalanced Typst raw text.");
        i = rawEnd + delimiter.length;
        out += source.slice(rawStart, i);
        continue;
      }
      if (c === "\\" && i + 1 < end) {
        out += source.slice(i, i + 2);
        i += 2;
        continue;
      }
      if (source.slice(i, i + 2) === "//") {
        var lineEnd = source.indexOf("\n", i + 2);
        if (lineEnd < 0 || lineEnd > end) lineEnd = end;
        out += source.slice(i, lineEnd);
        i = lineEnd;
        continue;
      }
      if (source.slice(i, i + 2) === "/*") {
        var commentStart = i, depth = 1;
        i += 2;
        while (i < end && depth) {
          if (source.slice(i, i + 2) === "/*") { depth++; i += 2; }
          else if (source.slice(i, i + 2) === "*/") { depth--; i += 2; }
          else i++;
        }
        if (depth) throw new Error("Unbalanced Typst comment.");
        out += source.slice(commentStart, i);
        continue;
      }
      var match = /^vec\(/.exec(source.slice(i, end));
      if (!match || /[\p{L}\p{N}_.#]$/u.test(source.slice(start, i))) {
        out += c;
        i++;
        continue;
      }
      var open = i + match[0].length - 1, parts = [], stack = [")"], begin = open + 1;
      var quoted = false, escaped = false, hasOption = false, j;
      for (j = begin; j < end && stack.length; j++) {
        var ch = source.charAt(j);
        if (escaped) { escaped = false; continue; }
        if (ch === "\\") { escaped = true; continue; }
        if (ch === '"') { quoted = !quoted; continue; }
        if (quoted) continue;
        if (ch === "`") throw new Error("Raw text inside Typst vectors cannot be converted to LaTeX.");
        if (source.slice(j, j + 2) === "//" || source.slice(j, j + 2) === "/*") {
          throw new Error("Comments inside Typst vectors cannot be converted to LaTeX.");
        }
        if (ch === "(" || ch === "[" || ch === "{") stack.push(ch === "(" ? ")" : ch === "[" ? "]" : "}");
        else if (ch === ")" || ch === "]" || ch === "}") {
          if (stack.pop() !== ch) throw new Error("Unbalanced Typst vector expression.");
          if (!stack.length) parts.push(source.slice(begin, j));
        } else if (ch === "," && stack.length === 1) {
          parts.push(source.slice(begin, j));
          begin = j + 1;
        } else if (ch === ";" && stack.length === 1) {
          throw new Error("Typst vectors must use comma-separated entries.");
        } else if (ch === ":" && stack.length === 1) {
          hasOption = true;
        }
      }
      if (stack.length || quoted) throw new Error("Unbalanced Typst vector expression.");
      if (parts.length > 1 && !parts[parts.length - 1].trim()) parts.pop();
      if (hasOption || !parts.length || parts.some(function (part) { return !part.trim(); })) {
        throw new Error("Typst vector options or empty entries cannot be converted to LaTeX; use a plain positional vector.");
      }
      var entries = [], position = open + 1;
      parts.forEach(function (part) {
        entries.push(rewrite(position, position + part.length));
        position += part.length + 1;
      });
      out += "lr((mat(" + entries.join(";") + ")))";
      i = j;
    }
    return out;
  }
  return rewrite(0, source.length);
}

function hasTypstLabelsForLatexExport() {
  return nodes.concat(links).some(function (obj) {
    return obj.labelMode === "typst" && String(obj.text || "").trim().length > 0;
  });
}

function prepareTylaxForLatexExport() {
  return hasTypstLabelsForLatexExport() ? TylaxConverter.load() : Promise.resolve(null);
}
