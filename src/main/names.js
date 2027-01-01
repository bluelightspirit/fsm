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
  row.style.cssText =
    "display:grid;grid-template-columns:42px 108px minmax(160px,1fr) 62px 72px 70px 72px 28px;align-items:center;gap:6px;padding:2px 4px;border-radius:6px;min-width:664px;box-sizing:border-box;";
  var select = document.createElement("input");
  select.type = "checkbox";
  select.title = "Add or remove this object from the canvas selection";
  select.addEventListener("click", function (event) { event.stopPropagation(); });
  select.addEventListener("change", function () {
    if (select.checked !== isDiagramObjectSelected(obj)) selectDiagramObject(obj, true);
    draw();
  });
  select.addEventListener("keydown", function (event) {
    if (event.key === "Delete" || event.key === "Backspace") {
      deleteSelected();
    } else if (event.key === "Escape") {
      selectDiagramObject(null, false);
      draw();
    } else return;
    event.preventDefault();
    event.stopPropagation();
  });
  var desc = document.createElement("span");
  desc.style.cssText =
    "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:0.7;";
  var input = document.createElement("textarea");
  input.rows = 1;
  input.placeholder = links.indexOf(obj) >= 0 ? "arrow label (Enter for newline)" : "state name (Enter for newline)";
  input.style.cssText = "width:100%;min-width:0;box-sizing:border-box;font-size:1rem;padding:4px 8px;resize:vertical;font-family:inherit;line-height:1.3;";
  function syncRows() {
    var lineCount = String(input.value || "").split(/\r?\n/).length;
    input.rows = Math.max(1, Math.min(5, lineCount));
  }
  input.addEventListener("focus", function () {
    selectDiagramObject(obj, false);
    draw();
  });
  input.addEventListener("mousedown", function (event) {
    if (event.ctrlKey || event.metaKey) event.preventDefault();
  });
  input.addEventListener("input", function () {
    obj.text = input.value;
    syncRows();
    draw();
    commitHistoryDebounced();
  });
  var accept = document.createElement("input");
  accept.type = "checkbox";
  accept.title = "Accepting state for DFA/NFA, nondeterministic FST, and Büchi machines";
  accept.addEventListener("click", function (event) { event.stopPropagation(); });
  accept.addEventListener("change", function () {
    flushHistory();
    obj.isAcceptState = accept.checked;
    draw();
    commitHistory();
  });
  if (!(obj instanceof Node)) accept.style.visibility = "hidden";
  var weightInput = document.createElement("input");
  weightInput.type = "number";
  weightInput.step = "any";
  weightInput.value = obj instanceof Node
    ? (obj.finalWeight == null ? "0" : String(obj.finalWeight))
    : (obj.weight == null ? "0" : String(obj.weight));
  weightInput.placeholder = obj instanceof Node ? "final wt" : "weight";
  weightInput.title = obj instanceof Node
    ? "Final-state weight for weighted PyFoma export. Canvas labels show weights only when Weighted PyFoma export is enabled."
    : "Transition weight for weighted PyFoma export. Canvas labels show weights only when Weighted PyFoma export is enabled.";
  weightInput.setAttribute("aria-label", obj instanceof Node ? "Final-state weight" : "Transition weight");
  weightInput.style.cssText = "width:72px;min-width:64px;box-sizing:border-box;font-size:0.9rem;padding:4px;";
  weightInput.addEventListener("input", function () {
    if (obj instanceof Node) obj.finalWeight = weightInput.value;
    else obj.weight = weightInput.value;
    draw();
    commitHistoryDebounced();
  });
  var modeButton = document.createElement("button");
  modeButton.type = "button";
  modeButton.style.cssText = "width:100%;font-size:0.85rem;padding:4px 6px;white-space:nowrap;";
  modeButton.addEventListener("click", function () {
    var modes = ["latex", "typst", "lean4"];
    setObjectLabelMode(obj, modes[(modes.indexOf(labelModeOf(obj)) + 1) % modes.length]);
  });
  var lineBreakButton = document.createElement("button");
  lineBreakButton.type = "button";
  lineBreakButton.style.cssText = "width:100%;font-size:0.85rem;padding:4px 6px;white-space:nowrap;";
  lineBreakButton.addEventListener("click", function () {
    toggleObjectLineBreakInterpretation(obj);
  });
  var del = document.createElement("button");
  del.type = "button";
  del.textContent = "\u2715";
  del.title = "Delete";
  del.style.cssText = "padding:4px;";
  del.addEventListener("click", function () {
    selectDiagramObject(obj, false);
    deleteSelected();
  });
  row.addEventListener("click", function (event) {
    var additive = event.ctrlKey || event.metaKey;
    if (event.target !== row && event.target !== desc && !(event.target === input && additive)) return;
    selectDiagramObject(obj, additive);
    draw();
  });
  row.appendChild(select);
  row.appendChild(desc);
  row.appendChild(input);
  row.appendChild(accept);
  row.appendChild(weightInput);
  row.appendChild(lineBreakButton);
  row.appendChild(modeButton);
  row.appendChild(del);
  return { obj: obj, row: row, desc: desc, input: input, select: select, accept: accept, weightInput: weightInput, modeButton: modeButton, lineBreakButton: lineBreakButton };
}

