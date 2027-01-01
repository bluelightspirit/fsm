// Global diagram style: one value for every state / arrow / label.
// nodeRadius (defined in fsm.js) is reused for the state radius.
var styleStateFontSize = 20; // state names
var styleLinkFontSize = 20; // arrow labels
var styleStateLineWidth = 1; // state outlines
var styleLineWidth = 1; // arrows / lines
var styleArrowSize = 8;
var styleFontName = "Times New Roman";
var styleStateColor = "";
var styleArrowColor = "";
var styleDiagramScale = 1;
var editorZoom = 1;

// [name shown in the menu (also the Typst font name), canvas CSS font stack]
var STYLE_FONTS = [
  ["Times New Roman", '"Times New Roman", Times, serif'],
  ["New Computer Modern", '"CMU Serif", "Latin Modern Roman", "Times New Roman", serif'],
  ["Arial", "Arial, Helvetica, sans-serif"],
  ["Helvetica", "Helvetica, Arial, sans-serif"],
  ["Georgia", "Georgia, serif"],
  ["Palatino Linotype", '"Palatino Linotype", Palatino, "Book Antiqua", serif'],
  ["Cambria", "Cambria, serif"],
  ["Verdana", "Verdana, Geneva, sans-serif"],
  ["Calibri", "Calibri, Carlito, sans-serif"],
  ["Trebuchet MS", '"Trebuchet MS", sans-serif'],
  ["Courier New", '"Courier New", Courier, monospace'],
];

var STYLE_DEFAULTS = {
  stateFontSize: 20,
  linkFontSize: 20,
  nodeRadius: 30,
  stateLineWidth: 1,
  lineWidth: 1,
  arrowSize: 8,
  stateColor: "",
  arrowColor: "",
  diagramScale: 1,
  fontName: "Times New Roman",
};

// [key, label, min, max, step]
var STYLE_FIELDS = [
  ["stateFontSize", "State text (px)", 4, 192, "any"],
  ["linkFontSize", "Transition text (px)", 4, 192, "any"],
  ["nodeRadius", "State radius", 12, 120, 1],
  ["stateLineWidth", "State outline", 0.5, 8, 0.5],
  ["lineWidth", "Line width", 0.5, 8, 0.5],
  ["arrowSize", "Arrowhead", 4, 40, 1],
  ["diagramScale", "Diagram scale", 0.5, 2, 0.05],
];

function validStyleColor(value) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : null;
}

function styleColorForPicker(value) {
  if (validStyleColor(value)) return value.toLowerCase();
  var ctx = document.createElement("canvas").getContext("2d");
  ctx.fillStyle = "#000000";
  ctx.fillStyle = value || "#000000";
  var normalized = ctx.fillStyle;
  if (/^#[0-9a-f]{6}$/i.test(normalized)) return normalized.toLowerCase();
  var rgb = /^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)$/i.exec(normalized);
  return rgb ? "#" + rgb.slice(1).map(function (part) { return Number(part).toString(16).padStart(2, "0"); }).join("") : "#000000";
}

function styleFontKnown(name) {
  for (var i = 0; i < STYLE_FONTS.length; i++) {
    if (STYLE_FONTS[i][0] === name) return true;
  }
  return false;
}

function styleFontStack(name) {
  for (var i = 0; i < STYLE_FONTS.length; i++) {
    if (STYLE_FONTS[i][0] === name) return STYLE_FONTS[i][1];
  }
  return STYLE_FONTS[0][1];
}

function styleFontCSS(size) {
  return size + "px " + styleFontStack(styleFontName);
}

function getStyle() {
  return {
    stateFontSize: styleStateFontSize,
    linkFontSize: styleLinkFontSize,
    nodeRadius: nodeRadius,
    stateLineWidth: styleStateLineWidth,
    lineWidth: styleLineWidth,
    arrowSize: styleArrowSize,
    stateColor: styleStateColor,
    arrowColor: styleArrowColor,
    diagramScale: styleDiagramScale,
    fontName: styleFontName,
  };
}

