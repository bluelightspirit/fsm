var greekLetterNames = [
  "Alpha",
  "Beta",
  "Gamma",
  "Delta",
  "Epsilon",
  "Zeta",
  "Eta",
  "Theta",
  "Iota",
  "Kappa",
  "Lambda",
  "Mu",
  "Nu",
  "Xi",
  "Omicron",
  "Pi",
  "Rho",
  "Sigma",
  "Tau",
  "Upsilon",
  "Phi",
  "Chi",
  "Psi",
  "Omega",
];

function convertLatexShortcuts(text) {
  // html greek characters
  for (var i = 0; i < greekLetterNames.length; i++) {
    var name = greekLetterNames[i];
    text = text.replace(
      new RegExp("\\\\" + name, "g"),
      String.fromCharCode(913 + i + (i > 16)),
    );
    text = text.replace(
      new RegExp("\\\\" + name.toLowerCase(), "g"),
      String.fromCharCode(945 + i + (i > 16)),
    );
  }

  // subscripts
  for (var i = 0; i < 10; i++) {
    text = text.replace(
      new RegExp("_" + i, "g"),
      String.fromCharCode(8320 + i),
    );
  }

  return text;
}

function textToXML(text) {
  text = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  var result = "";
  for (var i = 0; i < text.length; i++) {
    var c = text.charCodeAt(i);
    if (c >= 0x20 && c <= 0x7e) {
      result += text[i];
    } else {
      result += "&#" + c + ";";
    }
  }
  return result;
}

function drawArrow(c, x, y, angle) {
  var dx = Math.cos(angle);
  var dy = Math.sin(angle);
  c.beginPath();
  c.moveTo(x, y);
  var a = styleArrowSize;
  var b = (a * 5) / 8;
  c.lineTo(x - a * dx + b * dy, y - a * dy - b * dx);
  c.lineTo(x - a * dx - b * dy, y - a * dy + b * dx);
  c.fill();
}

function canvasHasFocus() {
  return (document.activeElement || document.body) == document.body;
}

function releaseCanvasControlFocus() {
  if (canvasHasFocus()) return;
  var focusedElement = document.activeElement;
  if (focusedElement && focusedElement !== document.body && typeof focusedElement.blur === "function") {
    focusedElement.blur();
  }
  resetCaret();
}

function drawText(c, originalText, x, y, angleOrNull, isSelected, labelMode, interpretLineBreaks) {
  // State and arrow labels can contain actual newlines or mode-specific escape sequences.
  var fontSize = angleOrNull == null ? styleStateFontSize : styleLinkFontSize;
  var displayText = labelTextWithLineBreakEscapes(originalText, labelMode, interpretLineBreaks);
  var lines = displayText.split(/\r?\n/);
  var lineSegments = [], widths = [], width = 0;
  for (var li = 0; li < lines.length; li++) {
    var segs = labelSegments(lines[li], labelMode);
    lineSegments.push(segs);
    widths.push(richTextWidth(c, segs, fontSize));
    width = Math.max(width, widths[li]);
  }

  // Keep a center anchor so each explicit line can be centered independently.
  var centerX = x;

  // position the text intelligently if given an angle
  if (angleOrNull != null) {
    var cos = Math.cos(angleOrNull);
    var sin = Math.sin(angleOrNull);
    var cornerPointX = (width / 2 + 5) * (cos > 0 ? 1 : -1);
    var cornerPointY = (fontSize / 2 + 5) * (sin > 0 ? 1 : -1);
    var slide =
      sin * Math.pow(Math.abs(sin), 40) * cornerPointX -
      cos * Math.pow(Math.abs(cos), 10) * cornerPointY;
    centerX += cornerPointX - sin * slide;
    y += cornerPointY + cos * slide;
  }

  // Arrow labels must stay inside a printable page, even when their natural
  // midpoint falls in a side, top, bottom, or inter-page margin.
  if (angleOrNull != null && constrainToMargins && typeof pageHeightPx === "function") {
    var halfLabelWidth = width / 2 + 3;
    var halfLabelHeight = Math.max(fontSize / 2, lines.length * fontSize * 0.575) + 3;
    var firstPageMargins = marginsForPage(0);
    var printableLeft = firstPageMargins.left * PX_PER_INCH;
    var printableRight = pageWidthPx() - firstPageMargins.right * PX_PER_INCH;
    var printableWidth = Math.max(0, printableRight - printableLeft);
    var clampedHalfWidth = Math.min(halfLabelWidth, printableWidth / 2);
    var bestLabel = null;
    for (var page = 0; page < pageCount; page++) {
      var pageMarginsHere = marginsForPage(page);            // each page can have its own margins
      printableLeft = pageMarginsHere.left * PX_PER_INCH;
      printableRight = pageWidthPx() - pageMarginsHere.right * PX_PER_INCH;
      printableWidth = Math.max(0, printableRight - printableLeft);
      clampedHalfWidth = Math.min(halfLabelWidth, printableWidth / 2);
      var top = page * pageHeightPx() + pageMarginsHere.top * PX_PER_INCH;
      var bottom = (page + 1) * pageHeightPx() - pageMarginsHere.bottom * PX_PER_INCH;
      var availableHeight = Math.max(0, bottom - top);
      var clampedHalfHeight = Math.min(halfLabelHeight, availableHeight / 2);
      var minX = printableLeft + clampedHalfWidth;
      var maxX = printableRight - clampedHalfWidth;
      var minY = top + clampedHalfHeight;
      var maxY = bottom - clampedHalfHeight;
      var candidateX = Math.max(minX, Math.min(maxX, centerX));
      var candidateY = Math.max(minY, Math.min(maxY, y));
      var dx = candidateX - centerX, dy = candidateY - y;
      var distance = dx * dx + dy * dy;
      if (!bestLabel || distance < bestLabel.distance) {
        bestLabel = { x: candidateX, y: candidateY, distance: distance };
      }
    }
    if (bestLabel) { centerX = bestLabel.x; y = bestLabel.y; }
  }

  if (lines.length > 1 && typeof c.advancedFillMultilineText === "function") {
    c.advancedFillMultilineText(displayText, centerX, y, angleOrNull, labelMode, fontSize);
    return;
  }

  // Draw each line centered around the same anchor.
  var lastCaretX = centerX, lastCaretY = y;
  for (var line = 0; line < lines.length; line++) {
    var offset = (line - (lines.length - 1) / 2) * fontSize * 1.15;
    var lineX = centerX, lineY = y + offset;
    if (angleOrNull != null) {
      lineX -= Math.sin(angleOrNull) * offset;
      lineY = y + Math.cos(angleOrNull) * offset;
    }
    if ("advancedFillText" in c) {
      c.advancedFillText(lines[line], lines[line], lineX, lineY, angleOrNull, labelMode);
    } else {
      var startX = Math.round(lineX - widths[line] / 2);
      var baselineY = Math.round(lineY + fontSize * 0.3);
      drawRichSegments(c, lineSegments[line], startX, baselineY, fontSize);
      if (line === lines.length - 1) { lastCaretX = startX + widths[line]; lastCaretY = lineY; }
    }
  }
  if (isSelected && textEntryActive && caretVisible && canvasHasFocus() && document.hasFocus() && !("advancedFillText" in c)) {
    c.beginPath();
    c.moveTo(Math.round(lastCaretX), Math.round(lastCaretY - fontSize / 2));
    c.lineTo(Math.round(lastCaretX), Math.round(lastCaretY + fontSize / 2));
    c.stroke();
  }
}

var caretTimer;
var caretVisible = true;

function resetCaret() {
  clearInterval(caretTimer);
  caretTimer = setInterval("caretVisible = !caretVisible; draw()", 500);
  caretVisible = true;
}

var canvas;
var nodeRadius = 30;
var nodes = [];
var links = [];

var cursorVisible = true;
var snapToPadding = 6; // pixels
var hitTargetPadding = 6; // pixels
var selectedObject = null; // either a Link or a Node
var selectedNodes = []; // multi-selected Node objects (marquee drag / Ctrl+A)
var marqueeStart = null;
var marqueeEnd = null;
var multiDragOffsets = null;
var currentLink = null; // a Link
var movingObject = false;
var originalClick;

function isNodeSelected(node) {
  return node == selectedObject || (selectedNodes.length > 0 && selectedNodes.indexOf(node) >= 0);
}

function getDrawColors() {
  try {
    var s = getComputedStyle(document.body);
    var fg = (s.getPropertyValue("--canvas-fg") || "").trim();
    var sel = (s.getPropertyValue("--canvas-selected") || "").trim();
    return { fg: fg || "black", selected: sel || "blue" };
  } catch (e) {
    return { fg: "black", selected: "blue" };
  }
}

var EXPORT_COLORS = { fg: "black", selected: "black" };

