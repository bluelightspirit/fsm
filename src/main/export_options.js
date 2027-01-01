// Export options row (under the export buttons).
var EXPORT_STANDALONE_KEY = "fsm-export-standalone";
var EXPORT_LAYOUT_KEY = "fsm-export-layout";
var EXPORT_COPY_KEY = "fsm-export-copy";
var EXPORT_DOWNLOAD_KEY = "fsm-export-download";
var EXPORT_FLOW_TEXT_KEY = "fsm-export-flow-text";
var EXPORT_FLOW_BEFORE_TEXT_KEY = "fsm-export-before-text";
var EXPORT_DIAGRAM_GAP_KEY = "fsm-export-diagram-gap-inches";
var exportLayoutMode = "paged";
var exportPpi = 300;
var exportPpiCustom = 300;
var exportImageMode = "pages";
var exportImagePage = 0;
var exportImageColumn = 0;
var exportFlowText = "";
var exportFlowBeforeText = "";
var exportDiagramGap = 0.25;
var captionShowAlphabet = false;
var captionShowLanguage = false;
var captionAlphabetText = "";
var captionLanguageText = "";
var captionX = null;
var captionY = null;
var captionAlphabetX = null;
var captionAlphabetY = null;
var captionLanguageX = null;
var captionLanguageY = null;
function selectedExportPpi() {
  var selector = document.getElementById("export-ppi");
  var customInput = document.getElementById("export-ppi-custom");
  if (selector && selector.value === "custom" && customInput) {
    var customValue = Number(customInput.value);
    if (!customInput.value || !isFinite(customValue) || customValue < 1 || customValue > 2400) {
      showToast("Enter a custom raster resolution between 1 and 2400 PPI", "error");
      customInput.focus();
      return null;
    }
    return customValue;
  }
  return exportPpi;
}

function selectedImageExportMode() {
  var input = document.getElementById("export-image-mode");
  return input ? input.value : exportImageMode;
}

function selectedImageExportPage() {
  var input = document.getElementById("export-image-page");
  return input ? Math.max(0, Math.min(pageCount - 1, Number(input.value) || 0)) : exportImagePage;
}

function selectedImageExportColumn() {
  var input = document.getElementById("export-image-column");
  return input ? Math.max(0, Math.min(pageColumnCount() - 1, Number(input.value) || 0)) : exportImageColumn;
}

function syncImageExportUI() {
  var mode = document.getElementById("export-image-mode");
  var page = document.getElementById("export-image-page");
  var column = document.getElementById("export-image-column");
  if (!mode || !page || !column) return;
  exportImageMode = mode.value;
  var pageValue = Number(page.value);
  var currentPage = Math.max(0, Math.min(pageCount - 1, isFinite(pageValue) ? pageValue : exportImagePage));
  page.textContent = "";
  for (var p = 0; p < pageCount; p++) {
    var pageOption = document.createElement("option");
    pageOption.value = String(p);
    pageOption.textContent = "Page " + (p + 1);
    page.appendChild(pageOption);
  }
  page.value = String(currentPage);
  exportImagePage = currentPage;
  column.textContent = "";
  var columnCount = pageColumnCount();
  for (var c = 0; c < columnCount; c++) {
    var columnOption = document.createElement("option");
    columnOption.value = String(c);
    columnOption.textContent = columnCount === 2 ? "Column " + (c + 1) : "Printable area";
    column.appendChild(columnOption);
  }
  exportImageColumn = Math.min(exportImageColumn, columnCount - 1);
  column.value = String(exportImageColumn);
  var region = mode.value === "region";
  page.parentNode.hidden = !region;
  column.parentNode.hidden = !region;
  page.parentNode.style.display = region ? "inline-flex" : "none";
  column.parentNode.style.display = region ? "inline-flex" : "none";
}

function diagramCaptionItems(forCanvasPreview) {
  var items = [];
  if (captionShowAlphabet && typeof automataBuildModel === "function" && typeof automataAlphabet === "function") {
    var alpha = automataAlphabet(automataBuildModel());
    var alphabetText = String(captionAlphabetText || "").trim() || "Σ: " + (alpha.length ? "{" + alpha.join(", ") + "}" : "∅");
    var alphabetPos = getCaptionPosition("alphabet");
    items.push({ type: "alphabet", text: alphabetText, x: alphabetPos.x, y: alphabetPos.y });
  }
  if (captionShowLanguage) {
    var lang = String(captionLanguageText || "").trim();
    if (lang || forCanvasPreview) {
      var languagePos = getCaptionPosition("language");
      items.push({ type: "language", text: lang || "…", x: languagePos.x, y: languagePos.y });
    }
  }
  return items;
}

function diagramCaptionLines(forCanvasPreview) {
  return diagramCaptionItems(forCanvasPreview).map(function (item) { return item.text; });
}