// partial=true keeps the current value for any missing/blank field (used while typing);
// otherwise missing fields fall back to the defaults (used when loading a diagram).
function applyStyle(s, partial) {
  var src = {};
  for (var k in s || {}) src[k] = s[k];
  // older saves had a single text size and a single line width
  if (src.fontSize !== undefined) {
    if (src.stateFontSize === undefined) src.stateFontSize = src.fontSize;
    if (src.linkFontSize === undefined) src.linkFontSize = src.fontSize;
  }
  if (src.stateLineWidth === undefined && src.lineWidth !== undefined) {
    src.stateLineWidth = src.lineWidth;
  }
  var base = partial ? getStyle() : STYLE_DEFAULTS;
  var out = {};
  for (var i = 0; i < STYLE_FIELDS.length; i++) {
    var f = STYLE_FIELDS[i];
    var v = parseFloat(src[f[0]]);
    out[f[0]] = isNaN(v) ? base[f[0]] : Math.min(f[3], Math.max(f[2], v));
  }
  out.stateColor = src.stateColor === "" ? "" : (validStyleColor(src.stateColor) || base.stateColor);
  out.arrowColor = src.arrowColor === "" ? "" : (validStyleColor(src.arrowColor) || base.arrowColor);
  out.fontName = styleFontKnown(src.fontName) ? src.fontName : base.fontName;
  styleStateFontSize = out.stateFontSize;
  styleLinkFontSize = out.linkFontSize;
  nodeRadius = out.nodeRadius;
  styleStateLineWidth = out.stateLineWidth;
  styleLineWidth = out.lineWidth;
  styleArrowSize = out.arrowSize;
  styleStateColor = out.stateColor;
  styleArrowColor = out.arrowColor;
  styleDiagramScale = out.diagramScale;
  styleFontName = out.fontName;
}

function setEditorZoom(value, persist) {
  var zoom = Number(value);
  if (!isFinite(zoom)) return;
  editorZoom = Math.max(0.5, Math.min(2, zoom));
  if (persist && typeof localStorage !== "undefined") {
    try { localStorage.setItem("fsm-editor-zoom", String(editorZoom)); } catch (e) {}
  }
  var input = document.getElementById("style-editorZoom");
  if (input) input.value = String(Math.round(editorZoom * 100));
  var valueLabel = document.getElementById("style-editorZoom-value");
  if (valueLabel) valueLabel.textContent = Math.round(editorZoom * 100) + "%";
  if (typeof setPageCount === "function") setPageCount(pageCount);
}

function syncStylePointHint() {
  var ptHint = document.getElementById("style-pt-hint");
  if (ptHint) {
    var stPt = Math.round(styleStateFontSize * styleDiagramScale * 0.75 * 100) / 100;
    var lkPt = Math.round(styleLinkFontSize * styleDiagramScale * 0.75 * 100) / 100;
    ptHint.textContent = "Export size at page scale (96 px = 72 pt): state " + stPt + " pt, transition " + lkPt + " pt";
  }
}

function syncStylePointInputs() {
  [["stateFontSize", styleStateFontSize], ["linkFontSize", styleLinkFontSize]].forEach(function (field) {
    var input = document.getElementById("style-" + field[0] + "-pt");
    if (!input) return;
    var fieldSpec = STYLE_FIELDS.filter(function (f) { return f[0] === field[0]; })[0];
    input.min = String(fieldSpec[2] * styleDiagramScale * 0.75);
    input.max = String(fieldSpec[3] * styleDiagramScale * 0.75);
    input.value = String(Math.round(field[1] * styleDiagramScale * 0.75 * 100) / 100);
  });
}

function syncStyleInputs() {
  var s = getStyle();
  for (var i = 0; i < STYLE_FIELDS.length; i++) {
    var el = document.getElementById("style-" + STYLE_FIELDS[i][0]);
    if (el) el.value = s[STYLE_FIELDS[i][0]];
  }
  var sel = document.getElementById("style-fontName");
  if (sel) sel.value = s.fontName;
  var stateColor = document.getElementById("style-stateColor");
  if (stateColor) stateColor.value = styleColorForPicker(s.stateColor || (typeof getDrawColors === "function" ? getDrawColors().state : "#000000"));
  var arrowColor = document.getElementById("style-arrowColor");
  if (arrowColor) arrowColor.value = styleColorForPicker(s.arrowColor || (typeof getDrawColors === "function" ? getDrawColors().arrow : "#000000"));
  var zoom = document.getElementById("style-editorZoom");
  if (zoom) zoom.value = String(Math.round(editorZoom * 100));
  var zoomValue = document.getElementById("style-editorZoom-value");
  if (zoomValue) zoomValue.textContent = Math.round(editorZoom * 100) + "%";
  syncStylePointInputs();
  syncStylePointHint();
}