function drawUsing(c, colors, ignoreMarginClip, preserveCanvas) {
  colors = colors || getDrawColors();
  var editorContext = c.canvas === canvas && typeof c.scale === "function";
  var ratio = editorContext && typeof editorPixelRatio === "function" ? editorPixelRatio() : 1;
  if (!preserveCanvas) c.clearRect(0, 0, canvas.width, canvas.height);
  c.save();
  if (editorContext) c.scale(ratio, ratio);
  c.translate(0.5, 0.5);

  function drawNode(node, yOffset, xPosition) {
    c.lineWidth = styleStateLineWidth;
    c.fillStyle = c.strokeStyle = isNodeSelected(node) ? colors.selected : colors.fg;
    var originalX = node.x;
    var originalY = node.y;
    node.x = xPosition == null ? originalX : xPosition;
    node.y += yOffset;
    try {
      node.draw(c);
    } finally {
      node.x = originalX;
      node.y = originalY;
    }
  }
  function drawNodeOnPage(node, page, yOffset, pgMargins) {
    var copies = constrainToMargins && typeof nodeColumnCopies === "function"
      ? nodeColumnCopies(node, page, pgMargins)
      : [{ x: node.x, columnIndex: null }];
    var columns = copies.some(function (copy) { return copy.columnIndex != null; })
      ? printableColumnRects(page, pgMargins)
      : [];
    copies.forEach(function (copy) {
      var column = copy.columnIndex == null ? null : columns[copy.columnIndex];
      var canvasClip = column && typeof c.save === "function" && typeof c.rect === "function" && typeof c.clip === "function";
      var backendClip = column && !canvasClip && typeof c.beginColumnNodeClip === "function";
      if (canvasClip) {
        c.save();
        c.beginPath();
        c.rect(column.x, column.y, column.width, column.height);
        c.clip();
      } else if (backendClip) c.beginColumnNodeClip(page, copy.columnIndex, pgMargins, PX_PER_INCH, pageWidthPx(), pageHeightPx());
      drawNode(node, yOffset, copy.x);
      if (canvasClip) c.restore();
      else if (backendClip && typeof c.endColumnNodeClip === "function") c.endColumnNodeClip();
    });
  }
  if (constrainToMargins) {
    var ph = pageHeightPx();
    for (var page = 0; page < pageCount; page++) {
      var pgMargins = marginsForPage(page);
      var topInset = pgMargins.top * PX_PER_INCH;
      var bottomInset = pgMargins.bottom * PX_PER_INCH;
      if (typeof c.beginNodeClip === "function") {
        c.beginNodeClip(page, pgMargins, PX_PER_INCH, pageWidthPx(), ph);
      } else if (typeof c.rect === "function" && typeof c.clip === "function") {
        c.save();
        c.beginPath();
        var nodeClipRects = typeof printableColumnRects === "function"
          ? printableColumnRects(page, pgMargins)
          : [{ x: pgMargins.left * PX_PER_INCH, y: page * ph + topInset,
               width: pageWidthPx() - (pgMargins.left + pgMargins.right) * PX_PER_INCH,
               height: ph - topInset - bottomInset }];
        nodeClipRects.forEach(function (rect) { c.rect(rect.x, rect.y, rect.width, rect.height); });
        c.clip();
      }
      for (var i = 0; i < nodes.length; i++) {
        var node = nodes[i];
        var reach = Math.max(nodeRadius, styleStateFontSize * 0.75) + 2;
        drawNodeOnPage(node, page, 0, pgMargins); // the state’s ordinary position on this page
        if (page > 0) {
          var prevMargins = marginsForPage(page - 1);
          var priorBottom = page * ph - prevMargins.bottom * PX_PER_INCH;
          if (Math.abs(node.y - priorBottom) <= reach) drawNodeOnPage(node, page, (prevMargins.bottom + pgMargins.top) * PX_PER_INCH, pgMargins);
        }
        if (page + 1 < pageCount) {
          var nextMargins = marginsForPage(page + 1);
          var nextTop = (page + 1) * ph + nextMargins.top * PX_PER_INCH;
          if (Math.abs(node.y - nextTop) <= reach) drawNodeOnPage(node, page, -(pgMargins.bottom + nextMargins.top) * PX_PER_INCH, pgMargins);
        }
      }
      if (typeof c.endNodeClip === "function") c.endNodeClip();
      else if (typeof c.rect === "function" && typeof c.clip === "function") c.restore();
    }
  } else {
    for (var j = 0; j < nodes.length; j++) drawNode(nodes[j], 0);
  }
  var arrowClip = false, arrowClipSaved = false;
  if (constrainToMargins && !ignoreMarginClip) {
    if (typeof c.beginArrowClip === "function") {
      c.beginArrowClip(pageCount, pageMarginsForExport(), PX_PER_INCH, pageWidthPx(), pageHeightPx());
      arrowClip = true;
    } else if (typeof c.rect === "function" && typeof c.clip === "function") {
      c.save();
      c.beginPath();
      for (var clipPage = 0; clipPage < pageCount; clipPage++) {
        var pgClip = marginsForPage(clipPage);
        var clipRects = typeof printableColumnRects === "function"
          ? printableColumnRects(clipPage, pgClip)
          : [{ x: pgClip.left * PX_PER_INCH, y: clipPage * pageHeightPx() + pgClip.top * PX_PER_INCH,
               width: pageWidthPx() - (pgClip.left + pgClip.right) * PX_PER_INCH,
               height: pageHeightPx() - (pgClip.top + pgClip.bottom) * PX_PER_INCH }];
        clipRects.forEach(function (rect) { c.rect(rect.x, rect.y, rect.width, rect.height); });
      }
      c.clip();
      arrowClip = true;
      arrowClipSaved = true;
    }
  }
  for (var i = 0; i < links.length; i++) {
    c.lineWidth = styleLineWidth;
    c.fillStyle = c.strokeStyle =
      links[i] == selectedObject ? colors.selected : colors.fg;
    links[i].draw(c);
  }
  if (currentLink != null) {
    c.lineWidth = styleLineWidth;
    c.fillStyle = c.strokeStyle = colors.fg;
    currentLink.draw(c);
  }
  drawDiagramCaption(c, colors, editorContext);
  if (arrowClipSaved) c.restore();
  else if (arrowClip) c.endArrowClip();

  c.restore();
  // Handles stay visible in gaps; state positions remain free while node and transition strokes clip to columns.
  if (editorContext && (showCurveHandles || (marqueeStart && marqueeEnd))) {
    var editorCtx = canvas.getContext("2d");
    editorCtx.save();
    editorCtx.scale(ratio, ratio);
    editorCtx.translate(0.5, 0.5);
    if (showCurveHandles && selectedObject instanceof Link && selectedObject.getEndPointsAndCircle().hasCurve) selectedObject.drawCurveHandles(editorCtx);
    if (marqueeStart && marqueeEnd) {
      var mx = Math.min(marqueeStart.x, marqueeEnd.x);
      var my = Math.min(marqueeStart.y, marqueeEnd.y);
      var mw = Math.abs(marqueeEnd.x - marqueeStart.x);
      var mh = Math.abs(marqueeEnd.y - marqueeStart.y);
      editorCtx.fillStyle = "rgba(95, 169, 255, 0.14)";
      editorCtx.strokeStyle = colors.selected;
      editorCtx.lineWidth = 1;
      if (typeof editorCtx.setLineDash === "function") editorCtx.setLineDash([5, 4]);
      editorCtx.fillRect(mx, my, mw, mh);
      editorCtx.strokeRect(mx, my, mw, mh);
    }
    editorCtx.restore();
  }
}

function flowTextLines(text, width) {
  if (!String(text || "").trim()) return [];
  var measure = document.createElement("canvas").getContext("2d");
  var fontSize = 16, lineHeight = 24;
  measure.font = styleFontCSS(fontSize);
  var paragraphs = String(text).trim().split(/\n\s*\n/);
  var lines = [];
  paragraphs.forEach(function (paragraph, paragraphIndex) {
    var words = paragraph.replace(/\s*\n\s*/g, " ").split(/\s+/).filter(Boolean);
    var line = "";
    words.forEach(function (word) {
      var candidate = line ? line + " " + word : word;
      if (line && measure.measureText(candidate).width > width) {
        lines.push({ text: line, paragraphEnd: false });
        line = word;
      } else line = candidate;
    });
    if (line) lines.push({ text: line, paragraphEnd: paragraphIndex < paragraphs.length - 1 });
  });
  return lines.map(function (line) { line.fontSize = fontSize; line.lineHeight = lineHeight; return line; });
}

function scanInkBounds(pixels, width, height) {
  if (!pixels || pixels.length < width * height * 4) return { x: 0, y: 0, width: 0, height: 0, empty: true };
  var minX = width, minY = height, maxX = -1, maxY = -1;
  for (var y = 0; y < height; y++) for (var x = 0; x < width; x++) {
    if (pixels[(y * width + x) * 4 + 3] !== 0) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX || maxY < minY) return { x: 0, y: 0, width: 0, height: 0, empty: true };
  minX = Math.max(0, minX - 1); minY = Math.max(0, minY - 1);
  maxX = Math.min(width - 1, maxX + 1); maxY = Math.min(height - 1, maxY + 1);
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1, empty: false };
}

function measureDiagramInk() {
  var width = pageWidthPx(), height = pageHeightPx() * pageCount;
  var probe = document.createElement("canvas");
  probe.width = width; probe.height = height;
  var ctx = probe.getContext("2d", { willReadFrequently: true });
  var wasLocked = constrainToMargins, oldSelected = selectedObject;
  constrainToMargins = false; selectedObject = null;
  try { drawUsing(ctx, EXPORT_COLORS, true, true); }
  finally { constrainToMargins = wasLocked; selectedObject = oldSelected; }
  return scanInkBounds(ctx.getImageData(0, 0, width, height).data, width, height);
}

// Measures visible ink bounds per page in page-local coordinates (96 dpi px).
function measurePageInkBounds(respectMargins) {
  var width = pageWidthPx(), pageH = pageHeightPx();
  var probe = document.createElement("canvas");
  probe.width = width; probe.height = pageH;
  var ctx = probe.getContext("2d", { willReadFrequently: true });
  var wasLocked = constrainToMargins, oldSelected = selectedObject;
  constrainToMargins = !!respectMargins; selectedObject = null;
  var bounds = [];
  try {
    for (var p = 0; p < pageCount; p++) {
      ctx.clearRect(0, 0, width, pageH);
      ctx.save();
      ctx.translate(0, -p * pageH);
      drawUsing(ctx, EXPORT_COLORS, !respectMargins, true);
      ctx.restore();
      bounds.push(scanInkBounds(ctx.getImageData(0, 0, width, pageH).data, width, pageH));
    }
  } finally {
    constrainToMargins = wasLocked; selectedObject = oldSelected;
  }
  return bounds;
}

function flowExportOptions(beforeText, afterText, ppi) {
  var bounds = measureDiagramInk();
  var pageBounds = measurePageInkBounds(constrainToMargins);
  var margins = pageMarginsForExport();
  var scale = (ppi || 96) / 96;
  var contentWidth = bounds.width || Math.max(1, pageWidthPx() - (margins.left + margins.right) * PX_PER_INCH);
  var beforeLines = flowTextLines(beforeText, contentWidth), afterLines = flowTextLines(afterText, contentWidth);
  function textHeight(lines) {
    return lines.reduce(function (sum, line, index) {
      return sum + line.lineHeight + (index && lines[index - 1].paragraphEnd ? line.lineHeight * 0.5 : 0);
    }, 0);
  }
  var beforeHeight = textHeight(beforeLines), afterHeight = textHeight(afterLines);
  var left = margins.left * PX_PER_INCH, right = margins.right * PX_PER_INCH;
  var top = margins.top * PX_PER_INCH, bottom = margins.bottom * PX_PER_INCH;
  var gap = exportDiagramGapInches() * PX_PER_INCH;
  var diagramTop = top + beforeHeight + (beforeLines.length ? gap : 0);
  return {
    bounds: bounds, pageBounds: pageBounds, margins: margins, beforeLines: beforeLines, afterLines: afterLines, contentWidth: contentWidth,
    left: left, top: top, right: right, bottom: bottom, gap: gap,
    width: left + contentWidth + right,
    diagramTop: diagramTop,
    diagramHeight: diagramTop + bounds.height,
    height: diagramTop + bounds.height + gap + afterHeight + bottom,
    scale: scale, beforeText: String(beforeText || ""), afterText: String(afterText || "")
  };
}

