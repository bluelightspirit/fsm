// Page-sized canvas at 96 px per inch, growing downward one page at a time.
// State x positions stay within the outer page margins. Y remains continuous
// across pages; rendering clips states and transitions to printable columns.

var PX_PER_INCH = 96;
var PAGE_MARGIN_PRESETS = {
  ieee: { label: "IEEE conference (1 column)", top: 0.75, bottom: 1, left: 0.625, right: 0.625 },
  ieee2: { label: "IEEE conference (2 columns)", top: 0.75, bottom: 1, left: 0.625, right: 0.625 },
  chicago: { label: "Chicago", top: 1, bottom: 1, left: 1, right: 1 },
  mla: { label: "MLA", top: 1, bottom: 1, left: 1, right: 1 },
  apa: { label: "APA", top: 1, bottom: 1, left: 1, right: 1 },
  custom: { label: "Custom", top: 1, bottom: 1, left: 1, right: 1 },
  custom2: { label: "Custom (2 columns)", top: 1, bottom: 1, left: 1, right: 1 },
};
function marginPresetValues(key, sizeKey) {
  if ((key === "ieee" || key === "ieee2") && (sizeKey || pageSizeKey) === "a4") return { top: 0.75, bottom: 1.69, left: 0.51, right: 0.51 };
  var p = PAGE_MARGIN_PRESETS[key] || PAGE_MARGIN_PRESETS.apa;
  return { top: p.top, bottom: p.bottom, left: p.left, right: p.right };
}
function pageColumnCount(profile) {
  profile = profile || pageMargins.preset;
  return profile === "ieee2" || profile === "custom2" ? 2 : 1;
}
function suggestedPageMarginMode() {
  return pageColumnCount() === 2 ? "perPage" : "edges";
}
function marginControlCount() {
  return pageCount * pageColumnCount();
}
function pageColumnGapInches(profile) {
  profile = profile || pageMargins.preset;
  return profile === "ieee2" ? 0.25 : (profile === "custom2" ? pageColumnGap : 0);
}
function inferMarginPreset(margins, sizeKey) {
  if (margins && PAGE_MARGIN_PRESETS[margins.preset]) return margins.preset;
  var keys = ["ieee", "ieee2", "chicago", "mla", "apa", "custom", "custom2"];
  var matches = [];
  keys.forEach(function (key) {
    var expected = marginPresetValues(key, sizeKey);
    if (["top", "bottom", "left", "right"].every(function (side) {
      var value = Number(margins && margins[side]);
      return isFinite(value) && Math.abs(value - expected[side]) < 0.001;
    })) matches.push(key);
  });
  // IEEE is the only preset with distinctive values. Equal one-inch presets
  // cannot be identified from older exports that omitted their preset key.
  return matches.length === 1 ? matches[0] : "apa";
}
var pageMargins = { preset: "apa", top: 1, bottom: 1, left: 1, right: 1 };
var pageColumnGap = 0.25;
var constrainToMargins = true; // serialized as before; now locks state and label editing to the printable area
var showCurveHandles = true;
var includeCurveHandlesInExports = false;
var MAX_PAGES = 20;
var PAGE_SIZES = { letter: { label: "US Letter", w: 8.5, h: 11 }, a4: { label: "A4", w: 210 / 25.4, h: 297 / 25.4 } };
var pageSizeKey = "letter";
var pageCount = 1;
var __pagesLast = "";

function pageWidthPx() {
  return Math.round(PAGE_SIZES[pageSizeKey].w * PX_PER_INCH);
}
function editorPixelRatio() { return Math.max(1, Number(window.devicePixelRatio) || 1); }

function pageHeightPx() {
  return Math.round(PAGE_SIZES[pageSizeKey].h * PX_PER_INCH);
}

// ---- per-page margins ------------------------------------------------------------------------
// "all":     every page uses pageMargins (the preset or the custom values) - the original behaviour.
// "edges":   like "all", but the FIRST page's top and the LAST page's bottom can be set separately,
//            to leave room for text before and after the diagram. With one page both apply to it.
// "perPage": every page has its own four margins; pages without an entry use pageMargins.
var MARGIN_MODES = ["all", "edges", "perPage"];
var pageMarginMode = suggestedPageMarginMode();
var pageMarginEdges = { firstTop: null, lastBottom: null };   // inches, or null = use pageMargins
var pageMarginPages = [];                                      // pageMarginPages[p] = {top,bottom,left,right} or null

function clampMarginInches(value, fallback) {
  var v = Number(value);
  return value != null && value !== "" && isFinite(v) ? Math.max(0, Math.min(4, v)) : fallback;
}

function pageDimensionInches(side) {
  return side === "left" || side === "right" ? PAGE_SIZES[pageSizeKey].w : PAGE_SIZES[pageSizeKey].h;
}

function perColumnBoxDimensions() {
  var paper = PAGE_SIZES[pageSizeKey];
  var width = paper.w;
  if (pageColumnCount() === 2) {
    width = Math.max(0, (paper.w - pageMargins.left - pageMargins.right - pageColumnGapInches()) / 2);
  }
  return { width: width, height: paper.h };
}

function perPageMarginPairCapacity(side) {
  var paperWidth = PAGE_SIZES[pageSizeKey].w;
  if (side !== "left" && side !== "right") return PAGE_SIZES[pageSizeKey].h;
  if (pageColumnCount() !== 2) return paperWidth;
  var box = perColumnBoxDimensions();
  return Math.min(paperWidth, box.width + pageMargins.left + pageMargins.right);
}