function defaultCaptionPosition(type) {
  var pw = typeof pageWidthPx === "function" ? pageWidthPx() : 816;
  var ph = typeof pageHeightPx === "function" ? pageHeightPx() : 1056;
  var totalPages = typeof pageCount === "number" ? pageCount : 1;
  var horizontal = typeof pagesLayOutHorizontally === "function" && pagesLayOutHorizontally();
  var lowest = 0;
  if (typeof nodes !== "undefined") {
    nodes.forEach(function (n) {
      if (!horizontal || (typeof pageIndexForPosition === "function" && pageIndexForPosition(n.x, n.y) === totalPages - 1)) {
        lowest = Math.max(lowest, n.y + (typeof nodeRadius === "number" ? nodeRadius : 30));
      }
    });
  }
  var lastMargins = typeof marginsForPage === "function" ? marginsForPage(totalPages - 1) : { bottom: 1 };
  var origin = typeof pageOrigin === "function" ? pageOrigin(totalPages - 1) : { x: 0, y: ph * (totalPages - 1) };
  var printableBottom = origin.y + ph - (lastMargins.bottom * (typeof PX_PER_INCH === "number" ? PX_PER_INCH : 96)) - 22;
  var y = lowest > 0 ? Math.min(printableBottom, lowest + 42) : origin.y + Math.round(ph * 0.5);
  if (type === "language" && captionShowAlphabet) y += Math.max(24, Math.round(styleStateFontSize * 1.5));
  return { x: origin.x + pw / 2, y: Math.max(origin.y + 24, y) };
}

function getCaptionPosition(type) {
  var x = type === "alphabet" ? captionAlphabetX : captionLanguageX;
  var y = type === "alphabet" ? captionAlphabetY : captionLanguageY;
  if (typeof x === "number" && isFinite(x) && typeof y === "number" && isFinite(y)) {
    return { x: x, y: y };
  }
  if (typeof captionX === "number" && isFinite(captionX) && typeof captionY === "number" && isFinite(captionY)) {
    var legacyY = captionY;
    if (type === "language" && captionShowAlphabet) legacyY += Math.max(24, Math.round(styleStateFontSize * 1.5));
    return { x: captionX, y: legacyY };
  }
  return defaultCaptionPosition(type);
}

function setCaptionPosition(type, x, y) {
  captionX = null;
  captionY = null;
  if (type === "alphabet") {
    captionAlphabetX = x;
    captionAlphabetY = y;
  } else {
    captionLanguageX = x;
    captionLanguageY = y;
  }
}

function syncCaptionUI() {
  var alphaBox = document.getElementById("caption-show-alphabet");
  var langBox = document.getElementById("caption-show-language");
  var alphaInput = document.getElementById("caption-alphabet-text");
  var langInput = document.getElementById("caption-language-text");
  if (alphaBox) alphaBox.checked = !!captionShowAlphabet;
  if (langBox) langBox.checked = !!captionShowLanguage;
  if (alphaInput && document.activeElement !== alphaInput) alphaInput.value = captionAlphabetText || "";
  if (langInput && document.activeElement !== langInput) langInput.value = captionLanguageText || "";
}

function exportPaged() { return !exportFlow() && exportLayoutMode === "paged"; }
function exportFollowingText() { var el = document.getElementById("export-flow-text"); return el ? el.value : exportFlowText; }
function exportBeforeText() { var el = document.getElementById("export-flow-before-text"); return el ? el.value : exportFlowBeforeText; }
// Entering continuation text opts LaTeX and Typst into flowing layout directly,
// so users do not have to find or change the layout selector first.
function exportFlow() { return exportLayoutMode === "flow" || !!String(exportFollowingText() || "").trim() || !!String(exportBeforeText() || "").trim(); }
function exportDiagramGapInches() { return exportDiagramGap; }
function exportCopyEnabled() { var el = document.getElementById("export-copy"); return el ? el.checked : true; }
function exportDownloadEnabled() { var el = document.getElementById("export-download"); return el ? el.checked : true; }
function exportPresentation() { var el = document.getElementById("export-presentation"); return !!(el && el.checked); }
function syncTaggedPageDescriptions() {
  var container = document.getElementById("export-latex-page-descriptions");
  var first = document.getElementById("export-latex-description");
  if (!container || !first) return;
  var columns = pageColumnCount();
  first.parentNode.firstChild.nodeValue = "Diagram description for editor page 1" +
    (columns === 2 ? ", left column" : "") + " (include the machine's overall meaning)";
  function addDescription(p, column) {
    var id = "export-latex-description-" + p + (column ? "-right" : "");
    if (document.getElementById(id)) return;
    var label = document.createElement("label");
    label.style.cssText = "display:flex;flex-direction:column;gap:4px;max-width:760px;";
    label.dataset.page = String(p);
    label.dataset.column = String(column);
    label.appendChild(document.createTextNode(""));
    var field = document.createElement("textarea");
    field.id = id;
    field.rows = 3;
    field.style.resize = "vertical";
    label.appendChild(field);
    var next = document.getElementById("export-latex-description-" + (p + 1));
    container.insertBefore(label, next ? next.parentNode : null);
  }
  for (var p = 0; p < pageCount; p++) {
    if (p) addDescription(p, 0);
    if (columns === 2) addDescription(p, 1);
  }
  for (var i = 0; i < container.children.length; i++) {
    var label = container.children[i];
    var page = Number(label.dataset.page), column = Number(label.dataset.column);
    label.firstChild.nodeValue = "Diagram description for editor page " + (page + 1) +
      (columns === 2 ? ", " + (column ? "right" : "left") + " column" : "");
    var hidden = page >= pageCount || (column && columns !== 2);
    label.hidden = hidden;
    label.style.display = hidden ? "none" : "flex";
  }
}
function exportLatexAccessibility() {
  var enabled = document.getElementById("export-latex-tagged");
  if (!enabled || !enabled.checked) return null;
  syncTaggedPageDescriptions();
  var descriptions = [document.getElementById("export-latex-description").value];
  for (var p = 1; p < pageCount; p++) {
    descriptions.push(document.getElementById("export-latex-description-" + p).value);
  }
  var result = {
    title: document.getElementById("export-latex-title").value,
    language: document.getElementById("export-latex-language").value,
    description: descriptions[0],
    pageDescriptions: descriptions,
  };
  if (pageColumnCount() === 2) {
    result.columnDescriptions = descriptions.map(function (description, page) {
      return [description, document.getElementById("export-latex-description-" + page + "-right").value];
    });
  }
  return result;
}