function drawFlowText(ctx, options, lines, y) {
  ctx.fillStyle = "black";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = styleFontCSS(16);
  lines.forEach(function (line, index) {
    if (index && lines[index - 1].paragraphEnd) y += line.lineHeight * 0.5;
    ctx.fillText(line.text, options.left, y);
    y += line.lineHeight;
  });
}

function renderFlowPNG(options) {
  var out = document.createElement("canvas");
  out.width = Math.max(1, Math.ceil(options.width * options.scale));
  out.height = Math.max(1, Math.ceil(options.height * options.scale));
  var ctx = out.getContext("2d");
  ctx.scale(options.scale, options.scale);
  ctx.translate(options.left - options.bounds.x, options.diagramTop - options.bounds.y);
  var wasLocked = constrainToMargins, oldSelected = selectedObject;
  constrainToMargins = false; selectedObject = null;
  try { drawUsing(ctx, EXPORT_COLORS, true, true); }
  finally { constrainToMargins = wasLocked; selectedObject = oldSelected; }
  ctx.setTransform(options.scale, 0, 0, options.scale, 0, 0);
  drawFlowText(ctx, options, options.beforeLines, options.top + 16);
  drawFlowText(ctx, options, options.afterLines, options.diagramHeight + options.gap + 16);
  return out;
}

function draw() {
  drawUsing(canvas.getContext("2d"), null, false);
  drawPageGuides(canvas.getContext("2d"));
  saveBackup();
  if (typeof refreshNamesPanel === "function") refreshNamesPanel();
  if (typeof syncPagesUI === "function") syncPagesUI();
  if (typeof refreshAutomataPanel === "function") refreshAutomataPanel();
}

function selectObject(x, y, extraTolerance, preferLinks) {
  extraTolerance = extraTolerance || 0;
  function nodeHit(node) {
    var page = typeof pageIndexForY === "function" ? pageIndexForY(node.y) : 0;
    var margins = typeof marginsForPage === "function" ? marginsForPage(page) : null;
    var centers = typeof nodeColumnCenters === "function" && margins
      ? nodeColumnCenters(node, page, margins)
      : [node.x];
    var radius = nodeRadius + extraTolerance;
    return centers.some(function (centerX) {
      var dx = centerX - x, dy = node.y - y;
      return dx * dx + dy * dy < radius * radius;
    });
  }
  if (preferLinks) {
    // A click inside a state's circle always means that state. Lines only win
    // when the click lands outside every state.
    for (var ni = 0; ni < nodes.length; ni++) {
      if (nodeHit(nodes[ni])) return nodes[ni];
    }
    for (var li = links.length - 1; li >= 0; li--) {
      if (links[li].containsPoint(x, y, extraTolerance)) return links[li];
    }
  }
  for (var i = 0; i < nodes.length; i++) {
    if (nodeHit(nodes[i])) {
      return nodes[i];
    }
  }
  for (var i = 0; i < links.length; i++) {
    if (links[i].containsPoint(x, y, extraTolerance)) {
      return links[i];
    }
  }
  return null;
}

function snapNode(node) {
  var bestX = null;
  var bestY = null;
  var bestXDistance = snapToPadding, bestYDistance = snapToPadding;
  var radius = nodeRadius;
  for (var i = 0; i < nodes.length; i++) {
    if (nodes[i] == node) continue;
    var other = nodes[i];
    var xTargets = [
      other.x - 2 * radius, other.x - radius, other.x, other.x + radius, other.x + 2 * radius,
    ];
    var yTargets = [
      other.y - 2 * radius, other.y - radius, other.y, other.y + radius, other.y + 2 * radius,
    ];
    xTargets.forEach(function (target) {
      var distance = Math.abs(target - node.x);
      if (distance < bestXDistance) { bestX = target; bestXDistance = distance; }
    });
    yTargets.forEach(function (target) {
      var distance = Math.abs(target - node.y);
      if (distance < bestYDistance) { bestY = target; bestYDistance = distance; }
    });
  }
  if (bestX !== null) node.x = bestX;
  if (bestY !== null) node.y = bestY;
}