function clampPerPageMargins(margins, fallback) {
  fallback = fallback || pageMargins;
  var result = {
    top: clampPageMargin(margins.top, "top", fallback.top),
    bottom: clampPageMargin(margins.bottom, "bottom", fallback.bottom),
    left: clampPageMargin(margins.left, "left", fallback.left),
    right: clampPageMargin(margins.right, "right", fallback.right),
  };
  result.top = Math.min(result.top, Math.max(0, PAGE_SIZES[pageSizeKey].h - result.bottom));
  result.bottom = Math.min(result.bottom, Math.max(0, PAGE_SIZES[pageSizeKey].h - result.top));
  var width = perPageMarginPairCapacity("left");
  result.left = Math.min(result.left, width);
  result.right = Math.min(result.right, Math.max(0, width - result.left));
  return result;
}

function perPageMarginLimits(margins) {
  var width = perPageMarginPairCapacity("left");
  var height = PAGE_SIZES[pageSizeKey].h;
  return {
    top: Math.max(0, height - margins.bottom),
    bottom: Math.max(0, height - margins.top),
    left: Math.max(0, width - margins.right),
    right: Math.max(0, width - margins.left),
  };
}

function clampPageMargin(value, side, fallback) {
  var v = Number(value);
  return value != null && value !== "" && isFinite(v)
    ? Math.max(0, Math.min(pageDimensionInches(side), v))
    : fallback;
}

function marginsForPage(p, totalPages) {
  var count = typeof totalPages === "number" && totalPages > 0 ? totalPages : pageCount;
  p = Math.max(0, Math.min(count - 1, Math.round(Number(p)) || 0));
  if (pageColumnCount() === 2) {
    return { top: pageMargins.top, bottom: pageMargins.bottom, left: pageMargins.left, right: pageMargins.right };
  }
  return marginsForColumn(p, 0, count);
}

function marginsForColumn(p, column, totalPages) {
  var count = typeof totalPages === "number" && totalPages > 0 ? totalPages : pageCount;
  p = Math.max(0, Math.min(count - 1, Math.round(Number(p)) || 0));
  column = pageColumnCount() === 2 && column === 1 ? 1 : 0;
  var index = p * pageColumnCount() + column;
  var last = count * pageColumnCount() - 1;
  var m = { top: pageMargins.top, bottom: pageMargins.bottom, left: pageMargins.left, right: pageMargins.right };
  if (pageMarginMode === "edges") {
    if (index === 0 && pageMarginEdges.firstTop != null) m.top = pageMarginEdges.firstTop;
    if (index === last && pageMarginEdges.lastBottom != null) m.bottom = pageMarginEdges.lastBottom;
  } else if (pageMarginMode === "perPage") {
    var own = pageMarginPages[index];
    if (own) { m.top = own.top; m.bottom = own.bottom; m.left = own.left; m.right = own.right; }
  }
  return m;
}

function allPageMargins(totalPages) {
  var count = typeof totalPages === "number" && totalPages > 0 ? totalPages : pageCount;
  var out = [];
  for (var p = 0; p < count; p++) out.push(marginsForPage(p, count));
  return out;
}

function allColumnMargins(totalPages) {
  var count = typeof totalPages === "number" && totalPages > 0 ? totalPages : pageCount;
  var out = [];
  for (var p = 0; p < count; p++) {
    out.push([marginsForColumn(p, 0, count), marginsForColumn(p, 1, count)]);
  }
  return out;
}

// Exporters accept either one margins object or an object carrying a per-page list in .pages.
function marginsAt(margins, p) {
  if (margins && margins.pages && margins.pages.length) {
    return margins.pages[Math.max(0, Math.min(margins.pages.length - 1, Math.round(Number(p)) || 0))];
  }
  return margins;
}

function pageIndexForY(y) {
  return Math.max(0, Math.min(Math.max(1, pageCount) - 1, Math.floor(y / pageHeightPx())));
}

function afterMarginChange(redraw) {
  if (constrainToMargins && typeof nodes !== "undefined") nodes.forEach(function (node) { constrainNodeToMargins(node); });
  __pagesLast = "";
  syncPagesUI();
  if (redraw && typeof draw === "function") draw();
}

function setPageMarginMode(mode, redraw) {
  pageMarginMode = MARGIN_MODES.indexOf(mode) >= 0 ? mode : suggestedPageMarginMode();
  afterMarginChange(redraw);
}

function setPageMarginEdges(edges, redraw) {
  edges = edges || {};
  pageMarginEdges = {
    firstTop: edges.firstTop == null || edges.firstTop === "" ? null : clampPageMargin(edges.firstTop, "top", null),
    lastBottom: edges.lastBottom == null || edges.lastBottom === "" ? null : clampPageMargin(edges.lastBottom, "bottom", null),
  };
  afterMarginChange(redraw);
}

// margins == null puts that page back on the base margins.
function setPageMarginPage(p, margins, redraw) {
  p = Math.max(0, Math.min(MAX_PAGES * 2 - 1, Math.round(Number(p)) || 0));
  if (margins == null) {
    pageMarginPages[p] = null;
  } else {
    pageMarginPages[p] = clampPerPageMargins(margins, pageMargins);
  }
  afterMarginChange(redraw);
}

// Choosing a preset means "use this everywhere", so it clears every override.
function clearPageMarginOverrides() {
  pageMarginEdges = { firstTop: null, lastBottom: null };
  pageMarginPages = [];
}

function pageMarginSettingsForSave() {
  return {
    mode: pageMarginMode,
    columnGap: pageColumnGap,
    edges: { firstTop: pageMarginEdges.firstTop, lastBottom: pageMarginEdges.lastBottom },
    pages: pageMarginPages.map(function (m) { return m ? { top: m.top, bottom: m.bottom, left: m.left, right: m.right } : null; }),
  };
}

