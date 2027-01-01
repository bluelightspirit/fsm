// Side list for renaming states and arrows by typing.
var __namesRows = [];
var labelModeDefault = "latex";

function normalizeLabelMode(mode) {
  return mode === "typst" || mode === "lean4" ? mode : "latex";
}

function labelModeOf(obj) {
  return normalizeLabelMode(obj && obj.labelMode);
}

function setObjectLabelMode(obj, mode) {
  if (!obj) return;
  obj.labelMode = normalizeLabelMode(mode);
  draw();
  commitHistory();
}

function lineBreakInterpretationOf(obj) {
  return !obj || obj.interpretLineBreaks !== false;
}

function toggleObjectLineBreakInterpretation(obj) {
  if (!obj) return;
  obj.interpretLineBreaks = !lineBreakInterpretationOf(obj);
  draw();
  commitHistory();
}

function setAllLabelModes(mode) {
  labelModeDefault = normalizeLabelMode(mode);
  nodes.concat(links).forEach(function (obj) { obj.labelMode = labelModeDefault; });
  draw();
  commitHistory();
}

function currentAllLabelMode() {
  var objs = nodes.concat(links);
  if (!objs.length) return labelModeDefault;
  var mode = labelModeOf(objs[0]);
  for (var i = 1; i < objs.length; i++) if (labelModeOf(objs[i]) !== mode) return "mixed";
  return mode;
}

function updateLabelModeButton() {
  var select = document.getElementById("select-all-label-mode");
  if (!select) return;
  var mode = currentAllLabelMode();
  select.value = mode === "mixed" ? "" : mode;
}

function nameOfNode(n) {
  var i = nodes.indexOf(n);
  if (i < 0) return "?";
  return nodes[i].text ? nodes[i].text : "#" + (i + 1);
}

function describeObject(o) {
  if (o instanceof SelfLink) return nameOfNode(o.node) + " \u21BA";
  if (o instanceof StartLink) return "start \u2192 " + nameOfNode(o.node);
  if (o instanceof Link) return nameOfNode(o.nodeA) + " \u2192 " + nameOfNode(o.nodeB);
  return "State " + (nodes.indexOf(o) + 1);
}

function buildNamesRow(obj) {
  var row = document.createElement("div");
  row.style.cssText = "display:flex;align-items:center;gap:6px;padding:2px 4px;border-radius:6px;";
  var desc = document.createElement("span");
  desc.style.cssText =
    "flex:0 0 120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:0.7;";
  var input = document.createElement("textarea");
  input.rows = 1;
  input.placeholder = links.indexOf(obj) >= 0 ? "arrow label (Enter for newline)" : "state name (Enter for newline)";
  input.style.cssText = "flex:1;min-width:0;font-size:1rem;padding:4px 8px;resize:vertical;font-family:inherit;line-height:1.3;";
  function syncRows() {
    var lineCount = String(input.value || "").split(/\r?\n/).length;
    input.rows = Math.max(1, Math.min(5, lineCount));
  }
  input.addEventListener("focus", function () {
    selectedObject = obj;
    if (typeof selectedNodes !== "undefined") selectedNodes = [];
    draw();
  });
  input.addEventListener("input", function () {
    obj.text = input.value;
    syncRows();
    draw();
    commitHistoryDebounced();
  });
  var modeButton = document.createElement("button");
  modeButton.type = "button";
  modeButton.style.cssText = "font-size:0.85rem;padding:4px 6px;white-space:nowrap;";
  modeButton.addEventListener("click", function () {
    var modes = ["latex", "typst", "lean4"];
    setObjectLabelMode(obj, modes[(modes.indexOf(labelModeOf(obj)) + 1) % modes.length]);
  });
  var lineBreakButton = document.createElement("button");
  lineBreakButton.type = "button";
  lineBreakButton.style.cssText = "font-size:0.85rem;padding:4px 6px;white-space:nowrap;";
  lineBreakButton.addEventListener("click", function () {
    toggleObjectLineBreakInterpretation(obj);
  });
  var del = document.createElement("button");
  del.type = "button";
  del.textContent = "\u2715";
  del.title = "Delete";
  del.addEventListener("click", function () {
    selectedObject = obj;
    deleteSelected();
  });
  row.appendChild(desc);
  row.appendChild(input);
  row.appendChild(modeButton);
  row.appendChild(lineBreakButton);
  row.appendChild(del);
  return { obj: obj, row: row, desc: desc, input: input, modeButton: modeButton, lineBreakButton: lineBreakButton };
}