window.onload = function () {
  canvas = document.getElementById("canvas");

  if (typeof Theme !== "undefined") Theme.init();
  Workspace.init();
  restoreBackup();
  History.reset(snapshotJSON());

  if (typeof wireUI === "function") wireUI();

  draw();

  canvas.onmousedown = function (e) {
    var mouse = crossBrowserRelativeMousePos(e);
    flushHistory();
    var shiftDown = !!(e.shiftKey || shift);
    if (pendingArrowSource != null && !shiftDown) {
      var pendingTarget = selectObject(mouse.x, mouse.y);
      if (pendingTarget instanceof Node) {
        if (pendingTarget !== pendingArrowSource) {
          var completedLink = new Link(pendingArrowSource, pendingTarget);
          links.push(completedLink);
          selectedObject = completedLink;
          textEntryActive = true;
          pendingArrowSource = null;
          movingObject = false;
          currentLink = null;
          resetCaret();
          draw();
          commitHistory();
          return false;
        }
        pendingArrowSource = null;
      } else {
        pendingArrowSource = null;
      }
    }
    if (showCurveHandles && !shiftDown && !e.ctrlKey && !e.metaKey) {
      for (var hi = links.length - 1; hi >= 0; hi--) {
        var handleIndex = links[hi].getCurveHandleAt(mouse.x, mouse.y);
        if (handleIndex >= 0) {
          selectedObject = links[hi];
          textEntryActive = false;
          curveHandleDrag = { link: selectedObject, index: handleIndex };
          movingObject = false;
          labelDrag = null;
          draw();
          return false;
        }
      }
    }
    var previousSelection = selectedObject;
    var preciseEditClick = !!(e.ctrlKey || e.metaKey);
    selectedObject = selectObject(mouse.x, mouse.y, preciseEditClick ? 18 : 0, preciseEditClick);
    var captionHit = selectedObject == null && !shiftDown && !e.altKey ? captionHitAtPoint(mouse.x, mouse.y) : null;
    if (captionHit) {
      selectedCaption = captionHit.type;
      selectedNodes = [];
      var capPos = getCaptionPosition(selectedCaption);
      captionDrag = { type: selectedCaption, offsetX: capPos.x - mouse.x, offsetY: capPos.y - mouse.y, moved: false };
      textEntryActive = false;
      movingObject = false;
      labelDrag = null;
      releaseCanvasControlFocus();
      draw();
      return false;
    }
    selectedCaption = null;
    textEntryActive = selectedObject != null && !shiftDown;
    movingObject = false;
    objectDragStarted = false;
    labelDrag = null;
    if (e.altKey) {
      // Alt+drag moves the label of the clicked link, or of the selected link
      var target = selectedObject;
      if (target == null || target instanceof Node) target = previousSelection;
      if (target != null && !(target instanceof Node)) {
        selectedObject = target;
        labelDrag = {
          startX: mouse.x,
          startY: mouse.y,
          dx: target.labelDx || 0,
          dy: target.labelDy || 0,
          moved: false,
        };
        draw();
        return false;
      }
    }
    originalClick = mouse;

    if (selectedObject != null) {
      if (shiftDown && selectedObject instanceof Node) {
        selectedNodes = [];
        multiDragOffsets = null;
        textEntryActive = false;
        currentLink = new SelfLink(selectedObject, mouse);
        linkGestureSource = selectedObject;
        linkGestureMoved = false;
      } else {
        if (selectedObject instanceof Node && selectedNodes.indexOf(selectedObject) >= 0 && selectedNodes.length > 1) {
          multiDragOffsets = selectedNodes.map(function (n) {
            return { node: n, dx: n.x - mouse.x, dy: n.y - mouse.y };
          });
          textEntryActive = false;
        } else {
          selectedNodes = [];
          multiDragOffsets = null;
        }
        movingObject = true;
        objectDragStarted = false;
        deltaMouseX = deltaMouseY = 0;
        if (selectedObject.setMouseStart) {
          selectedObject.setMouseStart(mouse.x, mouse.y);
        }
      }
      resetCaret();
    } else if (shiftDown) {
      selectedNodes = [];
      multiDragOffsets = null;
      currentLink = new TemporaryLink(mouse, mouse);
    } else if (!e.altKey) {
      selectedNodes = [];
      multiDragOffsets = null;
      marqueeStart = mouse;
      marqueeEnd = mouse;
    }

    draw();

    // Always claim the click. Letting the browser run its default action
    // whenever a panel control still had focus made the first click or drag on
    // a state unreliable, so move focus off the control ourselves instead.
    releaseCanvasControlFocus();
    return false;
  };

  canvas.ondblclick = function (e) {
    var mouse = crossBrowserRelativeMousePos(e);
    flushHistory();
    var captionHit = captionHitAtPoint(mouse.x, mouse.y);
    if (captionHit) {
      selectedCaption = captionHit.type;
      selectedObject = null;
      selectedNodes = [];
      textEntryActive = true;
      resetCaret();
      draw();
      return;
    }
    if (e.ctrlKey || e.metaKey) {
      var route = selectObject(mouse.x, mouse.y, 18, true);
      if (route instanceof Link) {
        selectedCaption = null;
        selectedObject = route;
        selectedNodes = [];
        textEntryActive = false;
        var handleIndex = route.getCurveHandleAt(mouse.x, mouse.y);
        var changed = handleIndex >= 0
          ? route.removeCurveHandle(handleIndex)
          : route.addCurveHandle(mouse.x, mouse.y) >= 0;
        draw();
        if (changed) commitHistory();
        return;
      }
    }
    selectedCaption = null;
    if (e.altKey) {
      // Alt+double-click on a link resets its label to the default spot
      var hit = selectObject(mouse.x, mouse.y);
      if (hit != null && !(hit instanceof Node) && (hit.labelDx || hit.labelDy)) {
        selectedObject = hit;
        hit.labelDx = 0;
        hit.labelDy = 0;
        draw();
        commitHistory();
      }
      return;
    }
    selectedObject = selectObject(mouse.x, mouse.y);

    if (selectedObject == null) {
      if (constrainToMargins) {
        var allowed = clampNodePosition(mouse.x, mouse.y);
        mouse = allowed;
      }
      selectedObject = new Node(mouse.x, mouse.y);
      textEntryActive = true;
      nodes.push(selectedObject);
      resetCaret();
      draw();
      commitHistory();
    } else if (selectedObject instanceof Node) {
      if (selectedNodes.length > 1 && selectedNodes.indexOf(selectedObject) >= 0) {
        var nextAccept = !selectedObject.isAcceptState;
        selectedNodes.forEach(function (n) { n.isAcceptState = nextAccept; });
        textEntryActive = false;
      } else {
        selectedObject.isAcceptState = !selectedObject.isAcceptState;
        textEntryActive = true;
      }
      draw();
      commitHistory();
    } else if (selectedObject != null && "text" in selectedObject) {
      textEntryActive = true;
      resetCaret();
      draw();
    }
  };

  canvas.onmousemove = function (e) {
    var mouse = crossBrowserRelativeMousePos(e);

    if (curveHandleDrag != null) {
      curveHandleDrag.link.moveCurveHandle(curveHandleDrag.index, mouse.x, mouse.y);
      draw();
      return;
    }

    if (captionDrag != null) {
      var nextCapX = mouse.x + captionDrag.offsetX;
      var nextCapY = mouse.y + captionDrag.offsetY;
      if (typeof pageWidthPx === "function" && typeof pageHeightPx === "function") {
        nextCapX = Math.max(20, Math.min(pageWidthPx() - 20, nextCapX));
        nextCapY = Math.max(16, Math.min(pageHeightPx() * pageCount - 16, nextCapY));
      }
      setCaptionPosition(captionDrag.type, nextCapX, nextCapY);
      captionDrag.moved = true;
      draw();
      return;
    }

    if (labelDrag != null && selectedObject != null) {
      var labelPoint = constrainToMargins ? clampToPrintable(mouse.x, mouse.y, styleLinkFontSize * 2) : mouse;
      selectedObject.labelDx = labelDrag.dx + (labelPoint.x - labelDrag.startX);
      selectedObject.labelDy = labelDrag.dy + (labelPoint.y - labelDrag.startY);
      labelDrag.moved = true;
      draw();
      return;
    }

    if (currentLink != null) {
      if (Math.hypot(mouse.x - originalClick.x, mouse.y - originalClick.y) > 3) linkGestureMoved = true;
      var targetNode = selectObject(mouse.x, mouse.y);
      if (!(targetNode instanceof Node)) {
        targetNode = null;
      }

      if (selectedObject == null) {
        if (targetNode != null) {
          currentLink = new StartLink(targetNode, originalClick);
        } else {
          currentLink = new TemporaryLink(originalClick, mouse);
        }
      } else {
        if (targetNode == selectedObject) {
          currentLink = new SelfLink(selectedObject, mouse);
        } else if (targetNode != null) {
          currentLink = new Link(selectedObject, targetNode);
        } else {
          currentLink = new TemporaryLink(
            selectedObject.closestPointOnCircle(mouse.x, mouse.y),
            mouse,
          );
        }
      }
      draw();
    }

    if (marqueeStart != null) {
      marqueeEnd = mouse;
      var xMin = Math.min(marqueeStart.x, marqueeEnd.x);
      var xMax = Math.max(marqueeStart.x, marqueeEnd.x);
      var yMin = Math.min(marqueeStart.y, marqueeEnd.y);
      var yMax = Math.max(marqueeStart.y, marqueeEnd.y);
      selectedNodes = nodes.filter(function (n) {
        return n.x >= xMin && n.x <= xMax && n.y >= yMin && n.y <= yMax;
      });
      draw();
      return;
    }

    if (movingObject) {
      if (!objectDragStarted && Math.hypot(mouse.x - originalClick.x, mouse.y - originalClick.y) <= 3) return;
      objectDragStarted = true;
      textEntryActive = false;
      if (multiDragOffsets && multiDragOffsets.length > 1) {
        multiDragOffsets.forEach(function (entry) {
          entry.node.x = mouse.x + entry.dx;
          entry.node.y = mouse.y + entry.dy;
          constrainNodeToMargins(entry.node);
        });
      } else {
        selectedObject.setAnchorPoint(mouse.x, mouse.y);
        if (selectedObject instanceof Node) {
          snapNode(selectedObject);
          constrainNodeToMargins(selectedObject);
        }
      }
      draw();
    }
  };

  canvas.onmouseup = function (e) {
    if (linkGestureSource != null) {
      var up = crossBrowserRelativeMousePos(e);
      var target = selectObject(up.x, up.y);
      if (target instanceof Node) {
        var completed = target === linkGestureSource ? new SelfLink(target, up) : new Link(linkGestureSource, target);
        links.push(completed);
        selectedObject = completed;
        textEntryActive = true;
        currentLink = null;
        pendingArrowSource = null;
        resetCaret();
        draw();
        commitHistory();
      } else if (!linkGestureMoved) {
        pendingArrowSource = linkGestureSource;
        currentLink = null;
        draw();
      } else {
        currentLink = null;
        draw();
      }
      linkGestureSource = null;
      linkGestureMoved = false;
      return;
    }
    if (captionDrag != null) {
      var capMoved = captionDrag.moved;
      captionDrag = null;
      draw();
      if (capMoved) commitHistory();
      return;
    }
    if (curveHandleDrag != null) {
      curveHandleDrag = null;
      draw();
      commitHistory();
      return;
    }
    if (labelDrag != null) {
      var moved = labelDrag.moved;
      labelDrag = null;
      draw();
      if (moved) commitHistory();
      return;
    }
    if (marqueeStart != null) {
      marqueeStart = null;
      marqueeEnd = null;
      if (selectedNodes.length === 1) {
        selectedObject = selectedNodes[0];
        textEntryActive = true;
      } else {
        selectedObject = null;
        textEntryActive = false;
      }
      draw();
      return;
    }
    var didChange = objectDragStarted;
    movingObject = false;
    objectDragStarted = false;
    multiDragOffsets = null;

    if (currentLink != null) {
      if (!(currentLink instanceof TemporaryLink)) {
        selectedObject = currentLink;
        links.push(currentLink);
        textEntryActive = true;
        if (constrainToMargins && currentLink instanceof SelfLink) constrainNodeToMargins(currentLink.node);
        resetCaret();
        didChange = true;
      }
      currentLink = null;
      draw();
    }

    if (didChange) commitHistory();
  };
};

var shift = false;
var labelDrag = null; // active Alt+drag of a link label
var captionDrag = null; // active drag of the optional alphabet/language caption
var selectedCaption = null;
var curveHandleDrag = null;
var linkGestureSource = null;
var linkGestureMoved = false;
var pendingArrowSource = null;
var textEntryActive = false;
var objectDragStarted = false;

function deleteSelected() {
  if (selectedObject == null && selectedNodes.length === 0) return;
  flushHistory();
  var victims = new Set(selectedNodes);
  if (selectedObject instanceof Node) victims.add(selectedObject);
  for (var i = 0; i < nodes.length; i++) {
    if (victims.has(nodes[i])) {
      nodes.splice(i--, 1);
    }
  }
  for (var i = 0; i < links.length; i++) {
    if (
      links[i] == selectedObject ||
      victims.has(links[i].node) ||
      victims.has(links[i].nodeA) ||
      victims.has(links[i].nodeB)
    ) {
      links.splice(i--, 1);
    }
  }
  selectedObject = null;
  selectedNodes = [];
  commitHistory();
  draw();
}

function clearAll() {
  if (nodes.length === 0 && links.length === 0) return;
  if (!confirm("Clear all states and arrows in this FSM?")) return;
  flushHistory();
  nodes.length = 0;
  links.length = 0;
  selectedObject = null;
  commitHistory();
  draw();
}

function performUndo() {
  flushHistory();
  var snap = History.undo();
  if (snap == null) return;
  loadSnapshotJSON(snap);
  saveBackup();
  draw();
}

function performRedo() {
  flushHistory();
  var snap = History.redo();
  if (snap == null) return;
  loadSnapshotJSON(snap);
  saveBackup();
  draw();
}

function isEditableTarget(target) {
  if (!target) return false;
  var tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable)
    return true;
  return false;
}

function selectedTextContent() {
  if (selectedCaption === "alphabet") {
    if (captionAlphabetText) return captionAlphabetText;
    var items = typeof diagramCaptionItems === "function" ? diagramCaptionItems(true) : [];
    var item = items.filter(function (caption) { return caption.type === "alphabet"; })[0];
    return item ? item.text : "";
  }
  if (selectedCaption === "language") return captionLanguageText || "";
  return selectedObject && "text" in selectedObject ? selectedObject.text : "";
}

function setSelectedTextContent(text) {
  if (selectedCaption === "alphabet") {
    captionAlphabetText = text;
    if (typeof syncCaptionUI === "function") syncCaptionUI();
  } else if (selectedCaption === "language") {
    captionLanguageText = text;
    if (typeof syncCaptionUI === "function") syncCaptionUI();
  } else if (selectedObject && "text" in selectedObject) {
    selectedObject.text = text;
  } else return;
  resetCaret();
  draw();
  commitHistoryDebounced();
}