// true: full page-sized LaTeX document / Typst document.
// false: only the drawing code, ready to paste into your own file.
function exportStandalone() {
  var el = document.getElementById("export-standalone");
  return el ? el.checked : true;
}

function wireExportOptionsUI() {
  if (document.getElementById("export-options")) return;
  var row = document.createElement("div");
  row.id = "export-options";
  row.style.cssText = "margin:8px 0;font-size:0.9rem;display:flex;flex-direction:column;gap:8px;";
  var checksRow = document.createElement("div");
  checksRow.className = "export-checks";
  var checksTitle = document.createElement("strong");
  checksTitle.textContent = "Canvas & export options";
  checksRow.appendChild(checksTitle);
  var settingsRow = document.createElement("div");
  settingsRow.style.cssText = "display:flex;align-items:center;flex-wrap:wrap;gap:8px 18px;";
  var documentSettingsRow = document.createElement("div");
  documentSettingsRow.style.cssText = settingsRow.style.cssText;
  function settingsGroup(id, title, description, controls) {
    var group = document.createElement("details");
    group.id = id;
    group.open = true;
    group.style.cssText = "border:1px solid rgba(127,127,127,0.25);border-radius:4px;padding:6px 8px;";
    var summary = document.createElement("summary");
    summary.textContent = title;
    summary.style.cssText = "font-weight:600;cursor:pointer;";
    group.appendChild(summary);
    var help = document.createElement("div");
    help.textContent = description;
    help.style.cssText = "font-size:0.85rem;opacity:0.8;margin:4px 0 8px;";
    group.appendChild(help);
    group.appendChild(controls);
    return group;
  }
  var marginLabel = document.createElement("label");
  marginLabel.style.cssText = "display:inline-flex;align-items:center;gap:6px;cursor:pointer;margin-right:14px;";
  marginLabel.title = "Keep states inside the left and right margins. States and arrows may cross margins or page seams, but each page preview/export clips their visible parts to its printable area.";
  var marginBox = document.createElement("input");
  marginBox.type = "checkbox";
  marginBox.id = "page-constrain-margins";
  marginBox.checked = constrainToMargins;
  marginBox.addEventListener("change", function () { setConstrainToMargins(marginBox.checked, true); commitHistory(); });
  marginLabel.appendChild(marginBox);
  marginLabel.appendChild(document.createTextNode("Clip diagram to printable areas"));
  checksRow.appendChild(marginLabel);

  var curveLabel = document.createElement("label");
  curveLabel.style.cssText = "display:inline-flex;align-items:center;gap:6px;cursor:pointer;margin-right:14px;";
  curveLabel.title = "Show route handles for a selected arrow. Ctrl/Cmd+double-click the path to add one, or a visible handle to remove it.";
  var curveBox = document.createElement("input");
  curveBox.type = "checkbox";
  curveBox.id = "show-curve-handles";
  try { var showSaved = localStorage.getItem("fsm-show-curve-handles-v2"); showCurveHandles = showSaved === null || showSaved === "1"; } catch (e) { showCurveHandles = true; }
  curveBox.checked = showCurveHandles;
  curveBox.addEventListener("change", function () {
    showCurveHandles = curveBox.checked;
    try { localStorage.setItem("fsm-show-curve-handles-v2", showCurveHandles ? "1" : "0"); } catch (e) {}
    if (typeof draw === "function") draw();
  });
  curveLabel.appendChild(curveBox);
  curveLabel.appendChild(document.createTextNode("Show curve handles"));
  checksRow.appendChild(curveLabel);

  var exportCurveLabel = document.createElement("label");
  exportCurveLabel.style.cssText = "display:inline-flex;align-items:center;gap:6px;cursor:pointer;";
  exportCurveLabel.title = "Add the curve route handles to PNG, SVG, LaTeX, and Typst exports for inspection.";
  var exportCurveBox = document.createElement("input");
  exportCurveBox.type = "checkbox";
  exportCurveBox.id = "export-curve-handles";
  try { includeCurveHandlesInExports = localStorage.getItem("fsm-export-curve-handles") === "1"; } catch (e) { includeCurveHandlesInExports = false; }
  exportCurveBox.checked = includeCurveHandlesInExports;
  exportCurveBox.addEventListener("change", function () {
    includeCurveHandlesInExports = exportCurveBox.checked;
    try { localStorage.setItem("fsm-export-curve-handles", includeCurveHandlesInExports ? "1" : "0"); } catch (e) {}
    if (typeof draw === "function") draw();
  });
  exportCurveLabel.appendChild(exportCurveBox);
  exportCurveLabel.appendChild(document.createTextNode("Include curve handles in exports"));
  checksRow.appendChild(exportCurveLabel);

  [["export-copy", EXPORT_COPY_KEY, "Copy export", "Copy source text for SVG, LaTeX, and Typst; copy PNG/WebP as an image. Paper-page image exports copy the first page."],
    ["export-download", EXPORT_DOWNLOAD_KEY, "Download export", "Download the selected format. Paper-page PNG, SVG, and WebP exports create one file per page; choose One printable page / column for a single area."]].forEach(function (item) {
    var actionLabel = document.createElement("label");
    actionLabel.style.cssText = "display:inline-flex;align-items:center;gap:6px;cursor:pointer;";
    var actionBox = document.createElement("input");
    actionBox.type = "checkbox";
    actionBox.id = item[0];
    actionBox.title = item[3];
    try { var savedAction = localStorage.getItem(item[1]); actionBox.checked = savedAction === null || savedAction === "1"; }
    catch (e) { actionBox.checked = true; }
    actionBox.addEventListener("change", function () {
      try { localStorage.setItem(item[1], actionBox.checked ? "1" : "0"); } catch (e) {}
    });
    actionLabel.appendChild(actionBox);
    actionLabel.appendChild(document.createTextNode(item[2]));
    checksRow.appendChild(actionLabel);
  });
  var label = document.createElement("label");
  label.style.cssText = "display:inline-flex;align-items:center;gap:6px;cursor:pointer;";
  label.title = exportFlow()
    ? "Checked: export a complete LaTeX or Typst document. Unchecked: export source to insert into an existing document."
    : "Controls whether LaTeX includes its document preamble.";
  var box = document.createElement("input");
  box.type = "checkbox";
  box.id = "export-standalone";
  box.checked = true;
  try {
    var saved = localStorage.getItem(EXPORT_STANDALONE_KEY);
    if (saved !== null) box.checked = saved === "1";
  } catch (e) {}
  box.addEventListener("change", function () {
    try {
      localStorage.setItem(EXPORT_STANDALONE_KEY, box.checked ? "1" : "0");
    } catch (e) {}
  });
  label.appendChild(box);
  var standaloneCaption = document.createTextNode("Full document (LaTeX / Typst / Pandoc)");
  label.appendChild(standaloneCaption);
  label.title = "Include document settings in LaTeX, Typst, and Pandoc exports.";
  documentSettingsRow.appendChild(label);

  var layoutLabel = document.createElement("label");
  layoutLabel.style.cssText = "display:inline-flex;align-items:center;gap:6px;";
  layoutLabel.appendChild(document.createTextNode("Document layout"));
  var layout = document.createElement("select");
  layout.id = "export-layout";
  [["paged", "Paper pages (page size and selected margins)"], ["full", "Full diagram (all pages, including margins)"], ["flow", "Fit to content (FSM + text)"]].forEach(function (item) {
    var option = document.createElement("option"); option.value = item[0]; option.textContent = item[1]; layout.appendChild(option);
  });
  try { exportLayoutMode = localStorage.getItem(EXPORT_LAYOUT_KEY) || "paged"; } catch (e) { exportLayoutMode = "paged"; }
  if (["full", "flow"].indexOf(exportLayoutMode) < 0) exportLayoutMode = "paged";
  function syncFlowOptionState() {
    var flowActive = exportFlow();
    layout.value = flowActive ? "flow" : exportLayoutMode;
    label.title = flowActive
      ? "Checked: export a complete LaTeX, Typst, or Pandoc document. Unchecked: export content for an existing document."
      : "Include document settings in LaTeX, Typst, and Pandoc exports.";
  }
  layout.value = exportLayoutMode;
  syncFlowOptionState();
  layout.addEventListener("change", function () {
    exportLayoutMode = layout.value;
    try { localStorage.setItem(EXPORT_LAYOUT_KEY, exportLayoutMode); } catch (e) {}
    syncFlowOptionState();
  });
  layoutLabel.appendChild(layout);
  documentSettingsRow.appendChild(layoutLabel);

  var presentationLabel = document.createElement("label");
  presentationLabel.style.cssText = "display:inline-flex;align-items:center;gap:6px;cursor:pointer;";
  presentationLabel.title = "Export a complete Beamer (LaTeX) or Touying (Typst) document with one editor page per slide. Overrides document layout and standalone settings; surrounding text is not supported.";
  var presentationBox = document.createElement("input");
  presentationBox.type = "checkbox";
  presentationBox.id = "export-presentation";
  presentationLabel.appendChild(presentationBox);
  presentationLabel.appendChild(document.createTextNode("Presentation document (Beamer / Touying; one page per slide)"));
  documentSettingsRow.appendChild(presentationLabel);
  var presentationHelp = document.createElement("span");
  presentationHelp.style.cssText = "font-size:0.85rem;opacity:0.8;flex-basis:100%;";
  presentationHelp.textContent = "Presentation documents override document layout and standalone settings. Clear surrounding text first; Touying presentations currently require a one-column margin profile.";
  documentSettingsRow.appendChild(presentationHelp);

  var taggedLabel = document.createElement("label");
  taggedLabel.style.cssText = "display:inline-flex;align-items:center;gap:6px;cursor:pointer;";
  var taggedBox = document.createElement("input");
  taggedBox.type = "checkbox";
  taggedBox.id = "export-latex-tagged";
  taggedLabel.appendChild(taggedBox);
  taggedLabel.appendChild(document.createTextNode("Tagged LaTeX (PDF/UA-2)"));
  documentSettingsRow.appendChild(taggedLabel);
  var taggedFields = document.createElement("div");
  taggedFields.hidden = true;
  taggedFields.style.cssText = "width:100%;";
  var taggedHelp = document.createElement("div");
  taggedHelp.textContent = "LaTeX only: requires current LuaLaTeX and a full document. Describe each page and, for two-column layouts, each column, including transitions crossing boundaries. Two-column output clips to printable columns, puts diagrams on separate pages, and requires at least two LuaLaTeX runs. Validate the PDF and review accessibility manually.";
  taggedFields.appendChild(taggedHelp);
  [["export-latex-title", "Document title", "input", "Finite state machine"],
    ["export-latex-language", "Document language tag", "input", "en-US"],
    ["export-latex-description", "Diagram description for editor page 1 (include the machine's overall meaning)", "textarea", ""]]
    .forEach(function (item) {
      var fieldLabel = document.createElement("label");
      fieldLabel.style.cssText = "display:flex;flex-direction:column;gap:4px;max-width:760px;";
      fieldLabel.appendChild(document.createTextNode(item[1]));
      var field = document.createElement(item[2]);
      field.id = item[0];
      field.value = item[3];
      if (item[2] === "textarea") { field.rows = 3; field.style.resize = "vertical"; }
      fieldLabel.appendChild(field);
      taggedFields.appendChild(fieldLabel);
    });
  var taggedPages = document.createElement("div");
  taggedPages.id = "export-latex-page-descriptions";
  taggedFields.appendChild(taggedPages);
  taggedBox.addEventListener("change", function () {
    taggedFields.hidden = !taggedBox.checked;
    syncTaggedPageDescriptions();
  });
  documentSettingsRow.appendChild(taggedFields);
  syncTaggedPageDescriptions();

  var imageModeLabel = document.createElement("label");
  imageModeLabel.style.cssText = "display:inline-flex;align-items:center;gap:6px;";
  imageModeLabel.appendChild(document.createTextNode("Image layout"));
  var imageMode = document.createElement("select");
  imageMode.id = "export-image-mode";
  imageMode.title = "Controls image exports only. Document layout is set separately below.";
  [["pages", "Paper pages (one image per page)"], ["region", "One printable page / column"], ["full", "Full canvas (all margins and gutters)"], ["flow", "Fit to content (FSM + text)"]].forEach(function (item) {
    var option = document.createElement("option");
    option.value = item[0];
    option.textContent = item[1];
    imageMode.appendChild(option);
  });
  try {
    exportImageMode = localStorage.getItem("fsm-export-image-mode") || "pages";
    if (exportImageMode === "layout") exportImageMode = "pages";
  } catch (e) { exportImageMode = "pages"; }
  if (["pages", "region", "full", "flow"].indexOf(exportImageMode) < 0) exportImageMode = "pages";
  imageMode.value = exportImageMode;
  imageMode.addEventListener("change", function () {
    exportImageMode = imageMode.value;
    try { localStorage.setItem("fsm-export-image-mode", exportImageMode); } catch (e) {}
    syncImageExportUI();
  });
  imageModeLabel.appendChild(imageMode);
  settingsRow.appendChild(imageModeLabel);
  function imageTargetSelect(id, optionsKey) {
    var targetLabel = document.createElement("label");
    targetLabel.style.cssText = "display:inline-flex;align-items:center;gap:6px;";
    targetLabel.appendChild(document.createTextNode(optionsKey));
    var target = document.createElement("select");
    target.id = id;
    target.title = id === "export-image-page" ? "Choose the physical paper page to export." : "Choose a paper column, or the printable area for a one-column page.";
    targetLabel.appendChild(target);
    settingsRow.appendChild(targetLabel);
    return target;
  }
  var imagePage = imageTargetSelect("export-image-page", "Paper page");
  try { exportImagePage = Math.max(0, Number(localStorage.getItem("fsm-export-image-page")) || 0); } catch (e) { exportImagePage = 0; }
  imagePage.addEventListener("change", function () {
    exportImagePage = Number(imagePage.value) || 0;
    try { localStorage.setItem("fsm-export-image-page", String(exportImagePage)); } catch (e) {}
  });
  var imageColumn = imageTargetSelect("export-image-column", "Column");
  try { exportImageColumn = Math.max(0, Number(localStorage.getItem("fsm-export-image-column")) || 0); } catch (e) { exportImageColumn = 0; }
  imageColumn.addEventListener("change", function () {
    exportImageColumn = Number(imageColumn.value) || 0;
    try { localStorage.setItem("fsm-export-image-column", String(exportImageColumn)); } catch (e) {}
  });
  syncImageExportUI();
  var imageHelp = document.createElement("div");
  imageHelp.textContent = "Paper pages follow the canvas page size and printable-area clipping. One printable area crops to the selected page or column. Full canvas keeps all pages, margins, and gutters. Raster resolution applies to raster formats; ICO is fitted to 256×256 pixels.";
  imageHelp.style.cssText = "font-size:0.85rem;opacity:0.8;margin-top:4px;";
  var imageGroup = settingsGroup("image-export-settings", "Image exports",
    "Choose image output extent and resolution. These settings do not change LaTeX or Typst.", settingsRow);
  imageGroup.insertBefore(imageHelp, settingsRow);

  var beforeTextLabel = document.createElement("label");
  beforeTextLabel.style.cssText = "display:flex;flex-direction:column;gap:4px;width:100%;max-width:760px;";
  beforeTextLabel.appendChild(document.createTextNode("Text before the FSM (optional; plain text, blank lines start paragraphs)"));
  var beforeText = document.createElement("textarea");
  beforeText.id = "export-flow-before-text";
  beforeText.rows = 3;
  beforeText.placeholder = "For example: We now examine the machine below.";
  beforeText.style.cssText = "width:100%;resize:vertical;";
  try { exportFlowBeforeText = localStorage.getItem(EXPORT_FLOW_BEFORE_TEXT_KEY) || ""; } catch (e) { exportFlowBeforeText = ""; }
  beforeText.value = exportFlowBeforeText;
  beforeTextLabel.appendChild(beforeText);
  documentSettingsRow.appendChild(beforeTextLabel);

  var flowTextLabel = document.createElement("label");
  flowTextLabel.id = "export-flow-text-label";
  flowTextLabel.style.cssText = "display:flex;flex-direction:column;gap:4px;width:100%;max-width:760px;";
  flowTextLabel.appendChild(document.createTextNode("Text after the FSM (optional; plain text, blank lines start paragraphs)"));
  var flowText = document.createElement("textarea");
  flowText.id = "export-flow-text";
  flowText.rows = 4;
  flowText.placeholder = "For example: This machine accepts strings whose final three symbols are abb.";
  flowText.style.cssText = "width:100%;resize:vertical;";
  try { exportFlowText = localStorage.getItem(EXPORT_FLOW_TEXT_KEY) || ""; } catch (e) { exportFlowText = ""; }
  flowText.value = exportFlowText;
  syncFlowOptionState();
  beforeText.addEventListener("input", function () {
    exportFlowBeforeText = beforeText.value;
    try { localStorage.setItem(EXPORT_FLOW_BEFORE_TEXT_KEY, exportFlowBeforeText); } catch (e) {}
    syncFlowOptionState();
  });
  flowText.addEventListener("input", function () {
    exportFlowText = flowText.value;
    try { localStorage.setItem(EXPORT_FLOW_TEXT_KEY, exportFlowText); } catch (e) {}
    syncFlowOptionState();
  });
  flowTextLabel.appendChild(flowText);
  flowTextLabel.hidden = false;
  documentSettingsRow.appendChild(flowTextLabel);

  var gapLabel = document.createElement("label");
  gapLabel.style.cssText = "display:inline-flex;align-items:center;gap:6px;";
  gapLabel.appendChild(document.createTextNode("Gap between FSM and adjacent text (inches; bottom padding if both text boxes are blank)"));
  var gapInput = document.createElement("input");
  gapInput.id = "export-diagram-gap";
  gapInput.type = "number";
  gapInput.min = "0";
  gapInput.max = "4";
  gapInput.step = "0.05";
  try {
    var savedGap = localStorage.getItem(EXPORT_DIAGRAM_GAP_KEY);
    exportDiagramGap = savedGap === null ? 0.25 : Math.max(0, Math.min(4, Number(savedGap) || 0));
  } catch (e) { exportDiagramGap = 0.25; }
  gapInput.value = String(exportDiagramGap);
  gapInput.style.width = "5.5em";
  gapInput.addEventListener("input", function () {
    var value = Number(gapInput.value);
    if (!isFinite(value)) return;
    exportDiagramGap = Math.max(0, Math.min(4, value));
    try { localStorage.setItem(EXPORT_DIAGRAM_GAP_KEY, String(exportDiagramGap)); } catch (e) {}
  });
  gapLabel.appendChild(gapInput);
  documentSettingsRow.appendChild(gapLabel);

  var ppiLabel = document.createElement("label");
  ppiLabel.style.cssText = "display:inline-flex;align-items:center;gap:6px;";
  ppiLabel.appendChild(document.createTextNode("Raster resolution"));
  var ppi = document.createElement("select");
  ppi.id = "export-ppi";
  ppi.title = "Raster export resolution; ICO is fitted to 256×256 pixels.";
  [[96, "96 PPI (screen)"], [144, "144 PPI"], [300, "300 PPI (print)"], [600, "600 PPI"], ["custom", "Custom…"]].forEach(function (item) {
    var option = document.createElement("option"); option.value = item[0]; option.textContent = item[1]; ppi.appendChild(option);
  });
  var customPpi = document.createElement("input");
  customPpi.id = "export-ppi-custom";
  customPpi.type = "number";
  customPpi.min = "1";
  customPpi.max = "2400";
  customPpi.step = "1";
  customPpi.required = true;
  customPpi.title = "Custom raster export resolution, from 1 to 2400 pixels per inch";
  customPpi.style.width = "5em";
  customPpi.setAttribute("aria-label", "Custom PPI");
  var savedPpi = null, useCustomPpi = false;
  try {
    savedPpi = localStorage.getItem("fsm-export-ppi");
    exportPpiCustom = Math.max(1, Math.min(2400, Number(localStorage.getItem("fsm-export-ppi-custom")) || 300));
    if (savedPpi === "custom") { exportPpi = 300; useCustomPpi = true; }
    else {
      var parsedPpi = Number(savedPpi);
      if ([96, 144, 300, 600].indexOf(parsedPpi) >= 0) exportPpi = parsedPpi;
      else if (isFinite(parsedPpi) && parsedPpi > 0) { exportPpi = 300; exportPpiCustom = Math.max(1, Math.min(2400, parsedPpi)); useCustomPpi = true; }
      else exportPpi = 300;
    }
  } catch (e) { exportPpi = 300; exportPpiCustom = 300; }
  customPpi.value = String(exportPpiCustom);
  ppi.value = useCustomPpi ? "custom" : String(exportPpi);
  customPpi.hidden = ppi.value !== "custom";
  var ppiUnit = document.createElement("span");
  ppiUnit.textContent = "PPI";
  ppiUnit.hidden = ppi.value !== "custom";
  ppi.addEventListener("change", function () {
    customPpi.hidden = ppi.value !== "custom";
    ppiUnit.hidden = ppi.value !== "custom";
    if (ppi.value !== "custom") exportPpi = Number(ppi.value);
    try { localStorage.setItem("fsm-export-ppi", ppi.value); } catch (e) {}
  });
  customPpi.addEventListener("input", function () {
    var value = Number(customPpi.value);
    if (!isFinite(value) || value <= 0) return;
    exportPpiCustom = Math.max(1, Math.min(2400, value));
    try {
      localStorage.setItem("fsm-export-ppi-custom", String(exportPpiCustom));
      localStorage.setItem("fsm-export-ppi", "custom");
    } catch (e) {}
  });
  ppiLabel.appendChild(ppi);
  ppiLabel.appendChild(customPpi);
  ppiLabel.appendChild(ppiUnit);
  settingsRow.appendChild(ppiLabel);

  var documentHelp = document.createElement("div");
  documentHelp.textContent = "Pandoc full documents use page size, margins, columns and gap for LaTeX and Typst (Typst: portrait Letter/A4 only). Paper pages with clipping use per-page/column areas; image Markdown also requires the Paper pages image area. Shared margins may expand to fit local overrides. Surrounding text selects Fit to content, not paged clipping. Presentation and tagged PDF settings do not apply to Pandoc. Machine/source exports do not use paper layouts.";
  documentHelp.style.cssText = "font-size:0.85rem;opacity:0.8;margin-top:4px;";
  var documentGroup = settingsGroup("document-export-settings", "Document exports · LaTeX / Typst / Pandoc",
    "Set the paper layout, standalone/snippet output, and optional surrounding text.", documentSettingsRow);
  documentGroup.insertBefore(documentHelp, documentSettingsRow);

  row.appendChild(checksRow);
  row.appendChild(imageGroup);
  row.appendChild(documentGroup);

  var captionRow = document.createElement("div");
  captionRow.style.cssText = "display:flex;align-items:center;flex-wrap:wrap;gap:8px 14px;padding-top:4px;border-top:1px solid rgba(127,127,127,0.2);";
  var alphaCapLabel = document.createElement("label");
  alphaCapLabel.style.cssText = "display:inline-flex;align-items:center;gap:6px;cursor:pointer;";
  alphaCapLabel.title = "Display the machine alphabet (Σ) as a draggable caption on the canvas and include it in PNG, SVG, LaTeX, Typst, and DOT exports.";
  var alphaCapBox = document.createElement("input");
  alphaCapBox.type = "checkbox";
  alphaCapBox.id = "caption-show-alphabet";
  alphaCapBox.checked = !!captionShowAlphabet;
  alphaCapBox.addEventListener("change", function () {
    captionShowAlphabet = alphaCapBox.checked;
    if (typeof draw === "function") draw();
    if (typeof commitHistory === "function") commitHistory();
  });
  alphaCapLabel.appendChild(alphaCapBox);
  alphaCapLabel.appendChild(document.createTextNode("Show alphabet caption (draggable)"));
  captionRow.appendChild(alphaCapLabel);

  var alphaCapInput = document.createElement("input");
  alphaCapInput.type = "text";
  alphaCapInput.id = "caption-alphabet-text";
  alphaCapInput.title = "Edit the alphabet caption; leave blank to generate Σ: {...} from the machine alphabet.";
  alphaCapInput.placeholder = "Auto: Σ: {a, b}";
  alphaCapInput.value = captionAlphabetText || "";
  alphaCapInput.style.cssText = "min-width:150px;max-width:260px;flex:1;";
  alphaCapInput.addEventListener("input", function () {
    captionAlphabetText = alphaCapInput.value;
    if (typeof draw === "function") draw();
    if (typeof commitHistoryDebounced === "function") commitHistoryDebounced();
  });
  captionRow.appendChild(alphaCapInput);

  var langCapLabel = document.createElement("label");
  langCapLabel.style.cssText = "display:inline-flex;align-items:center;gap:6px;cursor:pointer;";
  langCapLabel.title = "Display a language / regex caption on the canvas and include it in PNG, SVG, LaTeX, Typst, and DOT exports.";
  var langCapBox = document.createElement("input");
  langCapBox.type = "checkbox";
  langCapBox.id = "caption-show-language";
  langCapBox.checked = !!captionShowLanguage;
  langCapBox.addEventListener("change", function () {
    captionShowLanguage = langCapBox.checked;
    if (captionShowLanguage && !String(captionLanguageText || "").trim()) langCapInput.focus();
    if (typeof draw === "function") draw();
    if (typeof commitHistory === "function") commitHistory();
  });
  langCapLabel.appendChild(langCapBox);
  langCapLabel.appendChild(document.createTextNode("Show language / regex caption"));
  captionRow.appendChild(langCapLabel);

  var langCapInput = document.createElement("input");
  langCapInput.type = "text";
  langCapInput.id = "caption-language-text";
  langCapInput.placeholder = "e.g. (cl|n|s)?e(ve|a)r";
  langCapInput.title = "Edit the language or regex caption. It uses the state text font and size.";
  langCapInput.value = captionLanguageText || "";
  langCapInput.style.cssText = "min-width:180px;max-width:320px;flex:1;";
  langCapInput.addEventListener("input", function () {
    captionLanguageText = langCapInput.value;
    if (typeof draw === "function") draw();
    if (typeof commitHistoryDebounced === "function") commitHistoryDebounced();
  });
  captionRow.appendChild(langCapInput);

  var captionStyleHint = document.createElement("span");
  captionStyleHint.textContent = "Caption font and size follow State text";
  captionStyleHint.style.opacity = "0.7";
  captionRow.appendChild(captionStyleHint);

  var resetCapBtn = document.createElement("button");
  resetCapBtn.type = "button";
  resetCapBtn.textContent = "Reset caption position";
  resetCapBtn.onclick = function () {
    captionX = null;
    captionY = null;
    captionAlphabetX = captionAlphabetY = captionLanguageX = captionLanguageY = null;
    if (typeof draw === "function") draw();
    if (typeof commitHistory === "function") commitHistory();
  };
  captionRow.appendChild(resetCapBtn);
  row.appendChild(captionRow);

  var host = document.getElementById("export-formats");
  if (host && host.parentNode) host.parentNode.appendChild(row);
  else canvas.parentNode.appendChild(row);
}
