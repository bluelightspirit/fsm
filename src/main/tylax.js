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
  // "without" is the editor's readable spelling for Typst set difference.
  source = source.replace(/\bwithout\b/g, "∖");
  // Tylax preserves this Unicode operator; use the portable LaTeX command.
  return String(convert(source)).replace(/∖/g, "\\setminus ");
}

function hasTypstLabelsForLatexExport() {
  return nodes.concat(links).some(function (obj) {
    return obj.labelMode === "typst" && String(obj.text || "").trim().length > 0;
  });
}

function prepareTylaxForLatexExport() {
  return hasTypstLabelsForLatexExport() ? TylaxConverter.load() : Promise.resolve(null);
}