// Called from draw(). Rebuilds the rows only when the set of objects changes,
// otherwise just syncs text, so typing in a box is never interrupted.
function refreshNamesPanel() {
  var rows = document.getElementById("names-rows");
  if (!rows) return;
  var objs = nodes.concat(links);
  var same = objs.length === __namesRows.length;
  for (var i = 0; same && i < objs.length; i++) {
    if (__namesRows[i].obj !== objs[i]) same = false;
  }
  if (!same) {
    rows.innerHTML = "";
    __namesRows = objs.map(buildNamesRow);
    if (__namesRows.length === 0) {
      var empty = document.createElement("div");
      empty.style.opacity = "0.6";
      empty.textContent = "No states yet. Double-click the canvas to add one.";
      rows.appendChild(empty);
    }
    __namesRows.forEach(function (r) {
      rows.appendChild(r.row);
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
    var nodeIsFinal = r.obj instanceof Node && typeof automataNodeIsFinal === "function" &&
      automataNodeIsFinal(r.obj, automataSelectedType());
    r.weightInput.style.visibility = r.obj instanceof StartLink ? "hidden" : "visible";
    r.weightInput.disabled = r.obj instanceof StartLink || (r.obj instanceof Node && !nodeIsFinal);
    if (typeof automataIsExtendedType === "function" && automataIsExtendedType(automataSelectedType())) {
      r.weightInput.disabled = true;
      r.weightInput.title = "PyFoma weights are not used by this machine type.";
    }
    else if (r.obj instanceof Node) {
      r.weightInput.title = nodeIsFinal
        ? "Final-state weight for weighted PyFoma export."
        : "Final-state weight is inactive because the state is not final in the selected machine type.";
    }
    var weightValue = r.obj instanceof Node ? r.obj.finalWeight : r.obj.weight;
    if (document.activeElement !== r.weightInput && r.weightInput.value !== String(weightValue == null ? "0" : weightValue)) {
      r.weightInput.value = weightValue == null ? "0" : String(weightValue);
    }
    var isSel = isDiagramObjectSelected(r.obj);
    r.row.style.background = isSel ? "rgba(99,102,241,0.18)" : "transparent";
    r.select.checked = isSel;
    r.select.setAttribute("aria-label", "Select " + d);
    if (r.obj instanceof Node) {
      r.accept.checked = !!r.obj.isAcceptState;
      var selectedType = typeof automataSelectedType === "function" ? automataSelectedType() : "";
      r.accept.disabled = ["markov", "hmm", "nmealy", "nmoore", "parity", "rabin", "streett"].indexOf(selectedType) >= 0;
      r.accept.title = r.accept.disabled
        ? "Accepting markers are not used by this machine type."
        : "Accepting state for finite-word acceptors, nondeterministic FST, and Büchi/co-Büchi machines";
      r.accept.setAttribute("aria-label", "Accepting state " + nameOfNode(r.obj));
    }
    var mode = labelModeOf(r.obj);
    var modeName = mode === "typst" ? "Typst" : mode === "lean4" ? "Unicode" : "LaTeX";
    var labelIssue = typeof labelModeMismatch === "function" ? labelModeMismatch(r.obj.text, mode) : "";
    var compilerCheck = !labelIssue && typeof labelCompilerCheck === "function"
      ? labelCompilerCheck(r.obj.text, mode, r.obj.interpretLineBreaks) : null;
    if (compilerCheck && compilerCheck.state === "invalid") labelIssue = compilerCheck.message;
    r.input.setAttribute("aria-invalid", labelIssue ? "true" : "false");
    r.input.style.borderColor = labelIssue ? "#c62828" : "";
    r.input.title = labelIssue || (compilerCheck && compilerCheck.state === "unavailable" ? compilerCheck.message : "");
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
  list.style.cssText = "max-height:270px;overflow:auto;";
  var columns = document.createElement("div");
  columns.style.cssText =
    "display:grid;grid-template-columns:42px 108px minmax(160px,1fr) 62px 72px 70px 72px 28px;gap:6px;padding:4px 4px;color:var(--text-muted);font-size:0.78rem;font-weight:600;min-width:664px;box-sizing:border-box;";
  ["Select", "Object", "Name / label", "Accept", "Weight", "New line", "Format", ""].forEach(function (name) {
    var column = document.createElement("span");
    column.textContent = name;
    columns.appendChild(column);
  });
  var rows = document.createElement("div");
  rows.id = "names-rows";
  heading.appendChild(title);
  heading.appendChild(allModes);
  panel.appendChild(heading);
  var help = document.createElement("div");
  help.style.cssText = "font-size:0.85rem;color:var(--text-muted);margin-bottom:4px;";
  help.textContent = "Use Select or Ctrl/Cmd+click to add or remove objects; selection is shared with the canvas. Accept marks DFA/NFA accepting states.";
  panel.appendChild(help);
  list.appendChild(columns);
  list.appendChild(rows);
  panel.appendChild(list);

  var canvasWrap = canvas.parentNode;
  canvasWrap.parentNode.insertBefore(panel, canvasWrap.nextSibling);
  refreshNamesPanel();
}