// Tolerant on purpose: files saved before this feature simply have none of these fields.
function restorePageMarginSettings(data) {
  data = data || {};
  pageColumnGap = clampMarginInches(data.columnGap, 0.25);
  pageMarginMode = MARGIN_MODES.indexOf(data.mode) >= 0 ? data.mode : suggestedPageMarginMode();
  var e = data.edges || {};
  pageMarginEdges = {
    firstTop: e.firstTop == null ? null : clampPageMargin(e.firstTop, "top", null),
    lastBottom: e.lastBottom == null ? null : clampPageMargin(e.lastBottom, "bottom", null),
  };
  pageMarginPages = [];
  (Array.isArray(data.pages) ? data.pages : []).slice(0, MAX_PAGES * 2).forEach(function (m, i) {
    pageMarginPages[i] = m && typeof m === "object" ? clampPerPageMargins(m, pageMargins) : null;
  });
}

function setPageMargins(margins, redraw) {
  var next = margins || {};
  var preset = inferMarginPreset(next, pageSizeKey);
  var presetValues = marginPresetValues(preset, pageSizeKey);
  pageMargins = { preset: preset };
  ["top", "bottom", "left", "right"].forEach(function (side) {
    pageMargins[side] = clampPageMargin(next[side], side, presetValues[side]);
  });
  pageMarginPages.forEach(function (m, i) {
    if (m) pageMarginPages[i] = clampPerPageMargins(m, pageMargins);
  });
  if (constrainToMargins && typeof nodes !== "undefined") nodes.forEach(function (node) { constrainNodeToMargins(node); });
  syncPagesUI();
  if (redraw && typeof draw === "function") draw();
}

function setPageSize(key, redraw) {
  pageSizeKey = PAGE_SIZES[key] ? key : "letter";
  if (pageMargins.preset !== "custom" && pageMargins.preset !== "custom2") {
    var preset = marginPresetValues(pageMargins.preset, pageSizeKey);
    setPageMargins({ preset: pageMargins.preset, top: preset.top, bottom: preset.bottom, left: preset.left, right: preset.right }, false);
  } else {
    setPageMargins({ preset: pageMargins.preset, top: pageMargins.top, bottom: pageMargins.bottom, left: pageMargins.left, right: pageMargins.right }, false);
    pageMarginEdges.firstTop = clampPageMargin(pageMarginEdges.firstTop, "top", null);
    pageMarginEdges.lastBottom = clampPageMargin(pageMarginEdges.lastBottom, "bottom", null);
  }
  setPageCount(pageCount);
  if (constrainToMargins && typeof nodes !== "undefined") nodes.forEach(function (node) { constrainNodeToMargins(node); });
  var input = document.getElementById("page-size");
  if (input) input.value = pageSizeKey;
  if (redraw && typeof draw === "function") draw();
}

// The plain fields are the effective outer margins. .base preserves the selected
// profile margins so two-column exports can keep edge/per-column overrides local.
function pageMarginsForExport() {
  var first = pageColumnCount() === 2 ? pageMargins : marginsForColumn(0, 0);
  var last = pageColumnCount() === 2 ? pageMargins : marginsForColumn(pageCount - 1, 0);
  return { preset: pageMargins.preset, mode: pageMarginMode,
           top: first.top, bottom: last.bottom, left: first.left, right: last.right,
           base: { top: pageMargins.top, bottom: pageMargins.bottom, left: pageMargins.left, right: pageMargins.right },
           columns: pageColumnCount(), columnGap: pageColumnGapInches(),
           pages: allPageMargins(), columnPages: pageColumnCount() === 2 ? allColumnMargins() : null };
}

function printableColumnRects(page, margins) {
  var base = margins && margins.base ? margins.base : pageMargins;
  if (pageColumnCount() !== 2) {
    var pageMargin = marginsForColumn(page, 0);
    var left = pageMargin.left * PX_PER_INCH;
    var right = pageWidthPx() - pageMargin.right * PX_PER_INCH;
    var top = page * pageHeightPx() + pageMargin.top * PX_PER_INCH;
    var height = Math.max(0, pageHeightPx() - (pageMargin.top + pageMargin.bottom) * PX_PER_INCH);
    return [{ x: left, y: top, width: Math.max(0, right - left), height: height }];
  }
  var left = base.left * PX_PER_INCH;
  var right = pageWidthPx() - base.right * PX_PER_INCH;
  var gutter = Math.min(pageColumnGapInches() * PX_PER_INCH, Math.max(0, right - left));
  var columnWidth = Math.max(0, (right - left - gutter) / 2);
  var columnMargins = margins && margins.columnPages && margins.columnPages[page]
    ? margins.columnPages[page]
    : [marginsForColumn(page, 0), marginsForColumn(page, 1)];
  function rect(column) {
    var cm = columnMargins[column];
    return {
      x: left + column * (columnWidth + gutter) + (cm.left - base.left) * PX_PER_INCH,
      y: page * pageHeightPx() + cm.top * PX_PER_INCH,
      width: Math.max(0, columnWidth - ((cm.left - base.left) + (cm.right - base.right)) * PX_PER_INCH),
      height: Math.max(0, pageHeightPx() - (cm.top + cm.bottom) * PX_PER_INCH),
    };
  }
  return [
    rect(0),
    rect(1),
  ];
}

function pageColumnRectsForExport(page, margins) {
  return printableColumnRects(page, margins || pageMarginsForExport());
}