// Called from draw(). Rebuilds the rows only when the set of objects changes,
// otherwise just syncs text, so typing in a box is never interrupted.
function refreshNamesPanel() {
  var list = document.getElementById("names-list");
  if (!list) return;
  var objs = nodes.concat(links);
  var same = objs.length === __namesRows.length;
  for (var i = 0; same && i < objs.length; i++) {
    if (__namesRows[i].obj !== objs[i]) same = false;
  }
  if (!same) {
    list.innerHTML = "";
    __namesRows = objs.map(buildNamesRow);
    if (__namesRows.length === 0) {
      var empty = document.createElement("div");
      empty.style.opacity = "0.6";
      empty.textContent = "No states yet. Double-click the canvas to add one.";
      list.appendChild(empty);
    }
    __namesRows.forEach(function (r) {
      list.appendChild(r.row);
    });
  }
  for (var j = 0; j < __namesRows.length; j++) {
    var r = __namesRows[j];
    var d = describeObject(r.obj);
    if (r.desc.textContent !== d) r.desc.textContent = d;
    if (document.activeElement !== r.input && r.input.value !== r.obj.text) {
      r.input.value = r.obj.text;
    }
    var lineCount = String(r.input.value || "").split(/\r?\n/).length;
    if (r.input.rows !== Math.max(1, Math.min(5, lineCount))) r.input.rows = Math.max(1, Math.min(5, lineCount));
    var isSel = r.obj === selectedObject || (typeof selectedNodes !== "undefined" && selectedNodes.indexOf(r.obj) >= 0);
    r.row.style.background = isSel ? "rgba(99,102,241,0.18)" : "transparent";
    var mode = labelModeOf(r.obj);
    var modeName = mode === "typst" ? "Typst" : mode === "lean4" ? "Unicode" : "LaTeX";
    r.modeButton.textContent = modeName;
    r.modeButton.title = "This label uses " + modeName + " input. Click to cycle LaTeX, Typst, and Lean 4 / direct Unicode.";
    var interpretsBreaks = lineBreakInterpretationOf(r.obj);
    var breakSyntax = mode === "typst" ? "\\" : mode === "lean4" ? "\\n" : "\\\\";
    r.lineBreakButton.textContent = interpretsBreaks ? "↵" : "↵×";
    r.lineBreakButton.title = (interpretsBreaks ? "Interpret " : "Keep literal ") +
      breakSyntax + " as a line break for this label. Click to toggle.";
    r.lineBreakButton.setAttribute("aria-label", "Line-break escapes " + (interpretsBreaks ? "on" : "off"));
  }
  updateLabelModeButton();
}

function wireNamesUI() {
  if (document.getElementById("names-panel")) return;
  var panel = document.createElement("div");
  panel.id = "names-panel";
  panel.style.cssText =
    "margin:10px 0;font-size:1rem;width:100%;flex-basis:100%;box-sizing:border-box;";
  var title = document.createElement("div");
  title.textContent = "States & arrows (type to rename)";
  title.style.cssText = "font-weight:600;font-size:1.1rem;";
  var heading = document.createElement("div");
  heading.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px;";
  var allModes = document.createElement("select");
  allModes.id = "select-all-label-mode";
  allModes.title = "Set every state and transition label's input syntax";
  allModes.setAttribute("aria-label", "Set syntax for all state and transition labels");
  [["", "Set all labels…"], ["latex", "All labels: LaTeX"], ["typst", "All labels: Typst"], ["lean4", "All labels: Lean 4 / Unicode"]].forEach(function (option) {
    var item = document.createElement("option");
    item.value = option[0];
    item.textContent = option[1];
    allModes.appendChild(item);
  });
  var list = document.createElement("div");
  list.id = "names-list";
  list.style.cssText = "max-height:220px;overflow:auto;";
  heading.appendChild(title);
  heading.appendChild(allModes);
  panel.appendChild(heading);
  panel.appendChild(list);

  // directly below the diagram
  canvas.parentNode.insertBefore(panel, canvas.nextSibling);
  refreshNamesPanel();
}
