// Draw using this instead of a canvas, then call toTypst() afterward.
// Emits CeTZ drawing code (https://typst.app/universe/package/cetz).

// Convert the editor's label shortcuts (\alpha, q_0, "abc") into Typst math.
// Multi-letter runs must be quoted in Typst math or they parse as variables.
// Convert one plain run (no subscripts) of display text into Typst math.
// Multi-letter runs must be quoted in Typst math or they parse as variables.
function typstMathRun(text) {
  var out = [];
  var i = 0;
  while (i < text.length) {
    var ch = text.charAt(i);
    var rest = text.slice(i);
    var m;
    if ((m = /^[A-Za-z]+/.exec(rest))) {
      out.push(m[0].length === 1 ? m[0] : '"' + m[0] + '"');
      i += m[0].length;
      continue;
    }
    if ((m = /^\d+/.exec(rest))) {
      out.push(m[0]);
      i += m[0].length;
      continue;
    }
    if (ch === " ") {
      out.push('" "');
    } else if (ch === ",") {
      out.push(",");
    } else if (ch.charCodeAt(0) > 0x7f) {
      out.push(ch); // unicode symbols (including Greek) are valid in Typst math
    } else {
      out.push('"' + ch.replace(/["\\]/g, "\\$&") + '"');
    }
    i++;
  }
  return out.join(" ");
}

// Subscripts become _(...) and superscripts become ^(...) attached to what came before.
function labelToTypstMath(text, mode) {
  var segs = labelSegments(text, mode || "typst");
  var out = "";
  for (var i = 0; i < segs.length; i++) {
    var body = typstMathRun(segs[i].t);
    if (segs[i].sub) out += (out === "" ? '""' : "") + "_(" + body + ")";
    else if (segs[i].sup) out += (out === "" ? '""' : "") + "^(" + body + ")";
    else out += (out === "" ? "" : " ") + body;
  }
  return out;
}

// Keep ordinary labels on the native Typst path, but let MiTeX handle labels
// containing LaTeX math commands or explicit LaTeX math delimiters.
function hasLatexMathSyntax(text) {
  return /\\(?:[A-Za-z]+|[{}#$%&_(),.;:!])/.test(String(text || "")) ||
    /^\s*\$[\s\S]*\$\s*$/.test(String(text || ""));
}

function stripLatexMathDelimiters(text) {
  var value = String(text || "").trim();
  var match;
  if ((match = /^\\\(([\s\S]*)\\\)$/.exec(value))) return match[1].trim();
  if ((match = /^\\\[([\s\S]*)\\\]$/.exec(value))) return match[1].trim();
  if ((match = /^\$([\s\S]*)\$$/.exec(value))) return match[1].trim();
  return value;
}

function stripTypstMathDelimiters(text) {
  var value = String(text || "").trim();
  var match = /^\$([\s\S]*)\$$/.exec(value);
  return match ? match[1].trim() : value;
}

function labelToMiTeX(text, labelMode) {
  if (labelMode === "lean4") return labelToLatexMath(text, "lean4").replace(/\\mbox\{ \}/g, " ");
  var nativeMath = labelNativeLatexMath(text);
  if (nativeMath !== null) return Array.from(nativeMath).map(function (ch) {
    return ch.codePointAt(0) > 127 ? (unicodeSymbolToLatex(ch) || ch) : ch;
  }).join("");
  return labelSymbolsToUnicode(labelUnwrapMath(text, labelMode))
    .replace(/Σ/g, "\\Sigma ")
    .replace(/∖/g, "\\setminus ")
    .replace(/<->/g, "\\leftrightarrow ")
    .replace(/<=>/g, "\\Leftrightarrow ")
    .replace(/\|->/g, "\\mapsto ")
    .replace(/->/g, "\\to ")
    .replace(/<-/g, "\\leftarrow ")
    .replace(/=>/g, "\\Rightarrow ")
    .replace(/!=/g, "\\neq ")
    .replace(/<=/g, "\\leq ")
    .replace(/>=/g, "\\geq ");
}

function flowTextTypst(text) {
  return String(text || "").trim().split(/\n\s*\n/).filter(Boolean).map(function (paragraph) {
    var escaped = paragraph.replace(/\s*\n\s*/g, " ").replace(/[\\"]/g, "\\$&");
    return '#text("' + escaped + '")';
  }).join("\n\n");
}

function typstColor(value) {
  var match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(value || ""));
  if (!match) return value || "black";
  return "rgb(" + match.slice(1).map(function (channel) {
    return fixed(parseInt(channel, 16) / 255 * 100, 2) + "%";
  }).join(", ") + ")";
}

function typstStroke(value, width) {
  return "(paint: " + typstColor(value) + ", thickness: " + fixed(width * 0.75, 2) + "pt)";
}

function typstPageSpec(size) {
  return size.paper
    ? 'paper: "' + size.paper + '"'
    : "width: " + size.w.toFixed(4) + "in, height: " + size.h.toFixed(4) + "in";
}

function ExportAsTypst() {
  this._points = [];
  this._quadratic = null;
  this._data = "";
  this._nodePages = [];
  this._activeNodePage = null;
  this._nodeLayer = false;
  this._arrowData = "";
  this._arrowLayer = false;
  this._usesMiTeX = false;
  this.darkPage = false;
  this.lineWidth = 1; // set by drawUsing()
  this._scale = 2.54 / 96; // true size: 96 px = 1 inch (CeTZ units are cm)
  this._append = function (chunk) {
    if (this._nodeLayer && this._activeNodePage != null) this._nodePages[this._activeNodePage] = (this._nodePages[this._activeNodePage] || "") + chunk;
    else if (this._arrowLayer) this._arrowData += chunk;
    else this._data += chunk;
  };
  this.beginNodeClip = function (page) { this._nodeLayer = true; this._activeNodePage = page; this._nodePages[page] = ""; };
  this.endNodeClip = function () { this._nodeLayer = false; this._activeNodePage = null; };
  this.beginArrowClip = function () { this._arrowLayer = true; this._arrowData = ""; };
  this.endArrowClip = function () { this._arrowLayer = false; };
  this.drawCurveHandle = function (x, y, r) {
    this._append("  circle(" + this._pt(x * this._scale, y * this._scale, 3) + ", radius: " + fixed(r * this._scale, 3) + "cm, fill: white, stroke: black)\n");
  };

  // json: optional snapshot string, embedded as a comment so the diagram
  // can be restored later from the .typ file itself.
  this.toTypst = function (json, standalone, pages, margins, constrainMargins, pageMode, followingText, flowOptions, precedingText, presentation) {
    var header = json
      ? "// fsm-data: " + String(json).replace(/[\r\n]+/g, " ") + "\n"
      : "";
    pages = Math.max(1, Math.min(20, Math.round(pages || 1)));
    margins = margins || { top: 1, bottom: 1, left: 1, right: 1 };
    var pageSize = PAGE_SIZES[pageSizeKey], pw = pageSize.w, ph = pageSize.h;
    var pwCm = pw * 2.54, phCm = ph * 2.54;
    var exportProfile = margins.preset || (pageMargins && pageMargins.preset) || "apa";
    var ieeeTwoColumn = exportProfile === "ieee2" && !!pageSize.paper;
    var customTwoColumn = exportProfile === "custom2" || (exportProfile === "ieee2" && !pageSize.paper);
    var twoColumnProfile = ieeeTwoColumn || customTwoColumn;
    var out = header + '#import "@preview/cetz:0.4.2"\n';
    if (this._usesMiTeX) out += '#import "@preview/mitex:0.2.8": mi\n';
    out += "#set page(fill: " + (this.darkPage ? "black" : "white") + ")\n" +
      "#set text(fill: " + (this.darkPage ? "white" : "black") + ")\n";
    if (presentation) {
      out += '#import "@preview/touying:0.8.1": *\n#import themes.simple: *\n';
      out += "#show: simple-theme.with(config-page(width: " + pw.toFixed(4) + "in, height: " + ph.toFixed(4) + "in, margin: 0pt), subslide-preamble: none)\n";
      pageMode = true;
    }
    // With no prose to flow around the FSM, "Fit to content" should still
    // preserve the editor's paper pages. The auto-height flow page below turns
    // a multi-page diagram into one unusually tall PDF page.
    if (pageMode === "flow" && !twoColumnProfile && !String(precedingText || "").trim() && !String(followingText || "").trim()) {
      pageMode = true;
    }
    if (pageMode === "flow") {
      if (twoColumnProfile && flowOptions) {
        var gutter = pageColumnGapInches(exportProfile).toFixed(4);
        var flowGap = (flowOptions.gap / 96).toFixed(4);
        var paperName = pageSize.paper || "us-letter";
        var fontName = typeof styleFontName === "string" ? styleFontName : "Times New Roman";
        var beforeBody = flowTextTypst(precedingText), afterBody = flowTextTypst(followingText);
        if (ieeeTwoColumn) {
                if (standalone) {
            out += '#import "@preview/charged-ieee:0.1.4": ieee\n';
            out += '#show: ieee.with(title: [], authors: (), paper-size: "' + paperName + '")\n';
          } else {
            out += "// Insert in a Charged IEEE (`@preview/charged-ieee:0.1.4`) paper body. Each editor page contributes its left and right diagram columns.\n";
          }
        } else {
          if (standalone) {
            var pageSetupMargins = customTwoColumn && margins.base ? margins.base : margins;
            out += '#set page(' + typstPageSpec(pageSize) + ', margin: (top: ' + pageSetupMargins.top + 'in, bottom: ' + pageSetupMargins.bottom + 'in, left: ' + pageSetupMargins.left + 'in, right: ' + pageSetupMargins.right + 'in))\n';
          } else {
            out += "// Column region using the selected page size, margins, and " + gutter + "in gutter.\n";
          }
          out += '#set text(font: ' + JSON.stringify(fontName) + ', size: 12pt)\n';
          out += '#columns(2, gutter: ' + gutter + 'in)[\n';
        }
        if (beforeBody) out += beforeBody + '\n#v(' + flowGap + 'in)\n';
        function shiftPageData(data, page) {
          var origin = pageOrigin(page);
          var xOffset = origin.x * (2.54 / 96), yOffset = origin.y * (2.54 / 96);
          return String(data || "").replace(/\((-?[0-9.]+),\s*(-?[0-9.]+)\)/g, function (match, x, y) {
            return "(" + fixed(Number(x) - xOffset, 3) + ", " + fixed(Number(y) + yOffset, 3) + ")";
          });
        }
        for (var cp = 0; cp < pages; cp++) {
          var pageCanvasName = "fsmPaperPage" + cp;
          var pageData = (this._nodePages[cp] || "") + this._data + this._arrowData;
          out += "#let " + pageCanvasName + " = cetz.canvas({\n  import cetz.draw: *\n";
          out += "  line((0, 0), (" + pwCm.toFixed(3) + ", -" + phCm.toFixed(3) + "), stroke: rgb(0%, 0%, 0%, 0%))\n";
          out += shiftPageData(pageData, cp).replace(/\n/g, "\n  ");
          out += "})\n";
          var columnRects = typeof pageColumnRectsForExport === "function" ? pageColumnRectsForExport(cp, margins) : [];
          for (var column = 0; column < 2; column++) {
            var rect = columnRects[column];
            if (!rect) continue;
            var pageBoxName = "fsmColumnBox" + cp + "x" + column;
            var widthIn = Math.max(0.01, rect.width / 96);
            var heightIn = Math.max(0.01, rect.height / 96);
            var pageOriginHere = pageOrigin(cp);
            var xIn = (rect.x - pageOriginHere.x) / 96;
            var yIn = (rect.y - pageOriginHere.y) / 96;
            out += "#let " + pageBoxName + " = box(width: " + widthIn.toFixed(4) + "in, height: " + heightIn.toFixed(4) + "in, clip: true)[\n";
            out += "  #place(top + left, dx: -" + xIn.toFixed(4) + "in, dy: -" + yIn.toFixed(4) + "in)[#" + pageCanvasName + "]\n]\n";
            out += "#block(width: 100%)[\n#layout(size => {\n";
            out += "  let diagramSize = measure(" + pageBoxName + ")\n";
            out += "  let fit = calc.min(size.width / diagramSize.width, size.height / diagramSize.height)\n";
            out += "  scale(x: fit * 100%, y: fit * 100%, reflow: false)[#" + pageBoxName + "]\n";
            out += "})\n]\n";
            if (cp < pages - 1 || column < 1) out += "#colbreak()\n";
          }
        }
        if (afterBody) out += '#v(' + flowGap + 'in)\n' + afterBody + '\n';
        if (customTwoColumn) out += "]\n";
        return out;
      }
      if (flowOptions) {
        var outerWidth = (flowOptions.width / 96).toFixed(4);
        var innerWidth = (flowOptions.contentWidth / 96).toFixed(4);
        var leftMargin = (flowOptions.left / 96).toFixed(4);
        var rightMargin = (flowOptions.right / 96).toFixed(4);
        var topMargin = (flowOptions.top / 96).toFixed(4);
        var gap = (flowOptions.gap / 96).toFixed(4);
        var fontName = typeof styleFontName === "string" ? styleFontName : "Times New Roman";
        var pageHeightPt = (pageSize.h * 72).toFixed(3);
        out += "#let fsmFlowDiagram = cetz.canvas({\n  import cetz.draw: *\n" + this._data.replace(/\n/g, "\n  ") + "})\n";
        var beforeBody = flowTextTypst(precedingText), textBody = flowTextTypst(followingText);
        var beforeGapExpr = beforeBody ? gap + 'in' : '0pt';
        var anchorAdjustmentExpr = beforeBody ? '0.20in' : '0pt';
        function typstTextBlock(body, width) {
          return body ? '#block(width: ' + width + ')[#pad(left: ' + leftMargin + 'in, right: ' + rightMargin + 'in)[#text(font: ' + JSON.stringify(fontName) + ', size: 12pt)[' + body + ']]]\n' : '';
        }
        if (standalone) {
          out += '#set page(width: ' + outerWidth + 'in, height: auto, margin: 0pt)\n';
          out += '#set text(font: ' + JSON.stringify(fontName) + ', size: 12pt)\n';
          out += '#v(' + topMargin + 'in)\n' + typstTextBlock(beforeBody, outerWidth + 'in');
          if (beforeBody) out += '#v(' + gap + 'in)\n';
          out += '#block(width: ' + outerWidth + 'in)[#pad(left: ' + leftMargin + 'in, right: ' + rightMargin + 'in)[\n';
          out += '  #layout(size => {\n    let fit = calc.min(1.0, size.width / measure(fsmFlowDiagram).width) * 100%\n    scale(x: fit, y: fit, reflow: false)[#fsmFlowDiagram]\n  })\n]]\n';
          out += '#v(' + gap + 'in)\n' + typstTextBlock(textBody, outerWidth + 'in');
          out += '#block(height: ' + (flowOptions.bottom / 96).toFixed(4) + 'in)[]\n';
        } else {
          out += '// Embed in a host document using the selected page size and margins (bottom margin ' + margins.bottom + 'in).\n';
          out += typstTextBlock(beforeBody, '100%');
          if (beforeBody) out += '#v(' + gap + 'in)\n';
          // `layout` by itself receives the page's full content height. Use the
          // current location to measure the actual remaining page height instead.
          // The exported paper size/margins provide a stable fallback for hosts
          // that use the matching page setup documented in the snippet.
          out += '#context {\n';
          out += '  let diagramSize = measure(fsmFlowDiagram)\n';
          out += '  let availableWidth = ' + (flowOptions.contentWidth / 96).toFixed(4) + 'in\n';
          out += '  let byWidth = calc.min(1.0, availableWidth / diagramSize.width)\n';
          out += '  let y = here().position().y\n';
          out += '  let beforeHeight = ' + (beforeBody ? 'measure(block(width: availableWidth)[#text(font: ' + JSON.stringify(fontName) + ', size: 12pt)[' + beforeBody + ']]).height' : '0pt') + '\n';
          out += '  let afterHeight = ' + (textBody ? 'measure(block(width: availableWidth)[#text(font: ' + JSON.stringify(fontName) + ', size: 12pt)[' + textBody + ']]).height' : '0pt') + '\n';
          out += '  let anchorAdjustment = ' + anchorAdjustmentExpr + '\n';
          out += '  let availableHeight = calc.max(1pt, ' + pageHeightPt + 'pt - y - beforeHeight - ' + beforeGapExpr + ' - anchorAdjustment - ' + (flowOptions.bottom / 96).toFixed(4) + 'in - ' + gap + 'in - afterHeight)\n';
          out += '  let byHeight = availableHeight / diagramSize.height\n';
          out += '  let fit = calc.min(byWidth, byHeight)\n';
          // Place the scaled drawing as an overlay, then reserve only its fitted
          // height in normal flow. This lets Typst keep it on the current page.
          out += '  let fittedHeight = diagramSize.height * fit\n';
          out += '  place(top + left, dx: ' + leftMargin + 'in, dy: beforeHeight + ' + beforeGapExpr + ' + anchorAdjustment)[#scale(x: fit * 100%, y: fit * 100%)[#fsmFlowDiagram]] + v(fittedHeight)\n}\n';
          out += '#v(' + gap + 'in)\n' + typstTextBlock(textBody, '100%');
        }
        return out;
      }
      var flowPaper = typstPageSpec(pageSize);
      if (standalone) {
        out += '#set page(' + flowPaper + ', margin: (top: ' + margins.top + 'in, bottom: ' + margins.bottom + 'in, left: ' + margins.left + 'in, right: ' + margins.right + 'in))\n';
      } else {
        out += "// Host page margins: top " + margins.top + "in, bottom " + margins.bottom + "in, left " + margins.left + "in, right " + margins.right + "in.\n";
      }
      out += "#let fsmFlowDiagram = cetz.canvas({\n  import cetz.draw: *\n" + this._data.replace(/\n/g, "\n  ") + "})\n";
      out += "#layout(size => {\n  let fit = calc.min(1.0, size.width / measure(fsmFlowDiagram).width) * 100%\n  scale(x: fit, y: fit, reflow: true)[#fsmFlowDiagram]\n})\n\n";
      out += flowTextTypst(followingText);
      return out + "\n";
    }
    var pagedMode = pageMode !== false;
    var horizontalPages = typeof pagesLayOutHorizontally === "function" && pagesLayOutHorizontally();
    var totalWidth = pw * (horizontalPages ? pages : 1);
    var totalHeight = ph * (horizontalPages ? 1 : pages);
    var paperName = typstPageSpec(pageSize);
    var pm0 = typeof marginsAt === "function" ? marginsAt(margins, 0) : (margins && margins.pages ? margins.pages[0] : margins);
    var pageSetup = pagedMode
      ? "#set page(" + paperName + ", margin: (top: " + pm0.top + "in, bottom: " + pm0.bottom + "in, left: " + pm0.left + "in, right: " + pm0.right + "in))\n"
      : "#set page(width: " + totalWidth.toFixed(4) + "in, height: " + totalHeight.toFixed(4) + "in, margin: 0pt)\n";
    if (presentation) {
      // The Touying theme supplies the slide page size.
    } else if (standalone) {
      out += pageSetup;
    } else {
      out += "// Host document page setup: " + pageSetup.replace(/\n/g, " ") + "\n";
      out += "// Note on Typst page geometry vs. diagram clipping:\n";
      out += "// - In standalone export, #set page(margin: ...) enforces physical document geometry per page.\n";
      out += "// - In this embedded snippet, inner clipping boxes constrain the diagram to printable areas but do not alter your host document's page geometry.\n";
      if (margins && margins.pages && margins.pages.length > 1) {
        for (var pi = 0; pi < pages; pi++) {
          var pmi = typeof marginsAt === "function" ? marginsAt(margins, pi) : margins.pages[pi];
          out += "// Page " + (pi + 1) + " margins: top " + pmi.top + "in, bottom " + pmi.bottom + "in, left " + pmi.left + "in, right " + pmi.right + "in\n";
        }
      }
    }
    if (!pagedMode) {
      out += "#place(top + left)[\n  #box(width: " + totalWidth.toFixed(4) + "in, height: " + totalHeight.toFixed(4) + "in, clip: true)[\n";
      out += "    #cetz.canvas({\n      import cetz.draw: *\n";
      out += "      line((0, 0), (" + (pwCm * (horizontalPages ? pages : 1)).toFixed(3) + ", -" + (phCm * (horizontalPages ? 1 : pages)).toFixed(3) + "), stroke: rgb(0%, 0%, 0%, 0%))\n";
      out += this._data.replace(/\n/g, "\n      ");
      return out + "    })\n  ]\n]\n";
    }
    for (var p = 0; p < pages; p++) {
      var pm = typeof marginsAt === "function" ? marginsAt(margins, p) : (margins && margins.pages ? margins.pages[p] : margins);
      if (p && !presentation) {
        out += "#pagebreak()\n";
        if (standalone && margins && margins.pages && margins.pages.length > 1) {
          out += "#set page(margin: (top: " + pm.top + "in, bottom: " + pm.bottom + "in, left: " + pm.left + "in, right: " + pm.right + "in))\n";
        }
      }
      if (presentation) out += "#centered-slide[\n";
      out += presentation ? "#place(top + left)[\n" : "#place(top + left, dx: -" + pm.left + "in, dy: -" + pm.top + "in)[\n";
      out += "  #box(width: " + pw.toFixed(4) + "in, height: " + ph.toFixed(4) + "in, clip: true)[\n";
      function canvasCode(data) {
        return "#cetz.canvas({\n        import cetz.draw: *\n" +
          "        line((0, 0), (" + pwCm.toFixed(3) + ", -" + phCm.toFixed(3) + "), stroke: rgb(0%, 0%, 0%, 0%))\n" +
          data.replace(/\n/g, "\n        ") + "      })";
      }
      function canvasOrigin(data) {
        // CeTZ sizes a canvas to its actual drawing bounds. Keep the paper
        // frame as the baseline, then account for paths that extend beyond it
        // so absolute page coordinates stay fixed when the canvas is placed.
        var minX = 0, maxY = 0;
        function include(x, y) { minX = Math.min(minX, x); maxY = Math.max(maxY, y); }
        function includeCubic(p0, p1, p2, p3, axis) {
          var a = -p0 + 3 * p1 - 3 * p2 + p3;
          var b = 3 * p0 - 6 * p1 + 3 * p2;
          var c = -3 * p0 + 3 * p1;
          var A = 3 * a, B = 2 * b, disc = B * B - 4 * A * c;
          function value(t) { var u = 1 - t; return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3; }
          var values = [p0, p3];
          if (Math.abs(A) < 1e-10) {
            if (Math.abs(B) > 1e-10) { var root = -c / B; if (root > 0 && root < 1) values.push(value(root)); }
          } else if (disc >= 0) {
            var root1 = (-B + Math.sqrt(disc)) / (2 * A), root2 = (-B - Math.sqrt(disc)) / (2 * A);
            if (root1 > 0 && root1 < 1) values.push(value(root1));
            if (root2 > 0 && root2 < 1) values.push(value(root2));
          }
          return axis === "x" ? Math.min.apply(Math, values) : Math.max.apply(Math, values);
        }
        String(data || "").split("\n").forEach(function (line) {
          var tuples = [], re = /\((-?[0-9]+(?:\.[0-9]+)?),\s*(-?[0-9]+(?:\.[0-9]+)?)\)/g, match;
          while ((match = re.exec(line))) tuples.push({ x: Number(match[1]), y: Number(match[2]) });
          if (/^\s*bezier\(/.test(line) && tuples.length >= 4) {
            var pts = tuples.slice(0, 4);
            include(includeCubic(pts[0].x, pts[2].x, pts[3].x, pts[1].x, "x"), includeCubic(pts[0].y, pts[2].y, pts[3].y, pts[1].y, "y"));
          } else {
            tuples.forEach(function (point) { include(point.x, point.y); });
            var circle = /circle\(\(\s*(-?[0-9.]+),\s*(-?[0-9.]+)\),\s*radius:\s*([0-9.]+)/.exec(line);
            if (circle) include(Number(circle[1]) - Number(circle[3]), Number(circle[2]) + Number(circle[3]));
          }
        });
        return { minX: minX, maxY: maxY };
      }
      var nodePageData = this._nodePages[p] || "";
      if (constrainMargins) {
        var innerW = pw - pm.left - pm.right;
        var innerH = ph - pm.top - pm.bottom;
        out += "    #place(top + left, dx: " + pm.left + "in, dy: " + pm.top + "in)[\n";
        out += "      #box(width: " + innerW.toFixed(4) + "in, height: " + innerH.toFixed(4) + "in, clip: true)[\n";
        // Keep nodes and arrows in one CeTZ canvas. Separate canvases auto-size
        // to their own drawing bounds, so outlying arrow curves shift relative
        // to the page-sized node canvas even when both are placed at the same
        // top-left coordinate.
        var pageDiagramData = nodePageData + this._data + this._arrowData;
        if (pageDiagramData) {
          var origin = canvasOrigin(pageDiagramData);
          var dxAdjust = origin.minX < 0 ? " - " + fixed(-origin.minX, 3) + "cm" : (origin.minX > 0 ? " + " + fixed(origin.minX, 3) + "cm" : "");
          var dyAdjust = origin.maxY < 0 ? " + " + fixed(-origin.maxY, 3) + "cm" : (origin.maxY > 0 ? " - " + fixed(origin.maxY, 3) + "cm" : "");
          var pageOriginHere = pageOrigin(p);
          out += "        #place(top + left, dx: -" + (pageOriginHere.x / 96 + pm.left).toFixed(4) + "in" + dxAdjust + ", dy: -" + (pageOriginHere.y / 96 + pm.top).toFixed(4) + "in" + dyAdjust + ")[" + canvasCode(pageDiagramData) + "]\n";
        }
        out += "      ]\n    ]\n";
      } else {
        var fullPageData = nodePageData + this._data + this._arrowData;
        if (fullPageData) {
          var fullOrigin = canvasOrigin(fullPageData);
          var fullDxAdjust = fixed(fullOrigin.minX, 3) + "cm";
          var fullDyAdjust = fullOrigin.maxY < 0 ? " + " + fixed(-fullOrigin.maxY, 3) + "cm" : (fullOrigin.maxY > 0 ? " - " + fixed(fullOrigin.maxY, 3) + "cm" : "");
          var pageOriginHere = pageOrigin(p);
          out += "    #place(top + left, dx: -" + (pageOriginHere.x / 96).toFixed(4) + "in + " + fullDxAdjust + ", dy: -" + (pageOriginHere.y / 96).toFixed(4) + "in" + fullDyAdjust + ")[" + canvasCode(fullPageData) + "]\n";
        }
      }
      out += "  ]\n]\n";
      if (presentation) out += "]\n";
    }
    return out;
  };

  this._pt = function (x, y, digits) {
    return "(" + fixed(x, digits) + ", " + fixed(-y, digits) + ")";
  };

  this.beginPath = function () {
    this._points = [];
    this._quadratic = null;
  };

  this.arc = function (x, y, radius, startAngle, endAngle, isReversed) {
    x *= this._scale;
    y *= this._scale;
    radius *= this._scale;
    if (endAngle - startAngle == Math.PI * 2) {
      this._append(
        "  circle(" +
        this._pt(x, y, 3) +
        ", radius: " +
        fixed(radius, 3) +
        ", stroke: " +
        typstStroke(this.strokeStyle, this.lineWidth) +
        ")\n");
      return;
    }
    if (isReversed) {
      var temp = startAngle;
      startAngle = endAngle;
      endAngle = temp;
    }
    if (endAngle < startAngle) {
      endAngle += Math.PI * 2;
    }
    if (Math.min(startAngle, endAngle) < -2 * Math.PI) {
      startAngle += 2 * Math.PI;
      endAngle += 2 * Math.PI;
    } else if (Math.max(startAngle, endAngle) > 2 * Math.PI) {
      startAngle -= 2 * Math.PI;
      endAngle -= 2 * Math.PI;
    }
    // canvas y points down, Typst y points up
    startAngle = -startAngle;
    endAngle = -endAngle;
    var sx = x + radius * Math.cos(startAngle);
    var sy = -y + radius * Math.sin(startAngle);
    this._append(
      "  arc((" +
      fixed(sx, 3) +
      ", " +
      fixed(sy, 3) +
      "), start: " +
      fixed((startAngle * 180) / Math.PI, 5) +
      "deg, delta: " +
      fixed(((endAngle - startAngle) * 180) / Math.PI, 5) +
      "deg, radius: " +
      fixed(radius, 3) +
      ", stroke: " +
      typstStroke(this.strokeStyle, this.lineWidth) +
      ")\n");
  };

  this.moveTo = this.lineTo = function (x, y) {
    this._points.push({ x: x * this._scale, y: y * this._scale });
  };
  this.quadraticCurveTo = function (cx, cy, x, y) {
    this._quadratic = { x: cx * this._scale, y: cy * this._scale };
    this._points.push({ x: x * this._scale, y: y * this._scale });
  };
  this.bezierCurveTo = function (c1x, c1y, c2x, c2y, x, y) {
    this._points.push({ x: x * this._scale, y: y * this._scale, c1: { x: c1x * this._scale, y: c1y * this._scale }, c2: { x: c2x * this._scale, y: c2y * this._scale } });
  };

  this._pointList = function () {
    var parts = [];
    for (var i = 0; i < this._points.length; i++) {
      parts.push(this._pt(this._points[i].x, this._points[i].y, 3));
    }
    return parts.join(", ");
  };

  this.stroke = function () {
    if (this._points.length < 2) return;
    if (this._points.some(function (point) { return !!point.c1; })) {
      var previous = this._points[0];
      for (var ci = 1; ci < this._points.length; ci++) {
        var curvePoint = this._points[ci];
        if (curvePoint.c1) this._append("  bezier(" + this._pt(previous.x, previous.y, 3) + ", " + this._pt(curvePoint.x, curvePoint.y, 3) + ", " + this._pt(curvePoint.c1.x, curvePoint.c1.y, 3) + ", " + this._pt(curvePoint.c2.x, curvePoint.c2.y, 3) + ", stroke: " + typstStroke(this.strokeStyle, this.lineWidth) + ")\n");
        previous = curvePoint;
      }
      return;
    }
    if (this._quadratic) {
      var a = this._points[0], b = this._points[this._points.length - 1], q = this._quadratic;
      var c1 = { x: a.x + (2 / 3) * (q.x - a.x), y: a.y + (2 / 3) * (q.y - a.y) };
      var c2 = { x: b.x + (2 / 3) * (q.x - b.x), y: b.y + (2 / 3) * (q.y - b.y) };
      this._append("  bezier(" + this._pt(a.x, a.y, 3) + ", " + this._pt(b.x, b.y, 3) + ", " + this._pt(c1.x, c1.y, 3) + ", " + this._pt(c2.x, c2.y, 3) + ", stroke: " + typstStroke(this.strokeStyle, this.lineWidth) + ")\n");
      return;
    }
    this._append(
      "  line(" +
      this._pointList() +
      ", stroke: " +
      typstStroke(this.strokeStyle, this.lineWidth) +
      ")\n");
  };

  // only used for arrowheads
  this.fill = function () {
    if (this._points.length < 3) return;
    this._append(
      "  line(" +
      this._pointList() +
      ", close: true, fill: " + typstColor(this.fillStyle) + ", stroke: none)\n");
  };

  this.measureText = function (text) {
    var c = canvas.getContext("2d");
    c.font = styleFontCSS(styleLinkFontSize);
    return c.measureText(text);
  };

  this.advancedFillText = function (text, originalText, x, y, angleOrNull, labelMode) {
    if (text.replace(/ /g, "").length == 0) return;
    var anchor = "center";
    // x and y start as the text center; move to one side when angleOrNull != null
    if (angleOrNull != null) {
      var width = this.measureText(text).width;
      var dx = Math.cos(angleOrNull);
      var dy = Math.sin(angleOrNull);
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > 0) {
          anchor = "west";
          x -= width / 2;
        } else {
          anchor = "east";
          x += width / 2;
        }
      } else {
        if (dy > 0) {
          anchor = "north";
          y -= styleLinkFontSize / 2;
        } else {
          anchor = "south";
          y += styleLinkFontSize / 2;
        }
      }
    }
    x *= this._scale;
    y *= this._scale;
    var textSize = fixed((angleOrNull == null ? styleStateFontSize : styleLinkFontSize) * 0.75, 2);
    var labelContent;
    if (labelMode !== "typst") {
      this._usesMiTeX = true;
      labelContent = "text(fill: " + typstColor(this.fillStyle) + ", font: " + JSON.stringify(styleFontName) + ", size: " + textSize +
        "pt)[#mi(" + JSON.stringify(labelToMiTeX(originalText, labelMode)) + ")]";
    } else {
      labelContent = "text(fill: " + typstColor(this.fillStyle) + ", font: " + JSON.stringify(styleFontName) + ", size: " + textSize +
        "pt, $" + labelPreviewExpression(originalText, "typst") + "$)";
    }
    this._append(
      "  content(" +
      this._pt(x, y, 3) +
      ", " +
      labelContent +
      ', anchor: "' +
      anchor +
      '")\n');
  };

  this.advancedFillMultilineText = function (originalText, x, y, angleOrNull, labelMode, fontSize) {
    var lines = String(originalText || "").split(/\r?\n/);
    if (lines.length < 2) {
      this.advancedFillText(lines[0] || "", lines[0] || "", x, y, angleOrNull, labelMode);
      return;
    }
    var anchor = "center";
    var maxWidth = Math.max.apply(null, lines.map(function (line) { return this.measureText(line).width; }, this));
    if (angleOrNull != null) {
      var dx = Math.cos(angleOrNull), dy = Math.sin(angleOrNull);
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > 0) { anchor = "west"; x -= maxWidth / 2; }
        else { anchor = "east"; x += maxWidth / 2; }
      } else if (dy > 0) {
        anchor = "north";
        y -= fontSize / 2;
      } else {
        anchor = "south";
        y += fontSize / 2;
      }
    }
    var textSize = fixed(fontSize * 0.75, 2);
    var labelContent;
    if (labelMode === "typst") {
      var typstBody = lines.map(function (line) { return labelPreviewExpression(line, "typst"); }).join(" \\" + "\n");
      labelContent = "text(fill: " + typstColor(this.fillStyle) + ", font: " + JSON.stringify(styleFontName) + ", size: " + textSize +
        "pt, $" + typstBody + "$)";
    } else {
      this._usesMiTeX = true;
      var latexRows = lines.map(function (line) {
        return "#mi(" + JSON.stringify(labelToMiTeX(line, labelMode)) + ")";
      }).join(" \\" + "\n");
      labelContent = "text(fill: " + typstColor(this.fillStyle) + ", font: " + JSON.stringify(styleFontName) + ", size: " + textSize +
        "pt)[#align(center)[\n" + latexRows + "\n]]";
    }
    this._append(
      "  content(" +
      this._pt(x * this._scale, y * this._scale, 3) +
      ", " + labelContent +
      ', anchor: "' + anchor + '")\n'
    );
  };

  this.fillCaptionText = function (text, x, y, fontSize) {
    if (!String(text || "").trim()) return;
    var textSize = fixed(fontSize * 0.75, 2);
    this._append(
      "  content(" +
      this._pt(x * this._scale, y * this._scale, 3) +
      ", text(fill: " + typstColor(this.fillStyle) + ", font: " + JSON.stringify(styleFontName) + ", size: " + textSize +
      "pt)[" + String(text).replace(/[\\#\[\]$*_`<>@]/g, "\\$&") +
      '], anchor: "center")\n'
    );
  };

  this.translate = this.save = this.restore = this.clearRect = function () {};
}