function nodeColumnCopies(node, page, margins) {
  if (!constrainToMargins || pageColumnCount() !== 2) return [{ x: node.x, columnIndex: null }];
  var columns = printableColumnRects(page, margins);
  if (columns.length !== 2) return [{ x: node.x, columnIndex: null }];
  var leftEdge = columns[0].x + columns[0].width;
  var rightEdge = columns[1].x;
  var gap = rightEdge - leftEdge;
  if (gap <= 0) return [{ x: node.x, columnIndex: null }];
  var textWidth = 0;
  if (typeof canvas !== "undefined" && canvas && typeof labelSegments === "function") {
    textWidth = richTextWidth(canvas.getContext("2d"), labelSegments(node.text || "", node.labelMode), styleStateFontSize);
  }
  var reach = Math.max(nodeRadius, textWidth / 2) + 2;
  if (node.x >= leftEdge && node.x <= rightEdge) {
    return [{ x: leftEdge, columnIndex: 0 }, { x: rightEdge, columnIndex: 1 }];
  }
  if (node.x < leftEdge && leftEdge - node.x <= reach) {
    return [{ x: node.x, columnIndex: 0 }, { x: node.x + gap, columnIndex: 1 }];
  }
  if (node.x > rightEdge && node.x - rightEdge <= reach) {
    return [{ x: node.x - gap, columnIndex: 0 }, { x: node.x, columnIndex: 1 }];
  }
  return [{ x: node.x, columnIndex: node.x > rightEdge ? 1 : 0 }];
}

function nodeColumnCenters(node, page, margins) {
  return nodeColumnCopies(node, page, margins).map(function (copy) { return copy.x; });
}

// The base margins only (what the preset / custom fields hold), for saving.
function pageBaseMarginsForSave() {
  return { preset: pageMargins.preset, top: pageMargins.top, bottom: pageMargins.bottom, left: pageMargins.left, right: pageMargins.right };
}

function pageFitLayout(margins) {
  var width = pageWidthPx(), height = pageHeightPx();
  var innerW = width - (margins.left + margins.right) * PX_PER_INCH;
  var innerH = height - (margins.top + margins.bottom) * PX_PER_INCH;
  var safe = Math.max(nodeRadius + styleLinkFontSize + styleArrowSize, styleStateFontSize * 3);
  safe = Math.min(safe, Math.max(0, Math.min(innerW, innerH) / 2 - 2));
  var scale = Math.max(0.01, Math.min((innerW - safe * 2) / width, (innerH - safe * 2) / height));
  return {
    scale: scale,
    x: margins.left + (innerW - width * scale) / (2 * PX_PER_INCH),
    y: margins.top + (innerH - height * scale) / (2 * PX_PER_INCH),
  };
}

function setConstrainToMargins(value, redraw) {
  constrainToMargins = !!value;
  if (constrainToMargins && typeof nodes !== "undefined") nodes.forEach(function (node) { constrainNodeToMargins(node); });
  var input = document.getElementById("page-constrain-margins");
  if (input) input.checked = constrainToMargins;
  __pagesLast = "";
  syncPagesUI();
  if (redraw && typeof draw === "function") draw();
}

function setPageColumnGapInches(value, redraw) {
  pageColumnGap = clampMarginInches(value, pageColumnGap);
  pageMarginPages.forEach(function (m, i) {
    if (m) pageMarginPages[i] = clampPerPageMargins(m, pageMargins);
  });
  __pagesLast = "";
  syncPagesUI();
  if (redraw && typeof draw === "function") draw();
}

function clampToPrintable(x, y, insetX, insetY) {
  insetX = Math.max(0, Number(insetX) || 0);
  insetY = Math.max(0, Number(insetY == null ? insetX : insetY) || 0);
  var h = pageHeightPx();
  var p = 0, bestDistance = Infinity, bestY = y;
  for (var candidate = 0; candidate < pageCount; candidate++) {
    var cm = marginsForPage(candidate);
    var candidateMin = candidate * h + cm.top * PX_PER_INCH + insetY;
    var candidateMax = (candidate + 1) * h - cm.bottom * PX_PER_INCH - insetY;
    if (candidateMax < candidateMin) candidateMin = candidateMax = candidate * h + h / 2;
    var candidateY = Math.max(candidateMin, Math.min(candidateMax, y));
    var distance = Math.abs(candidateY - y);
    if (distance < bestDistance) { bestDistance = distance; p = candidate; bestY = candidateY; }
  }
  var pm = marginsForPage(p);
  var minX = pm.left * PX_PER_INCH + insetX;
  var maxX = pageWidthPx() - pm.right * PX_PER_INCH - insetX;
  var minY = p * h + pm.top * PX_PER_INCH + insetY;
  var maxY = (p + 1) * h - pm.bottom * PX_PER_INCH - insetY;
  if (maxX < minX) minX = maxX = w / 2;
  if (maxY < minY) minY = maxY = p * h + h / 2;
  return { x: Math.max(minX, Math.min(maxX, x)), y: bestY, page: p };
}

function constrainNodeToMargins(node) {
  if (!constrainToMargins || !node) return;
  var textWidth = 0;
  if (canvas && typeof labelSegments === "function") {
    textWidth = richTextWidth(canvas.getContext("2d"), labelSegments(node.text || "", node.labelMode), styleStateFontSize);
  }
  var insetX = Math.max(nodeRadius, textWidth / 2) + 2;
  var insetY = Math.max(nodeRadius, styleStateFontSize * 0.75) + 2;
  var pm = marginsForPage(pageIndexForY(node.y));       // left/right come from the page the state sits on
  var minX = pm.left * PX_PER_INCH + insetX;
  var maxX = pageWidthPx() - pm.right * PX_PER_INCH - insetX;
  if (maxX < minX) minX = maxX = w / 2;
  node.x = Math.max(minX, Math.min(maxX, node.x));
  // Keep the first page's top boundary, but let states cross every lower
  // page seam. Rendering projects the crossing fragment into the next page.
  node.y = Math.max(marginsForPage(0).top * PX_PER_INCH + insetY, node.y);
}

function clampNodePosition(x, y) {
  var node = { x: x, y: y };
  constrainNodeToMargins(node);
  return { x: node.x, y: node.y };
}

function lowestContentY() {
  var y = 0;
  for (var i = 0; i < nodes.length; i++) y = Math.max(y, nodes[i].y + nodeRadius);
  return y;
}