document.onkeydown = function (e) {
  var key = crossBrowserKey(e);
  var meta = e.metaKey || e.ctrlKey;
  var target = e.target || e.srcElement;

  if (key === 27 && !isEditableTarget(target)) {
    selectedObject = null;
    selectedNodes = [];
    selectedCaption = null;
    marqueeStart = null;
    marqueeEnd = null;
    multiDragOffsets = null;
    currentLink = null;
    movingObject = false;
    objectDragStarted = false;
    labelDrag = null;
    captionDrag = null;
    curveHandleDrag = null;
    linkGestureSource = null;
    linkGestureMoved = false;
    pendingArrowSource = null;
    textEntryActive = false;
    resetCaret();
    draw();
    e.preventDefault();
    return false;
  }

  if (key === 13 && !isEditableTarget(target) && canvasHasFocus() &&
    (selectedCaption != null || (selectedObject != null && "text" in selectedObject))) {
    if (e.shiftKey) {
      textEntryActive = true;
      setSelectedTextContent(selectedTextContent() + "\n");
      e.preventDefault();
      return false;
    }
    // Enter toggles label editing. After Enter ends typing, another Enter
    // reopens an empty or existing state/arrow label for typing again.
    textEntryActive = !textEntryActive;
    resetCaret();
    draw();
    e.preventDefault();
    return false;
  }

  // Global shortcuts (work regardless of focus, except in editable fields).
  if (meta && !isEditableTarget(target)) {
    if (key === 90 || key === 122) {
      // Z / z
      if (e.shiftKey) performRedo();
      else performUndo();
      e.preventDefault();
      return false;
    }
    if (key === 89 || key === 121) {
      // Y / y
      performRedo();
      e.preventDefault();
      return false;
    }
    if ((key === 65 || key === 97) && canvasHasFocus() && nodes.length) {
      // A / a -> select all states
      selectedNodes = nodes.slice();
      selectedObject = nodes.length === 1 ? nodes[0] : null;
      textEntryActive = false;
      draw();
      e.preventDefault();
      return false;
    }
  }

  if (key == 16) {
    shift = true;
  } else if (!canvasHasFocus()) {
    // don't read keystrokes when other things have focus
    return true;
  } else if (key == 8) {
    // backspace
    if (meta) {
      // Cmd/Ctrl+Backspace = delete selected (treat like Delete key)
      deleteSelected();
    } else if (selectedCaption != null || (selectedObject != null && "text" in selectedObject)) {
      setSelectedTextContent(Array.from(selectedTextContent()).slice(0, -1).join(""));
    }

    // backspace is a shortcut for the back button, but do NOT want to change pages
    return false;
  } else if (key == 46) {
    // delete key
    deleteSelected();
  }
};

document.onkeyup = function (e) {
  var key = crossBrowserKey(e);

  if (key == 16) {
    shift = false;
  }
};

document.onkeypress = function (e) {
  // don't read keystrokes when other things have focus
  var key = crossBrowserKey(e);
  var typedKey = typeof e.key === "string" && Array.from(e.key).length === 1
    ? e.key
    : key >= 0x20 && key <= 0x7e ? String.fromCharCode(key) : "";
  if (!canvasHasFocus()) {
    // don't read keystrokes when other things have focus
    return true;
  } else if (
    typedKey &&
    !e.metaKey &&
    !e.altKey &&
    !e.ctrlKey &&
    textEntryActive &&
    (selectedCaption != null || (selectedObject != null && "text" in selectedObject))
  ) {
    setSelectedTextContent(selectedTextContent() + typedKey);

    // don't let keys do their actions (like space scrolls down the page)
    return false;
  } else if (key == 8) {
    // backspace is a shortcut for the back button, but do NOT want to change pages
    return false;
  }
};

function crossBrowserKey(e) {
  e = e || window.event;
  return e.which || e.keyCode;
}

function crossBrowserElementPos(e) {
  e = e || window.event;
  var obj = e.target || e.srcElement;
  var x = 0,
    y = 0;
  while (obj.offsetParent) {
    x += obj.offsetLeft;
    y += obj.offsetTop;
    obj = obj.offsetParent;
  }
  return { x: x, y: y };
}

function crossBrowserMousePos(e) {
  e = e || window.event;
  return {
    x:
      e.pageX ||
      e.clientX +
      document.body.scrollLeft +
      document.documentElement.scrollLeft,
    y:
      e.pageY ||
      e.clientY + document.body.scrollTop + document.documentElement.scrollTop,
  };
}

function crossBrowserRelativeMousePos(e) {
  var element = crossBrowserElementPos(e);
  var mouse = crossBrowserMousePos(e);
  var x = mouse.x - element.x;
  var y = mouse.y - element.y;
  // Account for CSS scaling of the canvas (width:100%) so mouse maps to buffer coords.
  if (canvas) {
    var rect = canvas.getBoundingClientRect();
    if (rect.width && rect.height) {
      x *= pageWidthPx() / rect.width;
      y *= (pageHeightPx() * pageCount) / rect.height;
    }
  }
  return { x: x, y: y };
}

function renderSelectedImageRegion(exportScale) {
  var page = selectedImageExportPage();
  var column = selectedImageExportColumn();
  var rect = printableColumnRects(page, pageMarginsForExport())[column];
  var pageCanvas = document.createElement("canvas");
  pageCanvas.width = Math.max(1, Math.round(pageWidthPx() * exportScale));
  pageCanvas.height = Math.max(1, Math.round(pageHeightPx() * exportScale));
  var pageContext = pageCanvas.getContext("2d");
  pageContext.scale(exportScale, exportScale);
  pageContext.translate(0, -page * pageHeightPx());
  drawUsing(pageContext, EXPORT_COLORS, false);

  var segmentCanvas = document.createElement("canvas");
  segmentCanvas.width = Math.max(1, Math.round(rect.width * exportScale));
  segmentCanvas.height = Math.max(1, Math.round(rect.height * exportScale));
  segmentCanvas.getContext("2d").drawImage(pageCanvas,
    Math.round(rect.x * exportScale), Math.round((rect.y - page * pageHeightPx()) * exportScale),
    segmentCanvas.width, segmentCanvas.height, 0, 0, segmentCanvas.width, segmentCanvas.height);
  return { canvas: segmentCanvas, page: page, column: column };
}

function selectedImageRegionFileName(extension, region) {
  var suffix = pageColumnCount() === 2
    ? "-page" + (region.page + 1) + "-column" + (region.column + 1)
    : "-page" + (region.page + 1);
  return activeFSMFileName(extension).replace(new RegExp("\\." + extension + "$", "i"), suffix + "." + extension);
}

function saveAsPNG() {
  var shouldCopy = exportCopyEnabled(), shouldDownload = exportDownloadEnabled();
  if (!shouldCopy && !shouldDownload) { showToast("Select Copy export, Download export, or both", "error"); return; }
  var oldSelectedObject = selectedObject;
  selectedObject = null;
  var ppi = typeof selectedExportPpi === "function" ? selectedExportPpi() : 96;
  if (ppi == null) { selectedObject = oldSelectedObject; return; }
  var exportScale = ppi / 96;
  var ok = true;
  var imageMode = selectedImageExportMode();
  if (imageMode === "region") {
    var region = renderSelectedImageRegion(exportScale);
    selectedObject = oldSelectedObject;
    draw();
    var regionOk = !shouldDownload || downloadDataURL(selectedImageRegionFileName("png", region), region.canvas.toDataURL("image/png"));
    if (shouldCopy) copyPNGCanvasToClipboard(region.canvas).then(function (copied) {
      if (shouldDownload && regionOk && copied) showToast("Selected PNG area downloaded and copied");
      else if (shouldDownload && regionOk) showToast("Selected PNG area downloaded; clipboard copy unavailable");
      else if (copied) showToast("Selected PNG area copied");
      else showToast("Could not copy PNG image", "error");
    });
    else if (regionOk) showToast("Selected PNG area downloaded"); else showToast("Could not download PNG", "error");
    return;
  }
  if (imageMode === "flow") {
    var flowCanvas = renderFlowPNG(flowExportOptions(exportBeforeText(), exportFollowingText(), exportScale * 96));
    selectedObject = oldSelectedObject;
    draw();
    var flowOk = !shouldDownload || downloadDataURL(activeFSMFileName("png"), flowCanvas.toDataURL("image/png"));
    if (shouldCopy) copyPNGCanvasToClipboard(flowCanvas).then(function (copied) {
      if (shouldDownload && flowOk && copied) showToast("Fit-content PNG downloaded and copied");
      else if (shouldDownload && flowOk) showToast("Fit-content PNG downloaded; clipboard copy unavailable");
      else if (copied) showToast("Fit-content PNG copied");
      else showToast("Could not copy PNG image", "error");
    });
    else if (flowOk) showToast("Fit-content PNG downloaded"); else showToast("Could not download PNG", "error");
    return;
  }
  if (imageMode === "full") {
    var fullCanvas = document.createElement("canvas");
    fullCanvas.width = Math.round(pageWidthPx() * exportScale); fullCanvas.height = Math.round(pageHeightPx() * pageCount * exportScale);
    var wasLocked = constrainToMargins; constrainToMargins = false;
    var fullCtx = fullCanvas.getContext("2d"); fullCtx.scale(exportScale, exportScale);
    drawUsing(fullCtx, EXPORT_COLORS, true);
    constrainToMargins = wasLocked;
    selectedObject = oldSelectedObject;
    draw();
    var fullOk = !shouldDownload || downloadDataURL(activeFSMFileName("png"), fullCanvas.toDataURL("image/png"));
    if (shouldCopy) copyPNGCanvasToClipboard(fullCanvas).then(function (copied) {
      if (shouldDownload && fullOk && copied) showToast("Full diagram PNG downloaded and copied");
      else if (shouldDownload && fullOk) showToast("Full diagram PNG downloaded; clipboard copy unavailable");
      else if (copied) showToast("Full diagram PNG copied");
      else showToast("Could not copy PNG image", "error");
    });
    else if (fullOk) showToast("Full diagram PNG downloaded"); else showToast("Could not download PNG", "error");
    return;
  }
  var firstPageCanvas = null;
  for (var p = 0; p < pageCount; p++) {
    var pageCanvas = document.createElement("canvas");
    pageCanvas.width = Math.round(pageWidthPx() * exportScale);
    pageCanvas.height = Math.round(pageHeightPx() * exportScale);
    var ctx = pageCanvas.getContext("2d");
    ctx.scale(exportScale, exportScale);
    ctx.translate(0, -p * pageHeightPx());
    // The page export uses the same per-column clips as the editor preview.
    drawUsing(ctx, EXPORT_COLORS, false);
    var suffix = pageCount > 1 ? "-" + (p + 1) : "";
    if (p === 0) firstPageCanvas = pageCanvas;
    if (shouldDownload) ok = downloadDataURL(activeFSMFileName("png").replace(/\.png$/i, suffix + ".png"), pageCanvas.toDataURL("image/png")) && ok;
  }
  selectedObject = oldSelectedObject;
  draw();
  if (shouldCopy) copyPNGCanvasToClipboard(firstPageCanvas).then(function (copied) {
    if (shouldDownload && ok && copied) showToast(pageCount > 1 ? pageCount + " PNG pages downloaded; page 1 copied" : "PNG downloaded and copied");
    else if (shouldDownload && ok) showToast(pageCount > 1 ? pageCount + " PNG pages downloaded; clipboard copy unavailable" : "PNG downloaded; clipboard copy unavailable");
    else if (copied) showToast(pageCount > 1 ? "PNG page 1 copied" : "PNG copied");
    else showToast("Could not copy PNG image", "error");
  });
  else if (shouldDownload && ok) showToast(pageCount > 1 ? pageCount + " PNG pages downloaded" : "PNG downloaded");
  else if (shouldDownload) showToast("Could not download PNG", "error");
}

