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

function drawText(c, originalText, x, y, angleOrNull, isSelected, labelMode, interpretLineBreaks, sourceText) {
  // State and arrow labels can contain actual newlines or mode-specific escape sequences.
  var fontSize = angleOrNull == null ? styleStateFontSize : styleLinkFontSize;
  var source = sourceText == null ? originalText : sourceText;
  var canvasContext = typeof c.drawImage === "function" && !("advancedFillText" in c);
  var preview = canvasContext && typeof labelCompilerCheck === "function"
    ? labelCompilerCheck(source, labelMode || "latex", interpretLineBreaks) : null;
  var layout = labelCanvasLayout(originalText, labelMode, interpretLineBreaks, sourceText,
    !("advancedFillText" in c), !!(preview && preview.state === "invalid"));
  var displayText = layout.text, lines = layout.lines, lineSegments = layout.segments;
  var showPreview = preview && preview.state !== "invalid" && source === originalText;
  var widths = [], heights = [], width = 0, totalHeight = 0;
  for (var li = 0; li < lines.length; li++) {
    var image = showPreview && preview.entries[li] && preview.entries[li].image && preview.entries[li];
    widths.push(image ? image.image.width / image.scale * fontSize / 24 : richTextWidth(c, lineSegments[li], fontSize));
    heights.push(image ? Math.max(fontSize * 1.15, image.image.height / image.scale * fontSize / 24) : fontSize * 1.15);
    totalHeight += heights[li];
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
    var halfLabelHeight = Math.max(fontSize / 2, totalHeight / 2) + 3;
    var firstPageMargins = marginsForPage(0);
    var firstPageOrigin = pageOrigin(0);
    var printableLeft = firstPageOrigin.x + firstPageMargins.left * PX_PER_INCH;
    var printableRight = firstPageOrigin.x + pageWidthPx() - firstPageMargins.right * PX_PER_INCH;
    var printableWidth = Math.max(0, printableRight - printableLeft);
    var clampedHalfWidth = Math.min(halfLabelWidth, printableWidth / 2);
    var bestLabel = null;
    for (var page = 0; page < pageCount; page++) {
      var pageMarginsHere = marginsForPage(page);            // each page can have its own margins
      var pageOriginHere = pageOrigin(page);
      printableLeft = pageOriginHere.x + pageMarginsHere.left * PX_PER_INCH;
      printableRight = pageOriginHere.x + pageWidthPx() - pageMarginsHere.right * PX_PER_INCH;
      printableWidth = Math.max(0, printableRight - printableLeft);
      clampedHalfWidth = Math.min(halfLabelWidth, printableWidth / 2);
      var top = pageOriginHere.y + pageMarginsHere.top * PX_PER_INCH;
      var bottom = pageOriginHere.y + pageHeightPx() - pageMarginsHere.bottom * PX_PER_INCH;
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
  var lineTop = -totalHeight / 2;
  for (var line = 0; line < lines.length; line++) {
    var offset = lineTop + heights[line] / 2;
    lineTop += heights[line];
    var lineX = centerX, lineY = y + offset;
    if (angleOrNull != null) {
      lineX -= Math.sin(angleOrNull) * offset;
      lineY = y + Math.cos(angleOrNull) * offset;
    }
    if ("advancedFillText" in c) {
      c.advancedFillText(lines[line], lines[line], lineX, lineY, angleOrNull, labelMode);
    } else if (showPreview && preview.entries[line] && preview.entries[line].image) {
      var entry = preview.entries[line];
      var imageHeight = entry.image.height / entry.scale * fontSize / 24;
      c.drawImage(labelPreviewColoredImage(entry, c.fillStyle), lineX - widths[line] / 2, lineY - imageHeight / 2, widths[line], imageHeight);
      if (line === lines.length - 1) { lastCaretX = lineX + widths[line] / 2; lastCaretY = lineY; }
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
var selectedLinks = [];
var marqueeStart = null;
var marqueeEnd = null;
var multiDragOffsets = null;
var currentLink = null; // a Link
var movingObject = false;
var originalClick;

function isNodeSelected(node) {
  return node == selectedObject || (selectedNodes.length > 0 && selectedNodes.indexOf(node) >= 0);
}

function isDiagramObjectSelected(obj) {
  return obj === selectedObject || selectedNodes.indexOf(obj) >= 0 || selectedLinks.indexOf(obj) >= 0;
}

function selectDiagramObject(obj, additive) {
  var items = additive ? selectedNodes.concat(selectedLinks) : [];
  if (additive && selectedObject && items.indexOf(selectedObject) < 0) items.push(selectedObject);
  var index = items.indexOf(obj);
  if (additive && index >= 0) items.splice(index, 1);
  else if (obj) items.push(obj);
  selectedNodes = items.filter(function (item) { return item instanceof Node; });
  selectedLinks = items.filter(function (item) { return !(item instanceof Node); });
  selectedObject = items.length ? items[items.length - 1] : null;
  selectedCaption = null;
  textEntryActive = false;
}

function getDrawColors() {
  try {
    var s = getComputedStyle(document.body);
    var fg = (s.getPropertyValue("--canvas-fg") || "").trim();
    var sel = (s.getPropertyValue("--canvas-selected") || "").trim();
    var state = styleStateColor || fg || "black";
    return { fg: state, state: state, arrow: styleArrowColor || fg || "black", selected: sel || "blue" };
  } catch (e) {
    var fallback = styleStateColor || "black";
    return { fg: fallback, state: fallback, arrow: styleArrowColor || "black", selected: "blue" };
  }
}

function exportColorTheme() {
  var input = document.getElementById("export-color-theme");
  return input && input.value === "dark" ? "dark" : "light";
}

function exportBackgroundColor() {
  return exportColorTheme() === "dark" ? "black" : "white";
}

function exportTextColor() {
  return exportColorTheme() === "dark" ? "white" : "black";
}

function getExportColors() {
  var state = styleStateColor || exportTextColor();
  return { fg: state, state: state, arrow: styleArrowColor || exportTextColor(), selected: exportTextColor() };
}

function fillExportBackground(imageCanvas) {
  var ctx = imageCanvas.getContext("2d");
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = exportBackgroundColor();
  ctx.fillRect(0, 0, imageCanvas.width, imageCanvas.height);
  ctx.restore();
}

function diagramScalePoint(x, y, factor) {
  var centerX = canvasWidthPx() / 2;
  var centerY = canvasHeightPx() / 2;
  return {
    x: centerX + (x - centerX) * factor,
    y: centerY + (y - centerY) * factor,
  };
}

function scaledCurvePoint(point, factor) {
  if (!point || typeof point !== "object") return point;
  var scaled = {};
  Object.keys(point).forEach(function (key) {
    var value = point[key];
    if (key === "perpendicular" && typeof value === "number") scaled[key] = value * factor;
    else if (value && typeof value === "object") scaled[key] = scaledCurvePoint(value, factor);
    else scaled[key] = value;
  });
  return scaled;
}

function withDiagramScale(callback) {
  var factor = typeof styleDiagramScale === "number" && isFinite(styleDiagramScale) ? styleDiagramScale : 1;
  if (factor === 1) return callback();

  var originalNodes = nodes.map(function (node) { return { node: node, x: node.x, y: node.y }; });
  var originalLinks = links.concat(currentLink ? [currentLink] : []).map(function (link) {
    if (link && typeof link._ensureCurvePoints === "function" && (link.curvePoints || link.perpendicularPart)) link._ensureCurvePoints();
    return {
      link: link,
      labelDx: link && link.labelDx,
      labelDy: link && link.labelDy,
      deltaX: link && link.deltaX,
      deltaY: link && link.deltaY,
      perpendicularPart: link && link.perpendicularPart,
      curvePoints: link && link.curvePoints,
      from: link && link.from,
      to: link && link.to,
    };
  });
  var originalCaptions = {};
  ["captionX", "captionY", "captionAlphabetX", "captionAlphabetY", "captionLanguageX", "captionLanguageY"].forEach(function (key) {
    if (typeof window !== "undefined" && typeof window[key] === "number") originalCaptions[key] = window[key];
  });
  var originalMarquee = {
    start: marqueeStart,
    end: marqueeEnd,
  };
  var sizes = {
    nodeRadius: nodeRadius,
    stateFont: styleStateFontSize,
    linkFont: styleLinkFontSize,
    stateLine: styleStateLineWidth,
    line: styleLineWidth,
    arrow: styleArrowSize,
  };
  try {
    originalNodes.forEach(function (entry) {
      var point = diagramScalePoint(entry.x, entry.y, factor);
      entry.node.x = point.x;
      entry.node.y = point.y;
    });
    originalLinks.forEach(function (entry) {
      var link = entry.link;
      if (!link) return;
      if (typeof entry.labelDx === "number") link.labelDx = entry.labelDx * factor;
      if (typeof entry.labelDy === "number") link.labelDy = entry.labelDy * factor;
      if (typeof entry.deltaX === "number") link.deltaX = entry.deltaX * factor;
      if (typeof entry.deltaY === "number") link.deltaY = entry.deltaY * factor;
      if (typeof entry.perpendicularPart === "number") link.perpendicularPart = entry.perpendicularPart * factor;
      if (Array.isArray(entry.curvePoints)) link.curvePoints = entry.curvePoints.map(function (point) { return scaledCurvePoint(point, factor); });
      if (entry.from && typeof entry.from.x === "number" && typeof entry.from.y === "number") {
        link.from = diagramScalePoint(entry.from.x, entry.from.y, factor);
      }
      if (entry.to && typeof entry.to.x === "number" && typeof entry.to.y === "number") {
        link.to = diagramScalePoint(entry.to.x, entry.to.y, factor);
      }
    });
    [
      ["captionX", "captionY"],
      ["captionAlphabetX", "captionAlphabetY"],
      ["captionLanguageX", "captionLanguageY"],
    ].forEach(function (pair) {
      if (typeof window[pair[0]] !== "number" || typeof window[pair[1]] !== "number") return;
      var point = diagramScalePoint(window[pair[0]], window[pair[1]], factor);
      window[pair[0]] = point.x;
      window[pair[1]] = point.y;
    });
    if (marqueeStart) marqueeStart = diagramScalePoint(marqueeStart.x, marqueeStart.y, factor);
    if (marqueeEnd) marqueeEnd = diagramScalePoint(marqueeEnd.x, marqueeEnd.y, factor);
    nodeRadius *= factor;
    styleStateFontSize *= factor;
    styleLinkFontSize *= factor;
    styleStateLineWidth *= factor;
    styleLineWidth *= factor;
    styleArrowSize *= factor;
    return callback();
  } finally {
    originalNodes.forEach(function (entry) { entry.node.x = entry.x; entry.node.y = entry.y; });
    originalLinks.forEach(function (entry) {
      var link = entry.link;
      if (!link) return;
      link.labelDx = entry.labelDx;
      link.labelDy = entry.labelDy;
      if ("deltaX" in link) link.deltaX = entry.deltaX;
      if ("deltaY" in link) link.deltaY = entry.deltaY;
      if ("perpendicularPart" in link) link.perpendicularPart = entry.perpendicularPart;
      if ("curvePoints" in link) link.curvePoints = entry.curvePoints;
      if ("from" in link) link.from = entry.from;
      if ("to" in link) link.to = entry.to;
    });
    Object.keys(originalCaptions).forEach(function (key) { window[key] = originalCaptions[key]; });
    marqueeStart = originalMarquee.start;
    marqueeEnd = originalMarquee.end;
    nodeRadius = sizes.nodeRadius;
    styleStateFontSize = sizes.stateFont;
    styleLinkFontSize = sizes.linkFont;
    styleStateLineWidth = sizes.stateLine;
    styleLineWidth = sizes.line;
    styleArrowSize = sizes.arrow;
  }
}

function drawUsing(c, colors, ignoreMarginClip, preserveCanvas) {
  return withDiagramScale(function () {
    drawUsingUnscaled(c, colors, ignoreMarginClip, preserveCanvas);
  });
}

function drawUsingUnscaled(c, colors, ignoreMarginClip, preserveCanvas) {
  colors = colors || getDrawColors();
  var editorContext = c.canvas === canvas && typeof c.scale === "function";
  var ratio = editorContext && typeof editorPixelRatio === "function" ? editorPixelRatio() : 1;
  if (!preserveCanvas) c.clearRect(0, 0, canvas.width, canvas.height);
  c.save();
  if (editorContext) c.scale(ratio, ratio);
  c.translate(0.5, 0.5);

  function drawNode(node, xPosition, yOffset) {
    c.lineWidth = styleStateLineWidth;
    c.fillStyle = c.strokeStyle = editorContext && isNodeSelected(node) ? colors.selected : (colors.state || colors.fg);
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
  function drawNodeOnPage(node, page, offsetX, offsetY, pgMargins) {
    var positionedNode = {
      x: node.x + offsetX,
      y: node.y + offsetY,
      text: node.text,
      labelMode: node.labelMode,
    };
    var copies = constrainToMargins && typeof nodeColumnCopies === "function"
      ? nodeColumnCopies(positionedNode, page, pgMargins)
      : [{ x: positionedNode.x, columnIndex: null }];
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
      drawNode(node, copy.x, offsetY);
      if (canvasClip) c.restore();
      else if (backendClip && typeof c.endColumnNodeClip === "function") c.endColumnNodeClip();
    });
  }
  if (constrainToMargins) {
    var ph = pageHeightPx();
    var pw = pageWidthPx();
    var horizontal = pagesLayOutHorizontally();
    for (var page = 0; page < pageCount; page++) {
      var pgMargins = marginsForPage(page);
      var origin = pageOrigin(page);
      var topInset = pgMargins.top * PX_PER_INCH;
      var bottomInset = pgMargins.bottom * PX_PER_INCH;
      if (typeof c.beginNodeClip === "function") {
        c.beginNodeClip(page, pgMargins, PX_PER_INCH, pageWidthPx(), ph);
      } else if (typeof c.rect === "function" && typeof c.clip === "function") {
        c.save();
        c.beginPath();
        var nodeClipRects = typeof printableColumnRects === "function"
          ? printableColumnRects(page, pgMargins)
          : [{ x: origin.x + pgMargins.left * PX_PER_INCH, y: origin.y + topInset,
               width: pageWidthPx() - (pgMargins.left + pgMargins.right) * PX_PER_INCH,
               height: ph - topInset - bottomInset }];
        nodeClipRects.forEach(function (rect) { c.rect(rect.x, rect.y, rect.width, rect.height); });
        c.clip();
      }
      for (var i = 0; i < nodes.length; i++) {
        var node = nodes[i];
        var reach = Math.max(nodeRadius, styleStateFontSize * 0.75) + 2;
        drawNodeOnPage(node, page, 0, 0, pgMargins); // the state’s ordinary position on this page
        if (page > 0) {
          var prevMargins = marginsForPage(page - 1);
          var priorEdge = horizontal
            ? page * pw - prevMargins.right * PX_PER_INCH
            : page * ph - prevMargins.bottom * PX_PER_INCH;
          var nodeEdge = horizontal ? node.x : node.y;
          if (Math.abs(nodeEdge - priorEdge) <= reach) {
            if (horizontal) drawNodeOnPage(node, page, (prevMargins.right + pgMargins.left) * PX_PER_INCH, 0, pgMargins);
            else drawNodeOnPage(node, page, 0, (prevMargins.bottom + pgMargins.top) * PX_PER_INCH, pgMargins);
          }
        }
        if (page + 1 < pageCount) {
          var nextMargins = marginsForPage(page + 1);
          var nextEdge = horizontal
            ? (page + 1) * pw + nextMargins.left * PX_PER_INCH
            : (page + 1) * ph + nextMargins.top * PX_PER_INCH;
          var nodeEdge = horizontal ? node.x : node.y;
          if (Math.abs(nodeEdge - nextEdge) <= reach) {
            if (horizontal) drawNodeOnPage(node, page, -(pgMargins.right + nextMargins.left) * PX_PER_INCH, 0, pgMargins);
            else drawNodeOnPage(node, page, 0, -(pgMargins.bottom + nextMargins.top) * PX_PER_INCH, pgMargins);
          }
        }
      }
      if (typeof c.endNodeClip === "function") c.endNodeClip();
      else if (typeof c.rect === "function" && typeof c.clip === "function") c.restore();
    }
  } else {
    for (var j = 0; j < nodes.length; j++) drawNode(nodes[j], nodes[j].x, 0);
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
          : [{ x: pageOrigin(clipPage).x + pgClip.left * PX_PER_INCH, y: pageOrigin(clipPage).y + pgClip.top * PX_PER_INCH,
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
      editorContext && isDiagramObjectSelected(links[i]) ? colors.selected : (colors.arrow || colors.fg);
    links[i].draw(c);
  }
  if (currentLink != null) {
    c.lineWidth = styleLineWidth;
    c.fillStyle = c.strokeStyle = colors.arrow || colors.fg;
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
  var width = canvasWidthPx(), height = canvasHeightPx();
  var probe = document.createElement("canvas");
  probe.width = width; probe.height = height;
  var ctx = probe.getContext("2d", { willReadFrequently: true });
  var wasLocked = constrainToMargins, oldSelected = selectedObject;
  constrainToMargins = false; selectedObject = null;
  try { drawUsing(ctx, getExportColors(), true, true); }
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
      var origin = pageOrigin(p);
      ctx.translate(-origin.x, -origin.y);
      drawUsing(ctx, getExportColors(), !respectMargins, true);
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
  var contentWidth = bounds.width || Math.max(1, canvasWidthPx() - (margins.left + margins.right) * PX_PER_INCH);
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
  ctx.fillStyle = exportTextColor();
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
  try { drawUsing(ctx, getExportColors(), true, true); }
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
    var page = typeof pageIndexForPosition === "function" ? pageIndexForPosition(node.x, node.y) : 0;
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
          autoCurveBidirectionalLink(completedLink, links, nodeRadius);
          links.push(completedLink);
          selectedObject = completedLink;
          selectedNodes = [];
          selectedLinks = [];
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
        if (!(links[hi] instanceof Link)) continue;
        var handleIndex = links[hi].getCurveHandleAt(mouse.x, mouse.y);
        if (handleIndex >= 0) {
          selectedObject = links[hi];
          selectedNodes = [];
          selectedLinks = [];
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
    var clickedObject = selectObject(mouse.x, mouse.y, preciseEditClick ? 18 : 0, preciseEditClick);
    if (preciseEditClick && !shiftDown && !e.altKey && clickedObject) {
      selectDiagramObject(clickedObject, true);
      movingObject = false;
      multiDragOffsets = null;
      labelDrag = null;
      draw();
      releaseCanvasControlFocus();
      return false;
    }
    selectedObject = clickedObject;
    var captionHit = selectedObject == null && !shiftDown && !e.altKey ? captionHitAtPoint(mouse.x, mouse.y) : null;
    if (captionHit) {
      selectedCaption = captionHit.type;
      selectedNodes = [];
      selectedLinks = [];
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
        selectedNodes = [];
        selectedLinks = [];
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
        selectedLinks = [];
        multiDragOffsets = null;
        textEntryActive = false;
        currentLink = new SelfLink(selectedObject, mouse);
        linkGestureSource = selectedObject;
        linkGestureMoved = false;
      } else {
        var keepSelection = (selectedNodes.indexOf(selectedObject) >= 0 || selectedLinks.indexOf(selectedObject) >= 0) &&
          (selectedNodes.length + selectedLinks.length > 1);
        if (keepSelection) textEntryActive = false;
        if (selectedObject instanceof Node && selectedNodes.indexOf(selectedObject) >= 0 && selectedNodes.length > 1) {
          multiDragOffsets = selectedNodes.map(function (n) {
            return { node: n, dx: n.x - mouse.x, dy: n.y - mouse.y };
          });
          textEntryActive = false;
        } else if (!keepSelection) {
          selectedNodes = [];
          selectedLinks = [];
        }
        if (!(selectedObject instanceof Node) || selectedNodes.length <= 1) multiDragOffsets = null;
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
      selectedLinks = [];
      multiDragOffsets = null;
      currentLink = new TemporaryLink(mouse, mouse);
    } else if (!e.altKey) {
      selectedNodes = [];
      selectedLinks = [];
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
      selectedLinks = [];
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
        selectedLinks = [];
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
        selectedNodes = [];
        selectedLinks = [];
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
        nextCapX = Math.max(20, Math.min(canvasWidthPx() - 20, nextCapX));
        nextCapY = Math.max(16, Math.min(canvasHeightPx() - 16, nextCapY));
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
      if (target instanceof Node && (target !== linkGestureSource || linkGestureMoved)) {
        var completed = target === linkGestureSource ? new SelfLink(target, up) : new Link(linkGestureSource, target);
        if (completed instanceof Link) autoCurveBidirectionalLink(completed, links, nodeRadius);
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
        selectedLinks = [];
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
        if (currentLink instanceof Link) autoCurveBidirectionalLink(currentLink, links, nodeRadius);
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
  if (selectedObject == null && selectedNodes.length === 0 && selectedLinks.length === 0) return;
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
      selectedLinks.indexOf(links[i]) >= 0 ||
      victims.has(links[i].node) ||
      victims.has(links[i].nodeA) ||
      victims.has(links[i].nodeB)
    ) {
      links.splice(i--, 1);
    }
  }
  selectedObject = null;
  selectedNodes = [];
  selectedLinks = [];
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
  selectedNodes = [];
  selectedLinks = [];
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
    selectedLinks = [];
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
      selectedLinks = [];
      selectedObject = nodes.length === 1 ? nodes[0] : null;
      textEntryActive = false;
      draw();
      e.preventDefault();
      return false;
    }
  }

  if (key == 16) {
    shift = true;
  } else if (!canvasHasFocus() || isEditableTarget(target)) {
    // don't read keystrokes when other things have focus
    return true;
  } else if (e.key === "Backspace" || key == 8) {
    if (meta || !textEntryActive) {
      // Cmd/Ctrl+Backspace deletes the selection even during label editing.
      deleteSelected();
    } else if (selectedCaption != null || (selectedObject != null && "text" in selectedObject)) {
      setSelectedTextContent(Array.from(selectedTextContent()).slice(0, -1).join(""));
    }

    // Avoid browser navigation while the canvas handles Backspace.
    e.preventDefault();
    return false;
  } else if (e.key === "Delete" || key == 46) {
    deleteSelected();
    e.preventDefault();
    return false;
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

function crossBrowserRelativeMousePos(e) {
  e = e || window.event;
  var rect = canvas.getBoundingClientRect();
  var x = (e.clientX - rect.left - canvas.clientLeft) * canvasWidthPx() / canvas.clientWidth;
  var y = (e.clientY - rect.top - canvas.clientTop) * canvasHeightPx() / canvas.clientHeight;
  var scale = typeof styleDiagramScale === "number" && isFinite(styleDiagramScale) ? styleDiagramScale : 1;
  if (scale !== 1) {
    var logical = diagramScalePoint(x, y, 1 / scale);
    x = logical.x;
    y = logical.y;
  }
  return { x: x, y: y };
}

function renderSelectedImageRegion(exportScale) {
  return renderImageRegion(exportScale, selectedImageExportPage(), selectedImageExportColumn());
}

function renderImageRegion(exportScale, page, column) {
  var rect = printableColumnRects(page, pageMarginsForExport())[column];
  var origin = pageOrigin(page);
  var pageCanvas = document.createElement("canvas");
  pageCanvas.width = Math.max(1, Math.round(pageWidthPx() * exportScale));
  pageCanvas.height = Math.max(1, Math.round(pageHeightPx() * exportScale));
  var pageContext = pageCanvas.getContext("2d");
  pageContext.scale(exportScale, exportScale);
  pageContext.translate(-origin.x, -origin.y);
  drawUsing(pageContext, getExportColors(), false);

  var segmentCanvas = document.createElement("canvas");
  segmentCanvas.width = Math.max(1, Math.round(rect.width * exportScale));
  segmentCanvas.height = Math.max(1, Math.round(rect.height * exportScale));
  segmentCanvas.getContext("2d").drawImage(pageCanvas,
    Math.round((rect.x - origin.x) * exportScale), Math.round((rect.y - origin.y) * exportScale),
    segmentCanvas.width, segmentCanvas.height, 0, 0, segmentCanvas.width, segmentCanvas.height);
  return { canvas: segmentCanvas, page: page, column: column };
}

function selectedImageRegionFileName(extension, region) {
  var suffix = pageColumnCount() === 2
    ? "-page" + (region.page + 1) + "-column" + (region.column + 1)
    : "-page" + (region.page + 1);
  return activeFSMFileName(extension).replace(new RegExp("\\." + extension + "$", "i"), suffix + "." + extension);
}

var ADDITIONAL_RASTER_FORMATS = {
  avif: { label: "AVIF", mime: "image/avif" },
  jpg: { label: "JPEG", mime: "image/jpeg" },
  gif: { label: "GIF", mime: "image/gif" },
  ico: { label: "ICO", mime: "image/x-icon" },
  bmp: { label: "BMP", mime: "image/bmp" },
  jxl: { label: "JPEG XL", mime: "image/jxl" },
  tiff: { label: "TIFF", mime: "image/tiff" },
  apng: { label: "APNG", mime: "image/apng" },
};
var __imageEncoderWorker = null;
var __imageEncoderRequests = new Map();
var __imageEncoderNextId = 0;

function encodeImageInWorker(format, imageCanvas) {
  if (!__imageEncoderWorker) {
    __imageEncoderWorker = new Worker(new URL("vendor/image-codecs/worker.mjs", document.baseURI), { type: "module" });
    __imageEncoderWorker.onmessage = function (event) {
      var request = __imageEncoderRequests.get(event.data.id);
      if (!request) return;
      __imageEncoderRequests.delete(event.data.id);
      if (event.data.error) request.reject(new Error(event.data.error));
      else request.resolve(event.data.result);
    };
    __imageEncoderWorker.onerror = function () {
      var error = new Error("Image encoders could not be loaded. Run npm ci and npm run build:image-codecs, then reload.");
      __imageEncoderRequests.forEach(function (request) { request.reject(error); });
      __imageEncoderRequests.clear();
      __imageEncoderWorker.terminate();
      __imageEncoderWorker = null;
    };
  }
  function send(pixels, png) {
    return new Promise(function (resolve, reject) {
      var id = ++__imageEncoderNextId;
      __imageEncoderRequests.set(id, { resolve: resolve, reject: reject });
      var transfer = pixels ? [pixels] : [png];
      try {
        __imageEncoderWorker.postMessage({ id: id, format: format, width: imageCanvas.width, height: imageCanvas.height, pixels: pixels, png: png }, transfer);
      } catch (error) {
        __imageEncoderRequests.delete(id);
        reject(error);
      }
    });
  }
  if (format === "apng" || format === "ico") {
    return canvasImageBlob(imageCanvas, "image/png").then(function (blob) { return blob.arrayBuffer(); }).then(function (png) {
      return send(null, png);
    });
  }
  var imageData = imageCanvas.getContext("2d").getImageData(0, 0, imageCanvas.width, imageCanvas.height);
  return send(imageData.data.buffer, null);
}

function canvasImageBlob(imageCanvas, mime, quality) {
  return new Promise(function (resolve, reject) {
    imageCanvas.toBlob(function (blob) {
      if (!blob || blob.type !== mime) reject(new Error("This browser cannot encode " + mime + "."));
      else resolve(blob);
    }, mime, quality);
  });
}

function prepareRasterCanvas(imageCanvas, format) {
  if (format !== "jpg" && format !== "ico") return imageCanvas;
  var prepared = document.createElement("canvas");
  if (format === "ico") {
    prepared.width = prepared.height = 256;
    prepared.getContext("2d").fillStyle = exportBackgroundColor();
    prepared.getContext("2d").fillRect(0, 0, 256, 256);
    var scale = Math.min(256 / imageCanvas.width, 256 / imageCanvas.height);
    var width = imageCanvas.width * scale, height = imageCanvas.height * scale;
    prepared.getContext("2d").drawImage(imageCanvas, (256 - width) / 2, (256 - height) / 2, width, height);
  } else {
    prepared.width = imageCanvas.width;
    prepared.height = imageCanvas.height;
    var context = prepared.getContext("2d");
    context.fillStyle = "white";
    context.fillRect(0, 0, prepared.width, prepared.height);
    context.drawImage(imageCanvas, 0, 0);
  }
  return prepared;
}

function renderAdditionalRasterImage(mode, exportScale, page, extension, omitFlowText) {
  var oldSelectedObject = selectedObject;
  selectedObject = null;
  try {
    if (mode === "region") {
      var region = renderSelectedImageRegion(exportScale);
      return { canvas: region.canvas, filename: selectedImageRegionFileName(extension, region) };
    }
    if (mode === "flow") {
      return { canvas: renderFlowPNG(flowExportOptions(omitFlowText ? "" : exportBeforeText(), omitFlowText ? "" : exportFollowingText(), exportScale * 96)), filename: activeFSMFileName(extension) };
    }
    var imageCanvas = document.createElement("canvas");
    imageCanvas.width = Math.round((mode === "full" ? canvasWidthPx() : pageWidthPx()) * exportScale);
    imageCanvas.height = Math.round((mode === "full" ? canvasHeightPx() : pageHeightPx()) * exportScale);
    var context = imageCanvas.getContext("2d");
    context.scale(exportScale, exportScale);
    if (mode === "full") {
      var wasLocked = constrainToMargins;
      constrainToMargins = false;
      try { drawUsing(context, getExportColors(), true); }
      finally { constrainToMargins = wasLocked; }
    } else {
      var origin = pageOrigin(page);
      context.translate(-origin.x, -origin.y);
      drawUsing(context, getExportColors(), false);
    }
    var suffix = mode === "pages" && pageCount > 1 ? "-" + (page + 1) : "";
    var filename = activeFSMFileName(extension).replace(new RegExp("\\." + extension + "$", "i"), suffix + "." + extension);
    return { canvas: imageCanvas, filename: filename };
  } finally {
    selectedObject = oldSelectedObject;
  }
}

async function saveAsAdditionalRaster(format) {
  var info = ADDITIONAL_RASTER_FORMATS[format];
  if (!info) throw new Error("Unsupported image format: " + format);
  var shouldCopy = exportCopyEnabled(), shouldDownload = exportDownloadEnabled();
  if (!shouldCopy && !shouldDownload) { showToast("Select Copy export, Download export, or both", "error"); return; }
  var ppi = selectedExportPpi();
  if (ppi == null) return;
  var mode = selectedImageExportMode(), count = mode === "pages" ? pageCount : 1;
  var copyPromise = null;
  var downloaded = 0;
  try {
    for (var page = 0; page < count; page++) {
      var rendered = renderAdditionalRasterImage(mode, ppi / 96, page, format);
      fillExportBackground(rendered.canvas);
      var outputCanvas = prepareRasterCanvas(rendered.canvas, format);
      if (page === 0 && shouldCopy) copyPromise = copyPNGCanvasToClipboard(outputCanvas);
      if (shouldDownload) {
        var content;
        if (format === "jpg") content = await canvasImageBlob(outputCanvas, info.mime, 0.95);
        else content = await encodeImageInWorker(format, outputCanvas);
        if (!downloadBlob(rendered.filename, content, info.mime)) throw new Error("Could not download " + rendered.filename + ".");
        downloaded++;
      }
    }
    var copied = copyPromise ? await copyPromise : false;
    if (shouldDownload && shouldCopy) {
      showToast(info.label + " downloaded" + (copied ? "; PNG image copied" : "; clipboard copy unavailable"));
    } else if (shouldDownload) {
      showToast(downloaded > 1 ? downloaded + " " + info.label + " pages downloaded" : info.label + " downloaded");
    } else if (copied) showToast("PNG image copied");
    else showToast("Could not copy image", "error");
  } catch (error) {
    console.error("Image export failed:", error);
    showToast(info.label + " export failed" + (downloaded ? " after " + downloaded + " page(s)" : "") + ": " + error.message, "error");
  }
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
    fillExportBackground(region.canvas);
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
    fillExportBackground(flowCanvas);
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
    fullCanvas.width = Math.round(canvasWidthPx() * exportScale); fullCanvas.height = Math.round(canvasHeightPx() * exportScale);
    var wasLocked = constrainToMargins; constrainToMargins = false;
    var fullCtx = fullCanvas.getContext("2d"); fullCtx.scale(exportScale, exportScale);
    drawUsing(fullCtx, getExportColors(), true);
    fillExportBackground(fullCanvas);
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
    var origin = pageOrigin(p);
    ctx.translate(-origin.x, -origin.y);
    // The page export uses the same per-column clips as the editor preview.
    drawUsing(ctx, getExportColors(), false);
    fillExportBackground(pageCanvas);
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
    fillExportBackground(region.canvas);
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
    fillExportBackground(flowCanvas);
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
    fullCanvas.width = Math.round(canvasWidthPx() * exportScale); fullCanvas.height = Math.round(canvasHeightPx() * exportScale);
    var wasLocked = constrainToMargins; constrainToMargins = false;
    var fullCtx = fullCanvas.getContext("2d"); fullCtx.scale(exportScale, exportScale);
    drawUsing(fullCtx, getExportColors(), true);
    fillExportBackground(fullCanvas);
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
    var origin = pageOrigin(p);
    ctx.translate(-origin.x, -origin.y);
    // The page export uses the same per-column clips as the editor preview.
    drawUsing(ctx, getExportColors(), false);
    fillExportBackground(pageCanvas);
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
  exporter.backgroundColor = exportBackgroundColor();
  exporter.textColor = exportTextColor();
  var oldSelectedObject = selectedObject;
  selectedObject = null;
  var imageMode = selectedImageExportMode();
  var wasLocked = constrainToMargins;
  constrainToMargins = ["pages", "region"].indexOf(imageMode) >= 0 && wasLocked;
  drawUsing(exporter, getExportColors());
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
  var presentation = exportPresentation();
  if (presentation && (String(exportBeforeText() || "").trim() || String(exportFollowingText() || "").trim())) {
    showToast("Clear the surrounding text before exporting a Beamer presentation", "error"); return;
  }
  var accessibility = exportLatexAccessibility();
  var accessibilityError = latexAccessibilityError(accessibility, exportStandalone(), pageCount,
    pageMarginsForExport(), presentation);
  if (accessibilityError) { showToast(accessibilityError, "error"); return; }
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
  exporter.darkPage = exportColorTheme() === "dark";
  var oldSelectedObject = selectedObject;
  selectedObject = null;
  var twoColumnExport = typeof pageColumnCount === "function" && pageColumnCount() === 2;
  var latexFlow = !presentation && (exportFlow() || twoColumnExport || !!accessibility);
  var wasLocked = constrainToMargins; constrainToMargins = (presentation || exportPaged() || latexFlow) && wasLocked;
  try {
    drawUsing(exporter, getExportColors());
  } catch (error) {
    console.error("LaTeX export failed:", error);
    showToast("LaTeX export failed: " + error.message, "error");
    return;
  } finally {
    constrainToMargins = wasLocked;
    selectedObject = oldSelectedObject;
  }
  var texFlowOptions = latexFlow ? flowExportOptions(exportBeforeText(), exportFollowingText(), 96) : null;
  var texData = exporter.toLaTeX(snapshotJSON(), exportStandalone(), pageCount, pageMarginsForExport(), constrainToMargins, latexFlow ? "flow" : exportPaged(), exportFollowingText(), texFlowOptions, exportBeforeText(), presentation, accessibility);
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

function saveAsLibraryMachine(backend) {
  var formats = {
    xstate: { name: "XState", suffix: "xstate.mjs", mime: "text/javascript;charset=utf-8", exporter: ExportAsXState },
    pynini: { name: "Pynini", suffix: "pynini.py", mime: "text/x-python;charset=utf-8", exporter: ExportAsPynini },
    automatalib: { name: "automata-lib", suffix: "automata-lib.py", mime: "text/x-python;charset=utf-8", exporter: ExportAsAutomataLib },
  };
  var format = formats[backend];
  if (!format) throw new Error("Unknown machine export format: " + backend);
  var type = automataSelectedType();
  if (["nfa", "dfa", "moore", "mealy"].indexOf(type) < 0) {
    showToast("Select NFA, DFA, Moore, or Mealy in Machine properties for " + format.name + " export", "error");
    return false;
  }
  var model = automataBuildModel(), alphabet = automataAlphabet(model);
  if (!automataAnalyze(model, type, alphabet).valid) {
    showToast("Fix the automaton property errors before " + format.name + " export", "error");
    return false;
  }
  if (rejectUnweightedMachineExport(model, type, format.name)) return false;
  var source;
  try {
    source = new format.exporter().convert(model, type, alphabet, snapshotJSON());
  } catch (error) {
    showToast("Could not export " + format.name + ": " + error.message, "error");
    return false;
  }
  var shouldCopy = exportCopyEnabled(), shouldDownload = exportDownloadEnabled();
  if (!shouldCopy && !shouldDownload) {
    showToast("Select Copy export, Download export, or both", "error");
    return false;
  }
  var filename = activeFSMFileName("txt").replace(/\.txt$/i, "-" + format.suffix);
  var downloaded = !shouldDownload || downloadBlob(filename, source, format.mime);
  Promise.resolve(shouldCopy ? copyToClipboard(source) : false).then(function (copied) {
    if (shouldDownload && downloaded && shouldCopy && copied) showToast(format.name + " downloaded and copied");
    else if (shouldDownload && downloaded && shouldCopy) showToast(format.name + " downloaded; clipboard copy unavailable", "error");
    else if (shouldDownload && downloaded) showToast(format.name + " downloaded");
    else if (shouldDownload && shouldCopy && copied) showToast("Could not download " + format.name + "; source copied", "error");
    else if (shouldDownload) showToast("Could not download " + format.name, "error");
    else if (copied) showToast(format.name + " copied to clipboard");
    else showToast("Could not copy " + format.name, "error");
  });
  return true;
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
    c.fillStyle = colors.state || colors.fg;
    c.strokeStyle = colors.state || colors.fg;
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
  var styleNames = { pyfoma: "PyFoma", pyformlang: "Pyformlang", pynini: "Pynini", automatalib: "automata-lib" };
  if (!Object.prototype.hasOwnProperty.call(styleNames, style)) {
    showToast("Unknown DOT export style: " + style, "error");
    return false;
  }
  var type = automataSelectedType();
  if (typeof automataIsExtendedType === "function" && automataIsExtendedType(type)) {
    showToast("DOT machine export is unavailable for this machine type", "error");
    return false;
  }
  var model = automataBuildModel();
  if (!model.nodes.length) {
    showToast("Add at least one state before exporting DOT", "error");
    return false;
  }
  var alphabet = automataAlphabet(model);
  if (style === "pynini" || style === "automatalib") {
    var reason = automataLibraryTypeError(style, type);
    if (reason) {
      showToast(reason, "error");
      return false;
    }
    if (!automataAnalyze(model, type, alphabet).valid) {
      showToast("Fix the automaton property errors before DOT (" + styleNames[style] + ") export", "error");
      return false;
    }
  }
  if (rejectUnweightedMachineExport(model, type, "DOT")) return false;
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
  var suffix = "-" + (style === "automatalib" ? "automata-lib" : style) + ".dot";
  var downloaded = !shouldDownload || downloadBlob(activeFSMFileName("dot").replace(/\.dot$/i, suffix), source, "text/vnd.graphviz;charset=utf-8");
  Promise.resolve(shouldCopy ? copyToClipboard(source) : false).then(function (copied) {
    var label = "DOT (" + styleNames[style] + ")";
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
  var presentation = exportPresentation();
  if (presentation && (String(exportBeforeText() || "").trim() || String(exportFollowingText() || "").trim())) {
    showToast("Clear the surrounding text before exporting a Touying presentation", "error"); return;
  }
  if (presentation && pageColumnCount() === 2) {
    showToast("Touying presentations require a one-column margin profile", "error"); return;
  }
  var exporter = new ExportAsTypst();
  exporter.darkPage = exportColorTheme() === "dark";
  var oldSelectedObject = selectedObject;
  selectedObject = null;
  var wasLocked = constrainToMargins;
  var flowHasText = !!String(exportBeforeText() || "").trim() || !!String(exportFollowingText() || "").trim();
  var twoColumnExport = typeof pageColumnCount === "function" && pageColumnCount() === 2;
  var typstFlow = !presentation && (exportFlow() || twoColumnExport);
  constrainToMargins = (presentation || exportPaged() || (typstFlow && (!flowHasText || twoColumnExport))) && wasLocked;
  drawUsing(exporter, getExportColors());
  constrainToMargins = wasLocked;
  selectedObject = oldSelectedObject;
  var json = snapshotJSON();
  if (typeof json !== "string") json = JSON.stringify(json);
  var typFlowOptions = typstFlow ? flowExportOptions(exportBeforeText(), exportFollowingText(), 96) : null;
  var typData = exporter.toTypst(json, exportStandalone(), pageCount, pageMarginsForExport(), constrainToMargins, typstFlow ? "flow" : exportPaged(), exportFollowingText(), typFlowOptions, exportBeforeText(), presentation);
  var downloaded = !shouldDownload || downloadBlob(activeFSMFileName("typ"), typData, "text/plain;charset=utf-8");
  Promise.resolve(shouldCopy ? copyToClipboard(typData) : false).then(function (copied) {
    if (shouldDownload && downloaded && shouldCopy && copied) showToast("Typst downloaded and copied");
    else if (shouldDownload && downloaded) showToast("Typst downloaded");
    else if (shouldDownload) showToast("Could not download Typst", "error");
    else if (copied) showToast("Typst copied to clipboard");
    else showToast("Could not copy Typst", "error");
  });
}