function setPageCount(n) {
  n = Math.round(n);
  if (!(n >= 1)) n = 1;
  if (n > MAX_PAGES) n = MAX_PAGES;
  pageCount = n;
  if (typeof canvas !== "undefined" && canvas) {
    var w = pageWidthPx();
    var h = pageHeightPx() * n;
    var ratio = editorPixelRatio();
    if (canvas.width !== Math.round(w * ratio)) canvas.width = Math.round(w * ratio);
    if (canvas.height !== Math.round(h * ratio)) canvas.height = Math.round(h * ratio);
    canvas.style.width = "100%";
    canvas.style.maxWidth = w + "px";
    canvas.style.height = "auto";
  }
  __pagesLast = "";
  syncPagesUI();
}

// Drawn behind the diagram, on screen only (exports call drawUsing directly).
function drawPageGuides(c) {
  var fg = getDrawColors().fg;
  var w = pageWidthPx();
  var h = pageHeightPx();
  c.save();
  if (c.canvas === canvas && typeof c.scale === "function") c.scale(editorPixelRatio(), editorPixelRatio());
  c.globalCompositeOperation = "destination-over";
  c.strokeStyle = fg;
  c.fillStyle = fg;
  c.lineWidth = 1;
  for (var p = 0; p < pageCount; p++) {
    var top = p * h;
    var pm = marginsForPage(p);
    c.globalAlpha = 0.35;
    c.setLineDash([]);
    c.strokeRect(0.5, top + 0.5, w - 1, h - 1);
    c.globalAlpha = 0.18;
    c.setLineDash([6, 6]);
    printableColumnRects(p, pm).forEach(function (rect) {
      c.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.width, rect.height);
    });
    c.globalAlpha = 0.45;
    c.setLineDash([]);
    c.font = "12px sans-serif";
    c.fillText("Page " + (p + 1), 8, top + 16);
  }
  c.restore();
}

function addPage() {
  if (pageCount >= MAX_PAGES) return;
  flushHistory();
  setPageCount(pageCount + 1);
  draw();
  commitHistory();
}

function removeLastPage() {
  if (pageCount <= 1 || lowestContentY() > (pageCount - 1) * pageHeightPx()) return;
  flushHistory();
  setPageCount(pageCount - 1);
  draw();
  commitHistory();
}

function syncPagesUI() {
  if (typeof syncImageExportUI === "function") syncImageExportUI();
  var info = document.getElementById("pages-info");
  var add = document.getElementById("pages-add");
  var remove = document.getElementById("pages-remove");
  if (!info || !add || !remove) return;
  var canRemove = pageCount > 1 && lowestContentY() <= (pageCount - 1) * pageHeightPx();
  var key = pageCount + "|" + canRemove + "|" + JSON.stringify(pageMargins) + "|" + constrainToMargins + "|" + pageSizeKey;
  if (key === __pagesLast) return;
  __pagesLast = key;
  var size = PAGE_SIZES[pageSizeKey];
  info.textContent =
    pageCount + (pageCount === 1 ? " page" : " pages") + " \u00b7 " + size.label + " " +
    size.w.toFixed(2) + "\u00d7" + size.h.toFixed(2) + " in \u00b7 " + PAGE_MARGIN_PRESETS[pageMargins.preset].label +
    " margins (T " + pageMargins.top + ' in, B ' + pageMargins.bottom + ' in, L ' + pageMargins.left + ' in, R ' + pageMargins.right + " in)" +
    (pageColumnCount() === 2 ? " \u00b7 each paper page has left and right columns" : "") + marginModeSummary();
  remove.disabled = !canRemove;
  remove.title = canRemove || pageCount === 1 ? "" : "Move everything off the last page first";
  add.disabled = pageCount >= MAX_PAGES;
  var presetInput = document.getElementById("page-margin-preset");
  if (presetInput) presetInput.value = pageMargins.preset;
  var columnGapInput = document.getElementById("page-column-gap");
  if (columnGapInput && document.activeElement !== columnGapInput) columnGapInput.value = String(pageColumnGap);
  var columnGapLabel = document.getElementById("page-column-gap-label");
  if (columnGapLabel) columnGapLabel.hidden = pageMargins.preset !== "custom2";
  var constrainInput = document.getElementById("page-constrain-margins");
  if (constrainInput) constrainInput.checked = constrainToMargins;
  ["top", "bottom", "left", "right"].forEach(function (side) {
    var input = document.getElementById("page-margin-" + side);
    if (input) {
      input.max = String(pageDimensionInches(side));
      if (document.activeElement !== input) input.value = pageMargins[side];
    }
  });
  syncMarginModeUI();
}

// ---- margin-mode controls (they sit under the margin inputs) ---------------------------------
var __marginUi = null;

function marginModeSummary() {
  if (pageMarginMode === "edges") {
    return pageColumnCount() === 2
      ? " \u00b7 first column top " + marginsForColumn(0, 0).top + " in, last column bottom " + marginsForColumn(pageCount - 1, 1).bottom + " in"
      : " \u00b7 first page top " + marginsForPage(0).top + " in, last page bottom " + marginsForPage(pageCount - 1).bottom + " in";
  }
  if (pageMarginMode === "perPage") return pageColumnCount() === 2 ? " \u00b7 custom margins per column" : " \u00b7 custom margins per page";
  return "";
}

function marginField(id, text, title, side) {
  var wrap = document.createElement("label");
  wrap.style.cssText = "display:inline-flex;align-items:center;gap:4px";
  wrap.title = title || "";
  var span = document.createElement("span");
  span.textContent = text;
  var input = document.createElement("input");
  input.type = "number"; input.min = "0"; input.max = String(pageDimensionInches(side)); input.step = "0.05"; input.id = id;
  input.style.width = "64px";
  wrap.appendChild(span);
  wrap.appendChild(input);
  return { wrap: wrap, input: input, label: span };
}