function saveAsWebP() {
  var shouldCopy = exportCopyEnabled(), shouldDownload = exportDownloadEnabled();
  if (!shouldCopy && !shouldDownload) { showToast("Select Copy export, Download export, or both", "error"); return; }
  var oldSelectedObject = selectedObject;
  selectedObject = null;
  var ppi = typeof selectedExportPpi === "function" ? selectedExportPpi() : 96;
  if (ppi == null) { selectedObject = oldSelectedObject; return; }
  var exportScale = ppi / 96;
  var ok = true;
  var imageMode = selectedImageExportMode();
  if (imageMode === "region") {
    var region = renderSelectedImageRegion(exportScale);
    selectedObject = oldSelectedObject;
    draw();
    var regionOk = !shouldDownload || downloadDataURL(selectedImageRegionFileName("webp", region), region.canvas.toDataURL("image/webp", 0.95));
    if (shouldCopy) copyPNGCanvasToClipboard(region.canvas).then(function (copied) {
      if (shouldDownload && regionOk && copied) showToast("Selected WebP area downloaded and copied");
      else if (shouldDownload && regionOk) showToast("Selected WebP area downloaded; clipboard copy unavailable");
      else if (copied) showToast("Selected WebP area copied");
      else showToast("Could not copy image", "error");
    });
    else if (regionOk) showToast("Selected WebP area downloaded"); else showToast("Could not download WebP", "error");
    return;
  }
  if (imageMode === "flow") {
    var flowCanvas = renderFlowPNG(flowExportOptions(exportBeforeText(), exportFollowingText(), exportScale * 96));
    selectedObject = oldSelectedObject;
    draw();
    var flowOk = !shouldDownload || downloadDataURL(activeFSMFileName("webp"), flowCanvas.toDataURL("image/webp", 0.95));
    if (shouldCopy) copyPNGCanvasToClipboard(flowCanvas).then(function (copied) {
      if (shouldDownload && flowOk && copied) showToast("Fit-content WebP downloaded; image copied");
      else if (shouldDownload && flowOk) showToast("Fit-content WebP downloaded; clipboard copy unavailable");
      else if (copied) showToast("Fit-content image copied");
      else showToast("Could not copy image", "error");
    });
    else if (flowOk) showToast("Fit-content WebP downloaded"); else showToast("Could not download WebP", "error");
    return;
  }
  if (imageMode === "full") {
    var fullCanvas = document.createElement("canvas");
    fullCanvas.width = Math.round(pageWidthPx() * exportScale); fullCanvas.height = Math.round(pageHeightPx() * pageCount * exportScale);
    var wasLocked = constrainToMargins; constrainToMargins = false;
    var fullCtx = fullCanvas.getContext("2d"); fullCtx.scale(exportScale, exportScale);
    drawUsing(fullCtx, EXPORT_COLORS, true);
    constrainToMargins = wasLocked;
    selectedObject = oldSelectedObject;
    draw();
    var fullOk = !shouldDownload || downloadDataURL(activeFSMFileName("webp"), fullCanvas.toDataURL("image/webp", 0.95));
    if (shouldCopy) copyPNGCanvasToClipboard(fullCanvas).then(function (copied) {
      if (shouldDownload && fullOk && copied) showToast("Full diagram WebP downloaded; image copied");
      else if (shouldDownload && fullOk) showToast("Full diagram WebP downloaded; clipboard copy unavailable");
      else if (copied) showToast("Full diagram image copied");
      else showToast("Could not copy image", "error");
    });
    else if (fullOk) showToast("Full diagram WebP downloaded"); else showToast("Could not download WebP", "error");
    return;
  }
  var firstPageCanvas = null;
  for (var p = 0; p < pageCount; p++) {
    var pageCanvas = document.createElement("canvas");
    pageCanvas.width = Math.round(pageWidthPx() * exportScale);
    pageCanvas.height = Math.round(pageHeightPx() * exportScale);
    var ctx = pageCanvas.getContext("2d");
    ctx.scale(exportScale, exportScale);
    ctx.translate(0, -p * pageHeightPx());
    // The page export uses the same per-column clips as the editor preview.
    drawUsing(ctx, EXPORT_COLORS, false);
    var suffix = pageCount > 1 ? "-" + (p + 1) : "";
    if (p === 0) firstPageCanvas = pageCanvas;
    if (shouldDownload) ok = downloadDataURL(activeFSMFileName("webp").replace(/\.webp$/i, suffix + ".webp"), pageCanvas.toDataURL("image/webp", 0.95)) && ok;
  }
  selectedObject = oldSelectedObject;
  draw();
  if (shouldCopy) copyPNGCanvasToClipboard(firstPageCanvas).then(function (copied) {
    if (shouldDownload && ok && copied) showToast(pageCount > 1 ? pageCount + " WebP pages downloaded; page 1 image copied" : "WebP downloaded; image copied");
    else if (shouldDownload && ok) showToast(pageCount > 1 ? pageCount + " WebP pages downloaded; clipboard copy unavailable" : "WebP downloaded; clipboard copy unavailable");
    else if (copied) showToast(pageCount > 1 ? "Page 1 image copied" : "Image copied");
    else showToast("Could not copy image", "error");
  });
  else if (shouldDownload && ok) showToast(pageCount > 1 ? pageCount + " WebP pages downloaded" : "WebP downloaded");
  else if (shouldDownload) showToast("Could not download WebP", "error");
}

function saveAsSVG() {
  var shouldCopy = exportCopyEnabled(), shouldDownload = exportDownloadEnabled();
  if (!shouldCopy && !shouldDownload) { showToast("Select Copy export, Download export, or both", "error"); return; }
  var exporter = new ExportAsSVG();
  var oldSelectedObject = selectedObject;
  selectedObject = null;
  var imageMode = selectedImageExportMode();
  var wasLocked = constrainToMargins;
  constrainToMargins = ["pages", "region"].indexOf(imageMode) >= 0 && wasLocked;
  drawUsing(exporter, EXPORT_COLORS);
  constrainToMargins = wasLocked;
  selectedObject = oldSelectedObject;
  var svgPaged = imageMode === "pages";
  if (imageMode === "region") {
    var regionPage = selectedImageExportPage();
    var regionColumn = selectedImageExportColumn();
    var regionSvg = exporter.toSVG(pageCount, pageMarginsForExport(), wasLocked, true, regionPage, null, regionColumn);
    var regionSvgOk = !shouldDownload || downloadBlob(selectedImageRegionFileName("svg", { page: regionPage, column: regionColumn }), regionSvg, "image/svg+xml;charset=utf-8");
    Promise.resolve(shouldCopy ? copyToClipboard(regionSvg) : false).then(function (copied) {
      if (shouldDownload && regionSvgOk && copied) showToast("Selected SVG area downloaded and copied");
      else if (shouldDownload && regionSvgOk) showToast("Selected SVG area downloaded");
      else if (shouldDownload) showToast("Could not download SVG", "error");
      else if (copied) showToast("Selected SVG area copied");
      else showToast("Could not copy SVG source", "error");
    });
    draw();
    return;
  }
  if (imageMode === "flow") {
    var fitOptions = flowExportOptions(exportBeforeText(), exportFollowingText(), 96);
    firstSvg = exporter.toSVG(pageCount, pageMarginsForExport(), false, false, null, fitOptions);
    var fitOk = !shouldDownload || downloadBlob(activeFSMFileName("svg"), firstSvg, "image/svg+xml;charset=utf-8");
    Promise.resolve(shouldCopy ? copyToClipboard(firstSvg) : false).then(function (copied) {
      if (shouldDownload && fitOk && shouldCopy && copied) showToast("Fit-content SVG downloaded and copied");
      else if (shouldDownload && fitOk) showToast("Fit-content SVG downloaded");
      else if (shouldDownload) showToast("Could not download SVG", "error");
      else if (copied) showToast("Fit-content SVG copied");
      else showToast("Could not copy SVG source", "error");
    });
    return;
  }
  var ok = true;
  var firstSvg = "";
  if (svgPaged) {
    for (var p = 0; p < pageCount; p++) {
      var pageSvg = exporter.toSVG(pageCount, pageMarginsForExport(), constrainToMargins, true, p);
      if (p === 0) firstSvg = pageSvg;
      var base = activeFSMFileName("svg").replace(/\.svg$/i, "");
      if (shouldDownload) ok = downloadBlob(base + (pageCount > 1 ? "-" + (p + 1) : "") + ".svg", pageSvg, "image/svg+xml;charset=utf-8") && ok;
    }
  } else {
    firstSvg = exporter.toSVG(pageCount, pageMarginsForExport(), false, false);
    if (shouldDownload) ok = downloadBlob(activeFSMFileName("svg"), firstSvg, "image/svg+xml;charset=utf-8");
  }
  Promise.resolve(shouldCopy ? copyToClipboard(firstSvg) : false).then(function (copied) {
    if (shouldDownload && ok && shouldCopy && copied) showToast(svgPaged && pageCount > 1 ? "SVG pages downloaded; page 1 source copied" : "SVG downloaded and source copied");
    else if (shouldDownload && ok) showToast(svgPaged && pageCount > 1 ? "SVG pages downloaded" : "SVG downloaded");
    else if (shouldDownload) showToast("Could not download SVG", "error");
    else if (copied) showToast(svgPaged && pageCount > 1 ? "SVG page 1 source copied" : "SVG source copied");
    else showToast("Could not copy SVG source", "error");
  });
}

