// Import a diagram from an exported source file (or pasted text).
// The exporters write the diagram as a comment:
//   // fsm-data: {...} (Typst)  % fsm-data: {...} (LaTeX)  # fsm-data: {...} (Python)  -- fsm-data: {...} (Lean 4)
// Large LaTeX exports continue on adjacent % fsm-data+: lines.

function extractFsmData(text) {
  var chunks = /^[ \t]*%[ \t]*fsm-data: ([^\r\n]*)\r?\n((?:[ \t]*%[ \t]*fsm-data\+: [^\r\n]*(?:\r?\n|$))+)/m.exec(text);
  if (chunks) {
    var parts = [chunks[1]];
    var line = /^[ \t]*%[ \t]*fsm-data\+: ([^\r\n]*)/gm;
    var part;
    while ((part = line.exec(chunks[2]))) parts.push(part[1]);
    return parts.join("");
  }
  var m = /^[ \t]*(?:\/\/|%|#|--|;|<!--)[ \t]*fsm-data:[ \t]*(\{.*\})(?:[ \t]*-->)?[ \t]*$/m.exec(text);
  return m ? m[1] : null;
}

function fsmDataProblem(d) {
  if (!d || !Array.isArray(d.nodes) || !Array.isArray(d.links)) {
    return "That data doesn't look like a diagram";
  }
  var n = d.nodes.length;
  function ok(i) {
    return typeof i === "number" && i >= 0 && i < n;
  }
  for (var i = 0; i < d.links.length; i++) {
    var l = d.links[i];
    var fine = l.type === "Link" ? ok(l.nodeA) && ok(l.nodeB) : ok(l.node);
    if (!fine) return "A link points at a state that doesn't exist";
  }
  return null;
}

function importDiagramFromText(text) {
  var json = extractFsmData(text);
  if (!json) {
    showToast("No fsm-data line found. Was this file exported from this tool?", "error");
    return false;
  }
  var data;
  try {
    data = JSON.parse(json);
  } catch (e) {
    showToast("The fsm-data line is damaged (invalid JSON)", "error");
    return false;
  }
  var problem = fsmDataProblem(data);
  if (problem) {
    showToast(problem, "error");
    return false;
  }
  if (
    (nodes.length || links.length) &&
    !confirm("Replace the current diagram with the imported one? (Undo brings it back.)")
  ) {
    return false;
  }
  flushHistory();
  if (typeof data.automataAlphabet !== "string") {
    data = Object.assign({}, data, { automataAlphabet: "" });
  }
  deserializeState(data);
  if (typeof automataStatusMessage !== "undefined") automataStatusMessage = "";
  if (typeof refreshAutomataPanel === "function") refreshAutomataPanel(true);
  saveBackup();
  draw();
  commitHistory();
  showToast("Diagram imported");
  return true;
}

function importDiagramFromFile(file) {
  if (!file) return;
  file.text().then(
    function (t) {
      importDiagramFromText(t);
    },
    function () {
      showToast("Could not read that file", "error");
    },
  );
}

function wireImportUI() {
  if (document.getElementById("import-panel")) return;
  var box = document.createElement("div");
  box.id = "import-panel";
  box.style.cssText = "margin:8px 0;font-size:0.9rem;";
  var importButton = document.createElement("button");
  importButton.type = "button";
  importButton.textContent = "Import diagram (.typ / .tex / .md / .py / .mjs / .lean / .dot / .smt2 / .jff)";
  importButton.title = "Choose an exported source file containing fsm-data, including Pandoc Markdown";
  box.appendChild(importButton);

  var hint = document.createElement("div");
  hint.style.cssText = "margin:6px 0;opacity:0.75;";
  hint.textContent = "Choose a file exported from this tool, or drop it on the canvas. Python, JavaScript, and Lean 4 files are read as text; their code is not executed.";
  box.appendChild(hint);

  var file = document.createElement("input");
  file.type = "file";
  file.accept = ".typ,.tex,.md,.py,.js,.mjs,.lean,.dot,.smt2,.jff,.txt";
  file.hidden = true;
  importButton.addEventListener("click", function () { file.click(); });
  file.addEventListener("change", function () {
    importDiagramFromFile(file.files[0]);
    file.value = "";
  });
  box.appendChild(file);

  var pasteDetails = document.createElement("details");
  var pasteSummary = document.createElement("summary");
  pasteSummary.textContent = "Paste exported text";
  pasteDetails.appendChild(pasteSummary);
  var area = document.createElement("textarea");
  area.rows = 4;
  area.placeholder = "Paste the .typ / .tex / .md / .py / .mjs / .lean / .dot / .smt2 / .jff text here";
  area.style.cssText = "display:block;width:100%;box-sizing:border-box;margin:6px 0;font-family:monospace;";
  pasteDetails.appendChild(area);

  var btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = "Load pasted text";
  btn.onclick = function () {
    if (importDiagramFromText(area.value)) area.value = "";
  };
  pasteDetails.appendChild(btn);
  box.appendChild(pasteDetails);

  var anchor = document.getElementById("export-options");
  if (!anchor) {
    var b = document.getElementById("btn-typst") || document.getElementById("btn-latex");
    anchor = b ? b.parentNode : null;
  }
  if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor.nextSibling);
  else canvas.parentNode.appendChild(box);

  // Drop a .typ / .tex / .py file onto the canvas.
  canvas.addEventListener("dragover", function (e) {
    e.preventDefault();
  });
  canvas.addEventListener("drop", function (e) {
    e.preventDefault();
    if (e.dataTransfer && e.dataTransfer.files.length) importDiagramFromFile(e.dataTransfer.files[0]);
  });
}