function buildPerPageRows(ui) {
  ui.perPage.textContent = "";
  ui.rows = [];
  ui.twoColumnRows = pageColumnCount() === 2;
  for (var p = 0; p < marginControlCount(); p++) (function (p) {
    var line = document.createElement("div");
    line.style.cssText = "display:flex;align-items:center;gap:8px;flex-wrap:wrap";
    var name = document.createElement("strong");
    name.textContent = ui.twoColumnRows
      ? "Page " + (Math.floor(p / 2) + 1) + " · Column " + ((p % 2) + 1)
      : "Page " + (p + 1);
    name.style.minWidth = "112px";
    line.appendChild(name);
    var fields = {};
    [["top", "Top"], ["bottom", "Bottom"], ["left", "Left"], ["right", "Right"]].forEach(function (s) {
      var side = s[0].toLowerCase();
      var f = marginField("page-margin-" + p + "-" + side, s[1],
        ui.twoColumnRows
          ? "Margin for this column, adjusted relative to the shared page margins above, in inches"
          : "Margin on this page only, in inches",
        side);
      if (side === "left" || side === "right") {
        f.wrap.style.color = "var(--text-muted)";
        f.input.style.color = "var(--text-muted)";
        f.wrap.title += ui.twoColumnRows
          ? " Local left/right changes are usually not recommended; use shared margins or column separation instead."
          : " Local left/right changes are usually not recommended; use shared margins instead.";
      }
      fields[side] = f.input;
      line.appendChild(f.wrap);
      f.input.addEventListener("change", function () {
        flushHistory();
        setPageMarginPage(p, { top: fields.top.value, bottom: fields.bottom.value, left: fields.left.value, right: fields.right.value }, true);
        commitHistory();
      });
    });
    var reset = document.createElement("button");
    reset.type = "button";
    reset.textContent = "Reset";
    reset.title = ui.twoColumnRows ? "Put this column back on the margins above" : "Put this page back on the margins above";
    reset.addEventListener("click", function () { flushHistory(); setPageMarginPage(p, null, true); commitHistory(); });
    line.appendChild(reset);
    var sizeNote = document.createElement("span");
    sizeNote.style.opacity = "0.7";
    sizeNote.title = "Current printable size after the margins shown on this row.";
    line.appendChild(sizeNote);
    ui.perPage.appendChild(line);
    ui.rows[p] = { fields: fields, reset: reset, sizeNote: sizeNote };
  })(p);
}

function syncMarginModeUI() {
  var ui = __marginUi;
  if (!ui) return;
  var twoColumns = pageColumnCount() === 2;
  var suggestedMode = suggestedPageMarginMode();
  ui.first.label.textContent = twoColumns ? "First page, left column top (in)" : "First page top (in)";
  ui.last.label.textContent = twoColumns ? "Last page, right column bottom (in)" : "Last page bottom (in)";
  ui.first.wrap.title = twoColumns ? "Top margin override for the first paper page's left column only." : "Top margin of the first page only.";
  ui.last.wrap.title = twoColumns ? "Bottom margin override for the last paper page's right column only." : "Bottom margin of the last page only.";
  ui.optionsByMode.all.textContent = twoColumns ? "Same margins for every column" : "Same on every page";
  ui.optionsByMode.edges.textContent = (twoColumns
    ? "Shared margins + first-column top / last-column bottom"
    : "Same, with first-page top / last-page bottom") +
    (suggestedMode === "edges" ? " (suggested)" : "");
  ui.optionsByMode.perPage.textContent = (twoColumns ? "Custom per column" : "Custom per page") +
    (suggestedMode === "perPage" ? " (suggested)" : "");
  [suggestedMode].concat(MARGIN_MODES.filter(function (mode) { return mode !== suggestedMode; }))
    .forEach(function (mode) { ui.select.appendChild(ui.optionsByMode[mode]); });
  ui.select.value = pageMarginMode;
  var hints = {
    all: pageColumnCount() === 2
      ? "The margins above apply to both columns on every paper page."
      : "The margins above apply to every page.",
    edges: pageColumnCount() === 2
      ? "Only the first paper page's left-column top and the last paper page's right-column bottom change. Base margins remain in effect for paper text."
      : "The margins above apply to every page. The two boxes below override the first page's top and the last page's bottom, to leave room for text before and after the diagram. A one-page diagram uses both.",
    perPage: twoColumns
      ? "Each paper page has separate left- and right-column margins. Use top/bottom for prose space; gray left/right controls are usually best left unchanged. Adjust shared margins or column separation for horizontal spacing. Rows show each column's printable size."
      : "Edit each page's margins. Use top/bottom for prose space; gray left/right controls are usually best left unchanged. Adjust shared margins for horizontal spacing. Rows show each page's printable size.",
  };
  ui.hint.textContent = hints[pageMarginMode] || "";
  ui.edges.style.display = pageMarginMode === "edges" ? "flex" : "none";
  ui.perPage.style.display = pageMarginMode === "perPage" ? "flex" : "none";
  var active = document.activeElement;
  if (pageMarginMode === "edges") {
    [[ui.first.input, pageMarginEdges.firstTop, pageMargins.top], [ui.last.input, pageMarginEdges.lastBottom, pageMargins.bottom]].forEach(function (f) {
      f[0].max = String(pageDimensionInches(f[0] === ui.first.input ? "top" : "bottom"));
      f[0].placeholder = String(f[2]);
      if (active !== f[0]) f[0].value = f[1] == null ? "" : String(f[1]);
    });
  }
  if (pageMarginMode === "perPage") {
    var rowCount = marginControlCount();
    if (ui.rows.length !== rowCount || ui.twoColumnRows !== (pageColumnCount() === 2)) buildPerPageRows(ui);
    for (var p = 0; p < rowCount; p++) {
      var m = pageMarginPages[p] || pageMargins, row = ui.rows[p];
      var limits = perPageMarginLimits(m);
      ["top", "bottom", "left", "right"].forEach(function (side) {
        row.fields[side].max = String(limits[side]);
        if (active !== row.fields[side]) row.fields[side].value = String(m[side]);
      });
      var columns = pageColumnCount();
      var rects = printableColumnRects(Math.floor(p / columns), pageMarginsForExport());
      var rect = rects[p % columns];
      row.sizeNote.textContent = (columns === 2 ? "Printable column " : "Printable page ") +
        (rect ? (rect.width / PX_PER_INCH).toFixed(2) + " × " + (rect.height / PX_PER_INCH).toFixed(2) + " in" : "0.00 × 0.00 in");
      row.reset.disabled = !pageMarginPages[p];
    }
  }
}