async function saveAsLaTeX() {
  var shouldCopy = exportCopyEnabled(), shouldDownload = exportDownloadEnabled();
  if (!shouldCopy && !shouldDownload) { showToast("Select Copy export, Download export, or both", "error"); return; }
  if (hasTypstLabelsForLatexExport()) {
    showToast("Loading Typst-to-LaTeX converter…");
    try {
      await prepareTylaxForLatexExport();
    } catch (error) {
      console.error("Could not load Tylax WebAssembly converter", error);
      showToast("Could not load Tylax; LaTeX export was cancelled", "error");
      return;
    }
  }
  var exporter = new ExportAsLaTeX();
  var oldSelectedObject = selectedObject;
  selectedObject = null;
  var twoColumnExport = typeof pageColumnCount === "function" && pageColumnCount() === 2;
  var latexFlow = exportFlow() || twoColumnExport;
  var wasLocked = constrainToMargins; constrainToMargins = (exportPaged() || latexFlow) && wasLocked;
  drawUsing(exporter, EXPORT_COLORS);
  constrainToMargins = wasLocked;
  selectedObject = oldSelectedObject;
  var texFlowOptions = latexFlow ? flowExportOptions(exportBeforeText(), exportFollowingText(), 96) : null;
  var texData = exporter.toLaTeX(snapshotJSON(), exportStandalone(), pageCount, pageMarginsForExport(), constrainToMargins, latexFlow ? "flow" : exportPaged(), exportFollowingText(), texFlowOptions, exportBeforeText());
  var downloaded = !shouldDownload || downloadBlob(activeFSMFileName("tex"), texData, "text/plain;charset=utf-8");
  Promise.resolve(shouldCopy ? copyToClipboard(texData) : false).then(function (copied) {
    if (shouldDownload && downloaded && shouldCopy && copied) showToast("LaTeX downloaded and copied");
    else if (shouldDownload && downloaded) showToast("LaTeX downloaded");
    else if (shouldDownload) showToast("Could not download LaTeX", "error");
    else if (copied) showToast("LaTeX copied to clipboard");
    else showToast("Could not copy — clipboard blocked", "error");
  });
}

function rejectUnweightedMachineExport(model, type, backend) {
  var status = automataWeightStatus(model, type);
  if (!status.valid) {
    showToast("Enter finite numeric weights for " + status.invalid.join(", ") + ".", "error");
    return true;
  }
  if (status.hasNonzero) {
    showToast(backend + " export is unweighted and cannot preserve non-zero weights. Use weighted PyFoma export or set the weights to 0.", "error");
    return true;
  }
  return false;
}

function saveAsPyFoma() {
  var type = automataSelectedType();
  if (["nfa", "dfa", "moore", "mealy"].indexOf(type) < 0) {
    showToast("Select NFA, DFA, Moore, or Mealy in Machine properties for PyFoma export", "error");
    return false;
  }
  var model = automataBuildModel(), report = automataAnalyze(model, type, automataAlphabet(model));
  if (!report.valid) {
    showToast("Fix the automaton property errors before PyFoma export", "error");
    return false;
  }
  var weightToggle = document.getElementById("pyfoma-include-weights"), includeWeights = !!(weightToggle && weightToggle.checked);
  var weightStatus = automataWeightStatus(model, type);
  if (!weightStatus.valid) {
    showToast("Enter finite numeric weights for " + weightStatus.invalid.join(", ") + ".", "error");
    return false;
  }
  if (!includeWeights && rejectUnweightedMachineExport(model, type, "Unweighted PyFoma")) return false;
  var source;
  try {
    source = new ExportAsPyFoma().toPyFoma(model, type, includeWeights, snapshotJSON());
  } catch (error) {
    showToast("Could not export PyFoma: " + error.message, "error");
    return false;
  }
  var shouldCopy = exportCopyEnabled(), shouldDownload = exportDownloadEnabled();
  if (!shouldCopy && !shouldDownload) {
    showToast("Select Copy export, Download export, or both", "error");
    return false;
  }
  var downloaded = !shouldDownload || downloadBlob(activeFSMFileName("py"), source, "text/x-python;charset=utf-8");
  Promise.resolve(shouldCopy ? copyToClipboard(source) : false).then(function (copied) {
    if (shouldDownload && downloaded && shouldCopy && copied) showToast("PyFoma script downloaded and copied");
    else if (shouldDownload && downloaded && shouldCopy) showToast("PyFoma downloaded; clipboard copy unavailable", "error");
    else if (shouldDownload && downloaded) showToast("PyFoma script downloaded");
    else if (shouldDownload && shouldCopy && copied) showToast("Could not download PyFoma script; source copied", "error");
    else if (shouldDownload) showToast("Could not download PyFoma script", "error");
    else if (copied) showToast("PyFoma script copied to clipboard");
    else showToast("Could not copy PyFoma script", "error");
  });
  return true;
}

function saveAsPyformlang() {
  var type = automataSelectedType();
  if (["nfa", "dfa", "moore", "mealy"].indexOf(type) < 0) {
    showToast("Select NFA, DFA, Moore, or Mealy in Machine properties for Pyformlang export", "error");
    return false;
  }
  var model = automataBuildModel(), report = automataAnalyze(model, type, automataAlphabet(model));
  if (!report.valid) {
    showToast("Fix the automaton property errors before Pyformlang export", "error");
    return false;
  }
  if (rejectUnweightedMachineExport(model, type, "Pyformlang")) return false;
  var source;
  try {
    source = new ExportAsPyformlang().toPyformlang(model, type, snapshotJSON(),
      sourceRegex && sourceRegexSyntax ? { expression: sourceRegex, syntax: sourceRegexSyntax } : null);
  } catch (error) {
    showToast("Could not export Pyformlang automaton: " + error.message, "error");
    return false;
  }
  var shouldCopy = exportCopyEnabled(), shouldDownload = exportDownloadEnabled();
  if (!shouldCopy && !shouldDownload) {
    showToast("Select Copy export, Download export, or both", "error");
    return false;
  }
  var downloaded = !shouldDownload || downloadBlob(activeFSMFileName("py").replace(/\.py$/i, "-pyformlang.py"), source, "text/x-python;charset=utf-8");
  Promise.resolve(shouldCopy ? copyToClipboard(source) : false).then(function (copied) {
    if (shouldDownload && downloaded && shouldCopy && copied) showToast("Pyformlang script downloaded and copied");
    else if (shouldDownload && downloaded && shouldCopy) showToast("Pyformlang downloaded; clipboard copy unavailable", "error");
    else if (shouldDownload && downloaded) showToast("Pyformlang script downloaded");
    else if (shouldDownload && shouldCopy && copied) showToast("Could not download Pyformlang script; source copied", "error");
    else if (shouldDownload) showToast("Could not download Pyformlang script", "error");
    else if (copied) showToast("Pyformlang script copied to clipboard");
    else showToast("Could not copy Pyformlang script", "error");
  });
  return true;
}

function saveAsLean4() {
  var type = automataSelectedType();
  if (["nfa", "dfa", "moore", "mealy"].indexOf(type) < 0) {
    showToast("Select NFA, DFA, Moore, or Mealy in Machine properties for Lean 4 export", "error");
    return false;
  }
  var model = automataBuildModel(), alphabet = automataAlphabet(model), report = automataAnalyze(model, type, alphabet);
  if (!report.valid) {
    showToast("Fix the machine property errors before Lean 4 export", "error");
    return false;
  }
  if (rejectUnweightedMachineExport(model, type, "Lean 4")) return false;
  var source;
  try {
    source = new ExportAsLean4().toLean4(model, type, alphabet, snapshotJSON());
  } catch (error) {
    showToast("Could not export Lean 4 source: " + error.message, "error");
    return false;
  }
  var shouldCopy = exportCopyEnabled(), shouldDownload = exportDownloadEnabled();
  if (!shouldCopy && !shouldDownload) {
    showToast("Select Copy export, Download export, or both", "error");
    return false;
  }
  var downloaded = !shouldDownload || downloadBlob(activeFSMFileName("lean"), source, "text/plain;charset=utf-8");
  Promise.resolve(shouldCopy ? copyToClipboard(source) : false).then(function (copied) {
    if (shouldDownload && downloaded && shouldCopy && copied) showToast("Lean 4 file downloaded and copied");
    else if (shouldDownload && downloaded && shouldCopy) showToast("Lean 4 file downloaded; clipboard copy unavailable", "error");
    else if (shouldDownload && downloaded) showToast("Lean 4 file downloaded");
    else if (shouldDownload && shouldCopy && copied) showToast("Could not download Lean 4 file; source copied", "error");
    else if (shouldDownload) showToast("Could not download Lean 4 file", "error");
    else if (copied) showToast("Lean 4 source copied to clipboard");
    else showToast("Could not copy Lean 4 source", "error");
  });
  return true;
}

function saveAsSmt2() {
  var type = automataSelectedType();
  if (["nfa", "dfa", "moore", "mealy"].indexOf(type) < 0) {
    showToast("Select NFA, DFA, Moore, or Mealy in Machine properties for SMT-LIB2 export", "error");
    return false;
  }
  var model = automataBuildModel(), alphabet = automataAlphabet(model), report = automataAnalyze(model, type, alphabet);
  if (!report.valid) {
    showToast("Fix the machine property errors before SMT-LIB2 export", "error");
    return false;
  }
  if (rejectUnweightedMachineExport(model, type, "SMT-LIB2")) return false;
  var source;
  try {
    source = new ExportAsSmt2().toSmt2(model, type, alphabet, snapshotJSON());
  } catch (error) {
    showToast("Could not export SMT-LIB2 source: " + error.message, "error");
    return false;
  }
  var shouldCopy = exportCopyEnabled(), shouldDownload = exportDownloadEnabled();
  if (!shouldCopy && !shouldDownload) {
    showToast("Select Copy export, Download export, or both", "error");
    return false;
  }
  var downloaded = !shouldDownload || downloadBlob(activeFSMFileName("smt2"), source, "text/plain;charset=utf-8");
  Promise.resolve(shouldCopy ? copyToClipboard(source) : false).then(function (copied) {
    if (shouldDownload && downloaded && shouldCopy && copied) showToast("SMT-LIB2 file downloaded and copied");
    else if (shouldDownload && downloaded && shouldCopy) showToast("SMT-LIB2 file downloaded; clipboard copy unavailable", "error");
    else if (shouldDownload && downloaded) showToast("SMT-LIB2 file downloaded");
    else if (shouldDownload && shouldCopy && copied) showToast("Could not download SMT-LIB2 file; source copied", "error");
    else if (shouldDownload) showToast("Could not download SMT-LIB2 file", "error");
    else if (copied) showToast("SMT-LIB2 source copied to clipboard");
    else showToast("Could not copy SMT-LIB2 source", "error");
  });
  return true;
}