function readStyleInputs(changedInput) {
  var s = {};
  for (var i = 0; i < STYLE_FIELDS.length; i++) {
    var el = document.getElementById("style-" + STYLE_FIELDS[i][0]);
    if (el) s[STYLE_FIELDS[i][0]] = el.value;
  }
  var sel = document.getElementById("style-fontName");
  if (sel) s.fontName = sel.value;
  var stateColor = document.getElementById("style-stateColor");
  if (stateColor && changedInput === stateColor) s.stateColor = stateColor.value;
  var arrowColor = document.getElementById("style-arrowColor");
  if (arrowColor && changedInput === arrowColor) s.arrowColor = arrowColor.value;
  return s;
}

function wireStyleUI() {
  if (document.getElementById("style-panel")) return;
  try {
    var savedZoom = localStorage.getItem("fsm-editor-zoom");
    if (savedZoom != null) setEditorZoom(savedZoom, false);
  } catch (e) {}
  var panel = document.createElement("div");
  panel.id = "style-panel";
  panel.className = "style-panel";

  var header = document.createElement("div");
  header.className = "style-panel-header";
  var title = document.createElement("strong");
  title.textContent = "Diagram appearance";
  header.appendChild(title);
  panel.appendChild(header);

  var groups = document.createElement("div");
  groups.className = "style-groups";
  panel.appendChild(groups);
  function styleGroup(name) {
    var group = document.createElement("fieldset");
    group.className = "style-group";
    var legend = document.createElement("legend");
    legend.textContent = name;
    group.appendChild(legend);
    var controls = document.createElement("div");
    controls.className = "style-group-controls";
    group.appendChild(controls);
    groups.appendChild(group);
    return controls;
  }
  var stateControls = styleGroup("States");
  var transitionControls = styleGroup("Transitions");
  var generalControls = styleGroup("General");

  function onLive(event) {
    applyStyle(readStyleInputs(event && event.target), true);
    syncStylePointInputs();
    syncStylePointHint();
    draw();
  }
  function onCommit(event) {
    applyStyle(readStyleInputs(event && event.target), true);
    syncStyleInputs(); // show the clamped values
    draw();
    commitHistory();
  }

  var fontLabel = document.createElement("label");
  fontLabel.className = "style-control style-control-wide";
  fontLabel.appendChild(document.createTextNode("Font"));
  var select = document.createElement("select");
  select.id = "style-fontName";
  STYLE_FONTS.forEach(function (f) {
    var opt = document.createElement("option");
    opt.value = f[0];
    opt.textContent = f[0];
    select.appendChild(opt);
  });
  select.addEventListener("change", onCommit);
  fontLabel.appendChild(select);
  generalControls.appendChild(fontLabel);

  [["stateColor", "State color"], ["arrowColor", "Arrow color"]].forEach(function (field) {
    var label = document.createElement("label");
    label.className = "style-control style-control-wide";
    label.appendChild(document.createTextNode(field[1]));
    var input = document.createElement("input");
    input.type = "color";
    input.id = "style-" + field[0];
    input.addEventListener("change", onCommit);
    label.appendChild(input);
    var auto = document.createElement("button");
    auto.type = "button";
    auto.textContent = "Auto";
    auto.title = "Follow the editor and export themes for " + field[1].toLowerCase();
    auto.addEventListener("click", function () {
      var update = {};
      update[field[0]] = "";
      applyStyle(update, true);
      syncStyleInputs();
      draw();
      commitHistory();
    });
    label.appendChild(auto);
    (field[0] === "stateColor" ? stateControls : transitionControls).appendChild(label);
  });

  var pointSizes = document.createElement("datalist");
  pointSizes.id = "style-point-sizes";
  [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 54, 72].forEach(function (size) {
    var option = document.createElement("option");
    option.value = String(size);
    pointSizes.appendChild(option);
  });
  panel.appendChild(pointSizes);

  STYLE_FIELDS.forEach(function (f) {
    var controls = f[0] === "stateFontSize" || f[0] === "nodeRadius" || f[0] === "stateLineWidth"
      ? stateControls : f[0] === "diagramScale" ? generalControls : transitionControls;
    var label = document.createElement("label");
    label.className = "style-control";
    label.appendChild(document.createTextNode(f[1]));
    var input = document.createElement("input");
    input.type = "number";
    input.id = "style-" + f[0];
    input.min = f[2];
    input.max = f[3];
    input.step = f[4];
    if (f[0] === "diagramScale") {
      input.title = "Scales state positions, sizes, labels, and arrows together. The setting is saved with this FSM and applied to visual exports.";
    }
    input.addEventListener("input", onLive);
    input.addEventListener("change", onCommit);
    label.appendChild(input);
    controls.appendChild(label);
    if (f[0] === "stateFontSize" || f[0] === "linkFontSize") {
      var ptLabel = document.createElement("label");
      ptLabel.className = "style-control";
      ptLabel.appendChild(document.createTextNode(f[0] === "stateFontSize" ? "State text (pt)" : "Transition text (pt)"));
      var ptInput = document.createElement("input");
      ptInput.type = "number";
      ptInput.id = "style-" + f[0] + "-pt";
      ptInput.setAttribute("list", "style-point-sizes");
      ptInput.step = "any";
      ptInput.required = true;
      ptInput.title = "Export size at the current diagram scale. Choose a suggested size or enter a custom value.";
      function updatePointSize() {
        if (!ptInput.validity.valid) return false;
        var update = {};
        update[f[0]] = Number(ptInput.value) / (0.75 * styleDiagramScale);
        applyStyle(update, true);
        input.value = getStyle()[f[0]];
        syncStylePointHint();
        draw();
        return true;
      }
      ptInput.addEventListener("input", updatePointSize);
      ptInput.addEventListener("change", function () {
        if (!updatePointSize()) {
          ptInput.reportValidity();
          return;
        }
        syncStyleInputs();
        commitHistory();
      });
      ptLabel.appendChild(ptInput);
      controls.appendChild(ptLabel);
    }
  });

  var zoomLabel = document.createElement("label");
  zoomLabel.className = "style-control style-control-wide";
  zoomLabel.appendChild(document.createTextNode("View zoom"));
  var zoomRow = document.createElement("span");
  zoomRow.className = "style-zoom";
  var zoomInput = document.createElement("input");
  zoomInput.type = "range";
  zoomInput.id = "style-editorZoom";
  zoomInput.min = "50";
  zoomInput.max = "200";
  zoomInput.step = "10";
  zoomInput.addEventListener("input", function () { setEditorZoom(Number(zoomInput.value) / 100, true); });
  zoomRow.appendChild(zoomInput);
  var zoomValue = document.createElement("span");
  zoomValue.id = "style-editorZoom-value";
  zoomRow.appendChild(zoomValue);
  zoomLabel.appendChild(zoomRow);
  generalControls.appendChild(zoomLabel);
  var zoomHelp = document.createElement("span");
  zoomHelp.textContent = "View zoom affects the editor only.";
  zoomHelp.className = "style-help style-control-wide";
  generalControls.appendChild(zoomHelp);

  var reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset style";
  reset.onclick = function () {
    applyStyle(null, false);
    syncStyleInputs();
    draw();
    commitHistory();
  };
  header.appendChild(reset);

  var ptHint = document.createElement("span");
  ptHint.id = "style-pt-hint";
  ptHint.className = "style-help";
  ptHint.title = "Editor sizes are CSS pixels at 96 px/in. Diagram scale affects exported text size; fitting or resizing an export can change it further.";
  panel.appendChild(ptHint);

  var anchorBtn = document.getElementById("btn-typst") || document.getElementById("btn-latex");
  var host = document.getElementById("export-formats") || (anchorBtn ? anchorBtn.parentNode : null);
  if (host && host.parentNode) host.parentNode.insertBefore(panel, host.nextSibling);
  else canvas.parentNode.appendChild(panel);
  syncStyleInputs();
}