function wirePageMarginModes(anchor) {
  if (!anchor || !anchor.parentNode || document.getElementById("page-margin-modes")) return;
  var row = document.createElement("div");
  row.id = "page-margin-modes";
  row.style.cssText = "margin:6px 0;font-size:12px;display:flex;flex-direction:column;gap:6px";

  var head = document.createElement("div");
  head.style.cssText = "display:flex;align-items:center;gap:8px;flex-wrap:wrap";
  var label = document.createElement("label");
  label.textContent = "Margin mode";
  label.htmlFor = "page-margin-mode";
  var select = document.createElement("select");
  select.id = "page-margin-mode";
  var optionsByMode = {};
  [["all", "Same on every page"], ["edges", "Same, with first-page top / last-page bottom"], ["perPage", "Custom per page"]].forEach(function (o) {
    var opt = document.createElement("option");
    opt.value = o[0];
    opt.textContent = o[1];
    select.appendChild(opt);
    optionsByMode[o[0]] = opt;
  });
  head.appendChild(label);
  head.appendChild(select);

  var hint = document.createElement("div");
  hint.style.opacity = "0.75";

  var edges = document.createElement("div");
  edges.style.cssText = "display:none;align-items:center;gap:12px;flex-wrap:wrap";
  var first = marginField("page-margin-first-top", "First page top (in)", "Top margin of the first page only. Leave empty to use the top margin above.", "top");
  var last = marginField("page-margin-last-bottom", "Last page bottom (in)", "Bottom margin of the last page only. Leave empty to use the bottom margin above.", "bottom");
  edges.appendChild(first.wrap);
  edges.appendChild(last.wrap);

  var perPage = document.createElement("div");
  perPage.id = "page-margin-per-page";
  perPage.style.cssText = "display:none;flex-direction:column;gap:4px";

  row.appendChild(head);
  row.appendChild(hint);
  row.appendChild(edges);
  row.appendChild(perPage);
  anchor.parentNode.insertBefore(row, anchor.nextSibling);
  __marginUi = { row: row, select: select, optionsByMode: optionsByMode, hint: hint, edges: edges, first: first, last: last, perPage: perPage, rows: [] };

  select.addEventListener("change", function () {
    flushHistory();
    setPageMarginMode(select.value, true);
    commitHistory();
  });
  function commitEdges() {
    flushHistory();
    setPageMarginEdges({ firstTop: first.input.value, lastBottom: last.input.value }, true);
    commitHistory();
  }
  first.input.addEventListener("change", commitEdges);
  last.input.addEventListener("change", commitEdges);
  syncMarginModeUI();
}