function saveAsJff() {
  var type = automataSelectedType();
  if (["nfa", "dfa", "moore", "mealy"].indexOf(type) < 0) {
    showToast("Select NFA, DFA, Moore, or Mealy in Machine properties for JFLAP (.jff) export", "error");
    return false;
  }
  var model = automataBuildModel(), alphabet = automataAlphabet(model), report = automataAnalyze(model, type, alphabet);
  if (!report.valid) {
    showToast("Fix the machine property errors before JFLAP (.jff) export", "error");
    return false;
  }
  if (rejectUnweightedMachineExport(model, type, "JFLAP (.jff)")) return false;
  var source;
  try {
    source = new ExportAsJff().toJff(model, type, alphabet, snapshotJSON());
  } catch (error) {
    showToast("Could not export JFLAP (.jff) source: " + error.message, "error");
    return false;
  }
  var shouldCopy = exportCopyEnabled(), shouldDownload = exportDownloadEnabled();
  if (!shouldCopy && !shouldDownload) {
    showToast("Select Copy export, Download export, or both", "error");
    return false;
  }
  var downloaded = !shouldDownload || downloadBlob(activeFSMFileName("jff"), source, "application/xml;charset=utf-8");
  Promise.resolve(shouldCopy ? copyToClipboard(source) : false).then(function (copied) {
    if (shouldDownload && downloaded && shouldCopy && copied) showToast("JFLAP (.jff) file downloaded and copied");
    else if (shouldDownload && downloaded && shouldCopy) showToast("JFLAP (.jff) file downloaded; clipboard copy unavailable", "error");
    else if (shouldDownload && downloaded) showToast("JFLAP (.jff) file downloaded");
    else if (shouldDownload && shouldCopy && copied) showToast("Could not download JFLAP (.jff) file; source copied", "error");
    else if (shouldDownload) showToast("Could not download JFLAP (.jff) file", "error");
    else if (copied) showToast("JFLAP (.jff) source copied to clipboard");
    else showToast("Could not copy JFLAP (.jff) source", "error");
  });
  return true;
}

function captionFontSize() {
  return styleStateFontSize;
}

function measureCaptionItem(type, forCanvasPreview) {
  if (typeof diagramCaptionItems !== "function") return null;
  var item = diagramCaptionItems(forCanvasPreview).filter(function (caption) { return caption.type === type; })[0];
  if (!item) return null;
  var lines = String(item.text).split(/\r?\n/);
  var pos = { x: item.x, y: item.y };
  var fontSize = captionFontSize();
  var lineHeight = fontSize * 1.3;
  var maxW = 0;
  if (typeof canvas !== "undefined" && canvas && canvas.getContext) {
    var ctx = canvas.getContext("2d");
    ctx.save();
    ctx.font = styleFontCSS(fontSize);
    lines.forEach(function (line) { maxW = Math.max(maxW, ctx.measureText(line).width); });
    ctx.restore();
  } else {
    lines.forEach(function (line) { maxW = Math.max(maxW, line.length * fontSize * 0.6); });
  }
  var totalH = lines.length * lineHeight;
  return { type: type, text: item.text, lines: lines, x: pos.x, y: pos.y, width: maxW, height: totalH, fontSize: fontSize, lineHeight: lineHeight };
}

function captionHitAtPoint(x, y) {
  var items = typeof diagramCaptionItems === "function" ? diagramCaptionItems(true) : [];
  var padX = 10, padY = 6;
  for (var i = items.length - 1; i >= 0; i--) {
    var box = measureCaptionItem(items[i].type, true);
    if (box && x >= box.x - box.width / 2 - padX && x <= box.x + box.width / 2 + padX &&
      y >= box.y - box.height / 2 - padY && y <= box.y + box.height / 2 + padY) return box;
  }
  return null;
}

function drawDiagramCaption(c, colors, editorContext) {
  var items = typeof diagramCaptionItems === "function" ? diagramCaptionItems(editorContext) : [];
  items.forEach(function (item) {
    var box = measureCaptionItem(item.type, editorContext);
    if (!box) return;
    c.save();
    c.fillStyle = colors.fg;
    c.strokeStyle = colors.fg;
    var selected = editorContext && selectedCaption === item.type;
    if (selected) {
      c.strokeStyle = colors.selected;
      c.lineWidth = 1;
      if (typeof c.setLineDash === "function") c.setLineDash([4, 3]);
      c.strokeRect(box.x - box.width / 2 - 8, box.y - box.height / 2 - 5, box.width + 16, box.height + 10);
    }
    box.lines.forEach(function (line, i) {
      var ly = box.y + (i - (box.lines.length - 1) / 2) * box.lineHeight;
      if (typeof c.fillCaptionText === "function") c.fillCaptionText(line, box.x, ly, box.fontSize);
      else if (typeof c.fillText === "function") {
        c.font = styleFontCSS(box.fontSize);
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(line, box.x, ly);
      }
    });
    if (selected && textEntryActive && caretVisible && canvasHasFocus() && document.hasFocus() && typeof c.fillText === "function") {
      var lastLine = box.lines[box.lines.length - 1] || "";
      c.font = styleFontCSS(box.fontSize);
      var caretX = box.x + c.measureText(lastLine).width / 2 + 1;
      var caretY = box.y + (box.lines.length - 1) * box.lineHeight / 2;
      c.beginPath();
      c.moveTo(caretX, caretY - box.fontSize / 2);
      c.lineTo(caretX, caretY + box.fontSize / 2);
      c.stroke();
    }
    c.restore();
  });
}

function saveAsDOT(style) {
  style = style === "pyformlang" ? "pyformlang" : "pyfoma";
  var type = automataSelectedType();
  var model = automataBuildModel();
  if (!model.nodes.length) {
    showToast("Add at least one state before exporting DOT", "error");
    return false;
  }
  if (rejectUnweightedMachineExport(model, type, "DOT")) return false;
  var alphabet = automataAlphabet(model);
  var captionLines = typeof diagramCaptionLines === "function" ? diagramCaptionLines() : [];
  var source;
  try {
    source = new ExportAsDOT().toDOT(style, model, type, alphabet, captionLines, snapshotJSON());
  } catch (error) {
    showToast("Could not export DOT: " + error.message, "error");
    return false;
  }
  var shouldCopy = exportCopyEnabled(), shouldDownload = exportDownloadEnabled();
  if (!shouldCopy && !shouldDownload) {
    showToast("Select Copy export, Download export, or both", "error");
    return false;
  }
  var suffix = style === "pyformlang" ? "-pyformlang.dot" : "-pyfoma.dot";
  var downloaded = !shouldDownload || downloadBlob(activeFSMFileName("dot").replace(/\.dot$/i, suffix), source, "text/vnd.graphviz;charset=utf-8");
  Promise.resolve(shouldCopy ? copyToClipboard(source) : false).then(function (copied) {
    var label = style === "pyformlang" ? "DOT (Pyformlang)" : "DOT (PyFoma)";
    if (shouldDownload && downloaded && shouldCopy && copied) showToast(label + " downloaded and copied");
    else if (shouldDownload && downloaded && shouldCopy) showToast(label + " downloaded; clipboard copy unavailable", "error");
    else if (shouldDownload && downloaded) showToast(label + " downloaded");
    else if (shouldDownload && shouldCopy && copied) showToast("Could not download " + label + "; source copied", "error");
    else if (shouldDownload) showToast("Could not download " + label, "error");
    else if (copied) showToast(label + " copied to clipboard");
    else showToast("Could not copy " + label, "error");
  });
  return true;
}

function saveAsTypst() {
  var shouldCopy = exportCopyEnabled(), shouldDownload = exportDownloadEnabled();
  if (!shouldCopy && !shouldDownload) { showToast("Select Copy export, Download export, or both", "error"); return; }
  var exporter = new ExportAsTypst();
  var oldSelectedObject = selectedObject;
  selectedObject = null;
  var wasLocked = constrainToMargins;
  var flowHasText = !!String(exportBeforeText() || "").trim() || !!String(exportFollowingText() || "").trim();
  var twoColumnExport = typeof pageColumnCount === "function" && pageColumnCount() === 2;
  var typstFlow = exportFlow() || twoColumnExport;
  constrainToMargins = (exportPaged() || (typstFlow && (!flowHasText || twoColumnExport))) && wasLocked;
  drawUsing(exporter, EXPORT_COLORS);
  constrainToMargins = wasLocked;
  selectedObject = oldSelectedObject;
  var json = snapshotJSON();
  if (typeof json !== "string") json = JSON.stringify(json);
  var typFlowOptions = typstFlow ? flowExportOptions(exportBeforeText(), exportFollowingText(), 96) : null;
  var typData = exporter.toTypst(json, exportStandalone(), pageCount, pageMarginsForExport(), constrainToMargins, typstFlow ? "flow" : exportPaged(), exportFollowingText(), typFlowOptions, exportBeforeText());
  var downloaded = !shouldDownload || downloadBlob(activeFSMFileName("typ"), typData, "text/plain;charset=utf-8");
  Promise.resolve(shouldCopy ? copyToClipboard(typData) : false).then(function (copied) {
    if (shouldDownload && downloaded && shouldCopy && copied) showToast("Typst downloaded and copied");
    else if (shouldDownload && downloaded) showToast("Typst downloaded");
    else if (shouldDownload) showToast("Could not download Typst", "error");
    else if (copied) showToast("Typst copied to clipboard");
    else showToast("Could not copy Typst", "error");
  });
}