function wirePagesUI() {
  if (document.getElementById("pages-row")) return;
  var row = document.createElement("div");
  row.id = "pages-row";
  row.style.cssText =
    "display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:8px 0;font-size:0.95rem;width:100%;flex-basis:100%;box-sizing:border-box;";
  var add = document.createElement("button");
  add.type = "button";
  add.id = "pages-add";
  add.textContent = "+ Add page";
  add.onclick = addPage;
  var remove = document.createElement("button");
  remove.type = "button";
  remove.id = "pages-remove";
  remove.textContent = "\u2212 Remove last page";
  remove.onclick = removeLastPage;
  var info = document.createElement("span");
  info.id = "pages-info";
  info.style.opacity = "0.75";
  row.appendChild(add);
  row.appendChild(remove);
  var settings = document.createElement("div");
  settings.id = "page-settings-row";
  settings.style.cssText = row.style.cssText;
  var preset = document.createElement("select");
  preset.id = "page-margin-preset";
  Object.keys(PAGE_MARGIN_PRESETS).forEach(function (key) {
    var option = document.createElement("option");
    option.value = key;
    option.textContent = PAGE_MARGIN_PRESETS[key].label;
    preset.appendChild(option);
  });
  preset.value = pageMargins.preset;
  preset.title = "Choose the paper margin and LaTeX/Typst export profile. Each editor page is one paper page; two-column profiles provide left and right columns on every page.";
  var sizeSelect = document.createElement("select");
  sizeSelect.id = "page-size";
  Object.keys(PAGE_SIZES).forEach(function (key) {
    var option = document.createElement("option"); option.value = key; option.textContent = PAGE_SIZES[key].label;
    sizeSelect.appendChild(option);
  });
  sizeSelect.value = pageSizeKey;
  sizeSelect.addEventListener("change", function () { setPageSize(sizeSelect.value, true); preset.value = pageMargins.preset; syncPagesUI(); commitHistory(); });
  settings.appendChild(sizeSelect);
  settings.appendChild(preset);
  var columnGapLabel = document.createElement("label");
  columnGapLabel.id = "page-column-gap-label";
  columnGapLabel.style.cssText = "display:inline-flex;align-items:center;gap:4px;";
  columnGapLabel.appendChild(document.createTextNode("Column separation (in)"));
  var columnGapInput = document.createElement("input");
  columnGapInput.id = "page-column-gap";
  columnGapInput.type = "number";
  columnGapInput.min = "0";
  columnGapInput.max = "4";
  columnGapInput.step = "0.01";
  columnGapInput.value = String(pageColumnGap);
  columnGapInput.style.width = "64px";
  columnGapInput.addEventListener("change", function () {
    flushHistory();
    setPageColumnGapInches(columnGapInput.value, true);
    commitHistory();
  });
  columnGapLabel.appendChild(columnGapInput);
  settings.appendChild(columnGapLabel);
  var columnHelp = document.createElement("span");
  columnHelp.id = "page-column-help";
  columnHelp.style.cssText = "font-size:12px;opacity:0.75;flex-basis:100%;";
  columnHelp.textContent = "For two-column LaTeX/Typst, each editor page is one paper page with both left and right columns. Custom per column is suggested for top/bottom adjustments; the first/last-column edge mode is suggested for one-column profiles. Gray per-page/per-column left/right controls are usually best left unchanged; use shared margins or column separation for horizontal spacing. States crossing the gutter continue at both column edges, and transitions are clipped to printable columns. Page layout applies to the canvas, image, LaTeX, and Typst exports; validated machine exports ignore it.";
  settings.appendChild(columnHelp);
  var customInputs = {};
  ["top", "bottom", "left", "right"].forEach(function (side) {
    var label = document.createElement("label");
    label.style.cssText = "display:flex;align-items:center;gap:3px;";
    label.appendChild(document.createTextNode(side.charAt(0).toUpperCase() + side.slice(1)));
    var input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.max = "4";
    input.step = "0.125";
    input.value = pageMargins[side];
    input.id = "page-margin-" + side;
    input.style.width = "60px";
    input.setAttribute("aria-label", side + " margin in inches");
    input.addEventListener("change", function () {
      var next = { preset: pageColumnCount() === 2 ? "custom2" : "custom" };
      ["top", "bottom", "left", "right"].forEach(function (s) { next[s] = customInputs[s].value; });
      setPageMargins(next, true);
      preset.value = next.preset;
      ["top", "bottom", "left", "right"].forEach(function (s) { customInputs[s].value = pageMargins[s]; });
      commitHistory();
    });
    customInputs[side] = input;
    label.appendChild(input);
      settings.appendChild(label);
  });
  preset.addEventListener("change", function () {
    var p = marginPresetValues(preset.value);
    clearPageMarginOverrides();
    setPageMargins({ preset: preset.value, top: p.top, bottom: p.bottom, left: p.left, right: p.right }, true);
    pageMarginMode = suggestedPageMarginMode();
    syncPagesUI();
    ["top", "bottom", "left", "right"].forEach(function (s) { customInputs[s].value = pageMargins[s]; });
    commitHistory();
  });
  row.appendChild(info);
  canvas.parentNode.insertBefore(row, canvas.nextSibling); // directly under the diagram
  canvas.parentNode.insertBefore(settings, row.nextSibling);
  setPageCount(pageCount); // size the canvas even when nothing was loaded
  wirePageMarginModes(settings);
  wireTypstHelp(document.getElementById("typst-compile-help-slot") || document.getElementById("page-margin-modes") || settings);
}

function wireTypstHelp(anchor) {
  if (document.getElementById("typst-compile-help")) return;
  var details = document.createElement("details");
  details.id = "typst-compile-help";
  details.style.cssText = "margin:8px 0 18px;font-size:0.9rem;";
  var summary = document.createElement("summary");
  summary.textContent = "Compile Typst to a multi-page PDF or separate PNG files";
  details.appendChild(summary);
  var help = document.createElement("p");
  help.style.cssText = "margin:6px 0;";
  help.textContent = "With the Typst CLI installed, run the appropriate command from the folder containing your .typ file:";
  details.appendChild(help);
  var ppiNote = document.createElement("p");
  ppiNote.textContent = "Typst PDF output stays vector sharp at any zoom. PNG defaults to 144 PPI; use --ppi 300 or --ppi 600 for print quality. The export PNG resolution selector changes this only for PNG downloads from the editor.";
  details.appendChild(ppiNote);
  var ieeeNote = document.createElement("p");
  ieeeNote.textContent = "IEEE conference (2 columns) Typst exports use the Charged IEEE template from Typst's package registry; the first compile may download it.";
  details.appendChild(ieeeNote);
  [["PowerShell", 'typst compile "FSM_1.typ" "FSM_1.pdf"', 'typst compile "FSM_1.typ" "page-{0p}.png"'],
   ["macOS Terminal", 'typst compile "FSM_1.typ" "FSM_1.pdf"', 'typst compile "FSM_1.typ" "page-{0p}.png"'],
   ["Linux Terminal", 'typst compile "FSM_1.typ" "FSM_1.pdf"', 'typst compile "FSM_1.typ" "page-{0p}.png"']].forEach(function (entry) {
    var section = document.createElement("p");
    section.style.cssText = "margin:8px 0 4px;font-weight:600;";
    section.textContent = entry[0];
    var code = document.createElement("pre");
    code.style.cssText = "white-space:pre-wrap;margin:0 0 8px;padding:8px;background:rgba(127,127,127,.12);border-radius:4px;";
    code.textContent = "PDF:  " + entry[1] + "\nPNGs (screen): " + entry[2] + "\nPNGs (print, 300 PPI): typst compile --ppi 300 \"FSM_1.typ\" \"page-{0p}.png\"\nPNGs (print, 600 PPI): typst compile --ppi 600 \"FSM_1.typ\" \"page-{0p}.png\"";
    details.appendChild(section);
    details.appendChild(code);
  });
  anchor.parentNode.insertBefore(details, anchor.nextSibling);
}

