function latexAccessibilityError(options, standalone, pages, margins, presentation) {
  if (!options) return "";
  if (!standalone || presentation) {
    return "Tagged LaTeX requires a full document, not a presentation.";
  }
  if (!String(options.title || "").trim()) return "Enter a document title for tagged LaTeX.";
  var columns = margins && margins.columns === 2 ? 2 : 1;
  var descriptions = columns === 2 ? options.columnDescriptions
    : (pages > 1 ? options.pageDescriptions : [options.description]);
  if (!Array.isArray(descriptions) || descriptions.length !== pages ||
      (columns === 2 && descriptions.some(function (row) { return !Array.isArray(row) || row.length !== 2; }))) {
    return columns === 2 ? "Enter a diagram description for each page and column." : "Enter a diagram description for each editor page.";
  }
  for (var p = 0; p < descriptions.length; p++) {
    for (var c = 0; c < columns; c++) {
      var description = columns === 2 ? descriptions[p][c] : descriptions[p];
      if (typeof description !== "string" || !description.trim()) {
        return "Enter a diagram description for editor page " + (p + 1) +
          (columns === 2 ? ", " + (c ? "right" : "left") + " column." : ".");
      }
    }
  }
  var allDescriptions = columns === 2 ? descriptions.map(function (row) { return row.join(""); }).join("") : descriptions.join("");
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(options.title + allDescriptions)) {
    return "Remove control characters from the title and diagram description.";
  }
  if (!/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(String(options.language || "").trim())) {
    return "Enter a language tag such as en-US for tagged LaTeX.";
  }
  return "";
}

// draw using this instead of a canvas and call toLaTeX() afterward
function ExportAsLaTeX() {
  this._points = [];
  this._quadratic = null;
  this._texData = "";
  this.lineWidth = 1; // set by drawUsing()
  this.strokeStyle = "black";
  this.fillStyle = "black";
  this.darkPage = false;
  this._colorName = function (color) {
    return color === styleStateColor && styleStateColor ? "fsmStateColor"
      : color === styleArrowColor && styleArrowColor ? "fsmArrowColor"
        : color || "black";
  };
  this._opts = function () {
    return "draw=" + this._colorName(this.strokeStyle) + ", line width=" + fixed(this.lineWidth * 0.75, 2) + "pt";
  };
  this._fillOpts = function () {
    return "fill=" + this._colorName(this.fillStyle);
  };
  // Clip edges are pulled inward by CLIP_INSET picture units (1 unit = 10 px), and in standalone
  // mode the page is trimmed from the top/right by ~1.37e-5 of its size (see patch_latex_trim_final.py).
  var CLIP_INSET = 0.013, PAGE_TRIM_RATIO_W = 1.3563e-5, PAGE_TRIM_RATIO_H = 1.3889e-5;
  // Real paper size in px. The editor's pageW/pageH are rounded to a whole-pixel grid; margins must be
  // measured from the real paper edges (see patch_latex_a4_margins.py).
  function paperPx(ppi) { var s = PAGE_SIZES[pageSizeKey]; return { w: s.w * ppi, h: s.h * ppi }; }
  function latexColorDefinitions() {
    var state = styleStateColor || "#000000";
    var arrow = styleArrowColor || state;
    return "\\definecolor{fsmStateColor}{HTML}{" + state.replace(/^#/, "").toUpperCase() + "}\n" +
      "\\definecolor{fsmArrowColor}{HTML}{" + arrow.replace(/^#/, "").toUpperCase() + "}\n";
  }
  this.beginNodeClip = function (page, margins, ppi, pageW, pageH) {
    var origin = typeof pageOrigin === "function" ? pageOrigin(page) : { x: 0, y: page * pageH };
    var rects = typeof pageColumnRectsForExport === "function" ? pageColumnRectsForExport(page, margins) : [];
    if (!rects.length) rects = [{ x: origin.x + margins.left * ppi, y: origin.y + margins.top * ppi,
      width: paperPx(ppi).w - (margins.left + margins.right) * ppi, height: paperPx(ppi).h - (margins.top + margins.bottom) * ppi }];
    this._texData += "\\begin{scope}\n\\clip ";
    this._texData += rects.map(function (rect) {
      return "(" + (rect.x * 0.1 + CLIP_INSET).toFixed(3) + "," + (-(rect.y + rect.height) * 0.1 + CLIP_INSET).toFixed(3) + ") rectangle (" + ((rect.x + rect.width) * 0.1 - CLIP_INSET).toFixed(3) + "," + (-rect.y * 0.1 - CLIP_INSET).toFixed(3) + ")";
    }).join(" ");
    this._texData += ";\n";
  };
  this.endNodeClip = function () { this._texData += "\\end{scope}\n"; };
  this.beginColumnNodeClip = function (page, column, margins, ppi) {
    var rects = typeof pageColumnRectsForExport === "function" ? pageColumnRectsForExport(page, margins) : [];
    var rect = rects[column];
    if (!rect) return;
    this._texData += "\\begin{scope}\n\\clip (" +
      (rect.x * 0.1 + CLIP_INSET).toFixed(3) + "," + (-(rect.y + rect.height) * 0.1 + CLIP_INSET).toFixed(3) +
      ") rectangle (" + ((rect.x + rect.width) * 0.1 - CLIP_INSET).toFixed(3) + "," + (-rect.y * 0.1 - CLIP_INSET).toFixed(3) + ");\n";
  };
  this.endColumnNodeClip = function () { this._texData += "\\end{scope}\n"; };
  this.beginArrowClip = function (pages, margins, ppi, pageW, pageH) {
    this._texData += "\\begin{scope}\n\\clip ";
    for (var p = 0; p < pages; p++) {
      var origin = typeof pageOrigin === "function" ? pageOrigin(p) : { x: 0, y: p * pageH };
      var rects = typeof pageColumnRectsForExport === "function" ? pageColumnRectsForExport(p, margins) : [];
      if (!rects.length) {
        var pm = typeof marginsAt === "function" ? marginsAt(margins, p) : (margins && margins.pages ? margins.pages[p] : margins);
        rects = [{ x: origin.x + pm.left * ppi, y: origin.y + pm.top * ppi,
          width: paperPx(ppi).w - (pm.left + pm.right) * ppi, height: paperPx(ppi).h - (pm.top + pm.bottom) * ppi }];
      }
      if (p) this._texData += " ";
      this._texData += rects.map(function (rect) {
        return "(" + (rect.x * 0.1 + CLIP_INSET).toFixed(3) + "," + (-(rect.y + rect.height) * 0.1 + CLIP_INSET).toFixed(3) + ") rectangle (" + ((rect.x + rect.width) * 0.1 - CLIP_INSET).toFixed(3) + "," + (-rect.y * 0.1 - CLIP_INSET).toFixed(3) + ")";
      }).join(" ");
    }
    this._texData += ";\n";
  };
  this.endArrowClip = function () { this._texData += "\\end{scope}\n"; };
  this.drawCurveHandle = function (x, y, r) {
    this._texData += "\\filldraw[fill=white,draw=black,line width=1.5pt] (" + fixed(x * this._scale, 3) + "," + fixed(-y * this._scale, 3) + ") circle (" + fixed(r * this._scale, 3) + ");\n";
  };
  this._scale = 0.1; // to convert pixels to document space (TikZ breaks if the numbers get too big, above 500?)

  this._fitPageData = function (data, page, margins, fit) {
    var height = pageHeightPx();
    data = data.replace(/\((-?[0-9.]+),(-?[0-9.]+)\)/g, function (m, x, y) {
      var px = Number(x) / 0.1;
      var py = -Number(y) / 0.1 - page * height;
      var outX = fit.x * PX_PER_INCH + px * fit.scale;
      var outY = fit.y * PX_PER_INCH + py * fit.scale;
      return "(" + fixed(outX * 0.1, 3) + "," + fixed(-outY * 0.1, 3) + ")";
    });
    data = data.replace(/circle \(([0-9.]+)\)/g, function (m, r) { return "circle (" + fixed(Number(r) * fit.scale, 3) + ")"; });
    data = data.replace(/:([0-9.]+)\)/g, function (m, r) { return ":" + fixed(Number(r) * fit.scale, 3) + ")"; });
    data = data.replace(/line width=([0-9.]+)pt/g, function (m, n) { return "line width=" + fixed(Number(n) * fit.scale, 2) + "pt"; });
    data = data.replace(/\\fontsize\{([0-9.]+)\}\{([0-9.]+)\}/g, function (m, size, baseline) {
      return "\\fontsize{" + fixed(Number(size) * fit.scale, 2) + "}{" + fixed(Number(baseline) * fit.scale, 2) + "}";
    });
    return data;
  };

  // json: optional snapshot string, embedded as a comment so the diagram can be restored later.
  // standalone: full document (cropped to the diagram) vs. just the tikzpicture to paste.
  function escapePlainText(text) {
    var replacements = { "\\": "\\textbackslash{}", "{": "\\{", "}": "\\}", "$": "\\$", "&": "\\&", "#": "\\#", "%": "\\%", "_": "\\_", "^": "\\textasciicircum{}", "~": "\\textasciitilde{}" };
    return String(text || "").replace(/[\\{}$&#%_^~]/g, function (ch) { return replacements[ch]; });
  }
  function escapeTaggedText(text) {
    return escapePlainText(text).replace(/\\textbackslash\{\}/g, "\\FSMBackslash{}")
      .replace(/\\textasciicircum\{\}/g, "\\FSMCaret{}")
      .replace(/\\textasciitilde\{\}/g, "\\FSMTilde{}");
  }
  function flowTextLatex(text, preserveParagraphStyle) {
    return String(text || "").trim().split(/\n\s*\n/).filter(Boolean).map(function (paragraph) {
      return (preserveParagraphStyle ? "" : "\\noindent ") + escapePlainText(paragraph.replace(/\s*\n\s*/g, " "));
    }).join("\n\\par\n");
  }
  function latexFontPreamble() {
    var fontName = typeof styleFontName === "string" && styleFontName ? styleFontName : "Times New Roman";
    var mathFontMap = {
      "Times New Roman": "TeX Gyre Termes Math",
      "Georgia": "TeX Gyre Termes Math",
      "Palatino Linotype": "TeX Gyre Pagella Math",
      "Cambria": "Cambria Math",
      "New Computer Modern": "NewComputerModern Math",
      "Arial": "TeX Gyre DejaVu Math",
      "Helvetica": "TeX Gyre DejaVu Math",
      "Verdana": "TeX Gyre DejaVu Math",
      "Calibri": "TeX Gyre DejaVu Math",
      "Trebuchet MS": "TeX Gyre DejaVu Math",
      "Courier New": "TeX Gyre DejaVu Math",
    };
    var preferredMath = mathFontMap[fontName] || "Latin Modern Math";
    var textFontLine = "\\IfFontExistsTF{" + fontName + "}{\\setmainfont{" + fontName + "}}{\\setmainfont{Latin Modern Roman}}\n";
    var mathFontLine = preferredMath === "Latin Modern Math"
      ? "\\setmathfont{Latin Modern Math}\n"
      : "\\IfFontExistsTF{" + preferredMath + "}{\\setmathfont{" + preferredMath + "}}{\\setmathfont{Latin Modern Math}}\n";
    return textFontLine + mathFontLine +
      "% Selected text font: " + fontName + " (OpenType math companion: " + preferredMath + ", fallback: Latin Modern Math).\n";
  }
  this.toLaTeX = function (json, standalone, pages, margins, constrainMargins, pageMode, followingText, flowOptions, precedingText, presentation, accessibility) {
    var data = "";
    if (json) {
      var chars = Array.from(String(json).replace(/[\r\n]+/g, " "));
      for (var start = 0; start < chars.length; start += 4096) {
        data += (start ? "% fsm-data+: " : "% fsm-data: ") + chars.slice(start, start + 4096).join("") + "\n";
      }
    }
    var pageColors = this.darkPage ? "\\pagecolor{black}\n\\color{white}\n" : "\\pagecolor{white}\n\\color{black}\n";
    pages = Math.max(1, Math.min(20, Math.round(pages || 1)));
    margins = margins || { top: 1, bottom: 1, left: 1, right: 1 };
    var paged = "";
    var pageSize = PAGE_SIZES[pageSizeKey];
    var exportProfile = margins.preset || (pageMargins && pageMargins.preset) || "apa";
    var ieeeTwoColumn = exportProfile === "ieee2" && !!pageSize.paper;
    var customTwoColumn = exportProfile === "custom2" || (exportProfile === "ieee2" && !pageSize.paper);
    var twoColumnProfile = ieeeTwoColumn || customTwoColumn;
    var accessibilityError = latexAccessibilityError(accessibility, standalone, pages,
      { columns: twoColumnProfile ? 2 : 1 }, presentation);
    if (accessibilityError) throw new Error(accessibilityError);
    if (accessibility && pageMode !== "flow") throw new Error("Tagged LaTeX requires fit-to-content layout.");
    function marginFor(p) {
      return typeof marginsAt === "function" ? marginsAt(margins, p) : (margins && margins.pages && margins.pages.length ? margins.pages[Math.max(0, Math.min(margins.pages.length - 1, p))] : margins);
    }
    function shiftPageData(texData, p) {
      if (!p) return texData;
      var origin = pageOrigin(p), dx = origin.x * 0.1, dy = origin.y * 0.1;
      return texData.replace(/\((-?[0-9.]+),(-?[0-9.]+)\)/g, function (m, x, y) {
        return "(" + fixed(Number(x) - dx, 4) + "," + fixed(Number(y) + dy, 4) + ")";
      });
    }
    function texCoordBounds(texData, yMinLimit, yMaxLimit) {
      var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      texData.replace(/\((-?[0-9.]+),(-?[0-9.]+)\)/g, function (m, x, y) {
        var nx = Number(x), ny = Number(y);
        if (ny < yMinLimit || ny > yMaxLimit) return m;
        if (nx < minX) minX = nx;
        if (nx > maxX) maxX = nx;
        if (ny < minY) minY = ny;
        if (ny > maxY) maxY = ny;
        return m;
      });
      return isFinite(minX) ? { minX: minX, maxX: maxX, minY: minY, maxY: maxY } : null;
    }
    function flowPagePicture(pageData, pm, pwPx, phPx, constrain, hasBeforeOnPage, pageInk, pageIndex, columnIndex) {
      var boxLeft, boxRight, boxTop, boxBottom, clipLeft, clipRight, clipTop, clipBottom;
      if (constrain) {
        var leftPx = pm.left * 96, rightPx = pwPx - pm.right * 96;
        var topMarginPx = pm.top * 96, bottomMarginPx = phPx - pm.bottom * 96;
        if (rightPx <= leftPx + 1) { leftPx = 0; rightPx = pwPx; }
        if (bottomMarginPx <= topMarginPx + 1) { topMarginPx = 0; bottomMarginPx = phPx; }
        var yTopPx = (hasBeforeOnPage && pageInk && !pageInk.empty) ? Math.max(topMarginPx, Math.min(bottomMarginPx - 1, pageInk.y)) : topMarginPx;
        var yBottomPx = (pageInk && !pageInk.empty) ? Math.min(bottomMarginPx, Math.max(yTopPx + 1, pageInk.y + pageInk.height)) : bottomMarginPx;
        // Pull the outer bounding box inward by 0.02 picture units (~0.015pt) when at full
        // printable width/height so TikZ picture dimensions never exceed \textwidth/\textheight.
        boxLeft = leftPx * 0.1; boxRight = rightPx * 0.1 - 0.02;
        boxTop = -yTopPx * 0.1; boxBottom = -yBottomPx * 0.1 + 0.02;
        if (boxRight <= boxLeft + 0.1) boxRight = rightPx * 0.1;
        if (boxBottom >= boxTop - 0.1) boxBottom = -yBottomPx * 0.1;
        clipLeft = boxLeft + CLIP_INSET; clipRight = boxRight - CLIP_INSET;
        clipTop = boxTop - CLIP_INSET; clipBottom = boxBottom + CLIP_INSET;
        if (clipRight <= clipLeft) { clipLeft = boxLeft; clipRight = boxRight; }
        if (clipTop <= clipBottom) { clipTop = boxTop; clipBottom = boxBottom; }
      } else {
        var lPx = pm.left * 96, rPx = pwPx - pm.right * 96;
        var tPx = pm.top * 96, bPx = phPx - pm.bottom * 96;
        boxLeft = lPx * 0.1; boxRight = rPx * 0.1;
        boxTop = -((hasBeforeOnPage && pageInk && !pageInk.empty) ? pageInk.y : tPx) * 0.1;
        boxBottom = -(pageInk && !pageInk.empty ? pageInk.y + pageInk.height : bPx) * 0.1;
        if (pageInk && !pageInk.empty) {
          boxLeft = Math.min(boxLeft, pageInk.x * 0.1);
          boxRight = Math.max(boxRight, (pageInk.x + pageInk.width) * 0.1);
          boxTop = Math.max(boxTop, -pageInk.y * 0.1);
          boxBottom = Math.min(boxBottom, -(pageInk.y + pageInk.height) * 0.1);
        }
        var pad = (typeof nodeRadius === "number" ? nodeRadius : 30) * 0.1 + 0.5;
        var tb = texCoordBounds(pageData, -phPx * 0.1 - pad, pad);
        if (tb) {
          boxLeft = Math.min(boxLeft, tb.minX - pad);
          boxRight = Math.max(boxRight, tb.maxX + pad);
          boxTop = Math.max(boxTop, Math.min(0, tb.maxY + pad));
          boxBottom = Math.min(boxBottom, Math.max(-phPx * 0.1, tb.minY - pad));
        }
        if (boxRight <= boxLeft + 0.1) { boxLeft = 0; boxRight = pwPx * 0.1; }
        if (boxTop <= boxBottom + 0.1) { boxTop = 0; boxBottom = -phPx * 0.1; }
        clipLeft = boxLeft; clipRight = boxRight; clipTop = boxTop; clipBottom = boxBottom;
      }
      var description = accessibility && (twoColumnProfile ? accessibility.columnDescriptions[pageIndex][columnIndex]
        : pages > 1 ? accessibility.pageDescriptions[pageIndex] : accessibility.description);
      var alt = description ? ",alt={" + escapeTaggedText(description.trim().replace(/\s+/g, " ")) + "}" : "";
      return "\\begin{tikzpicture}[x=0.264583cm,y=0.264583cm" + alt + "]\n" +
        latexColorDefinitions() +
        "\\path[use as bounding box] (" + boxLeft.toFixed(4) + "," + boxTop.toFixed(4) + ") rectangle (" + boxRight.toFixed(4) + "," + boxBottom.toFixed(4) + ");\n" +
        "\\clip (" + clipLeft.toFixed(4) + "," + clipTop.toFixed(4) + ") rectangle (" + clipRight.toFixed(4) + "," + clipBottom.toFixed(4) + ");\n" +
        "\\tikzstyle{every node}+=[inner sep=0pt]\n" +
        pageData +
        "\\end{tikzpicture}\n";
    }
    if (presentation) {
      var frames = "";
      for (var slide = 0; slide < pages; slide++) {
        frames += "\\begin{frame}[plain]\n" +
          "\\begin{tikzpicture}[remember picture,overlay]\n" +
          "\\begin{scope}[shift={(current page.north west)}]\n" +
          "\\begin{scope}[x=0.264583cm,y=0.264583cm]\n" +
          "\\clip (0,0) rectangle (" + (pageSize.w * 9.6).toFixed(3) + "," + (-pageSize.h * 9.6).toFixed(3) + ");\n" +
          "\\tikzstyle{every node}+=[inner sep=0pt]\n" +
          latexColorDefinitions() + shiftPageData(this._texData, slide) +
          "\\end{scope}\n\\end{scope}\n\\end{tikzpicture}\n\\end{frame}\n";
      }
      return data + "\\documentclass{beamer}\n" +
        "\\geometry{paperwidth=" + pageSize.w.toFixed(5) + "in,paperheight=" + pageSize.h.toFixed(5) + "in}\n" +
        "\\usepackage{amsmath,amssymb}\n\\usepackage{fontspec}\n\\usepackage{unicode-math}\n\\usepackage{tikz}\n" +
        latexFontPreamble() + "\\setbeamertemplate{navigation symbols}{}\n" +
        "\\setbeamercolor{background canvas}{bg=" + (this.darkPage ? "black" : "white") + "}\n" +
        "\\begin{document}\n" + pageColors + frames + "\\end{document}\n";
    }
    if (pageMode === "flow") {
      var pwPx = paperPx(96).w, phPx = paperPx(96).h;
      var beforeBody = flowTextLatex(precedingText, ieeeTwoColumn), textBody = flowTextLatex(followingText, ieeeTwoColumn);
      var gapDefault = typeof exportDiagramGapInches === "function" ? exportDiagramGapInches() : 0.25;
      var gapIn = (flowOptions && typeof flowOptions.gap === "number" ? flowOptions.gap / 96 : gapDefault).toFixed(4);
      var pageBounds = flowOptions && Array.isArray(flowOptions.pageBounds) ? flowOptions.pageBounds : [];
      function wrapFittedBox(picture, reserveAfter) {
        var box = "\\begingroup\n\\sbox0{" + picture + "}\n\\sbox1{\\copy0}\n";
        box += "\\ifdim\\wd1>\\linewidth \\sbox1{\\resizebox{\\linewidth}{!}{\\copy0}}\\fi\n";
        box += "\\ifdim\\pagegoal>\\textheight \\dimen0=\\textheight \\else \\dimen0=\\dimexpr\\pagegoal-\\pagetotal\\relax \\fi\n";
        box += "\\dimen0=\\dimexpr\\dimen0-1pt" + (reserveAfter ? "-" + gapIn + "in-\\baselineskip" : "") + "\\relax\n";
        box += "\\ifdim\\dimen0<1pt \\dimen0=1pt \\fi\n";
        box += "\\ifdim\\dimexpr\\ht1+\\dp1\\relax>\\dimen0 \\sbox1{\\resizebox{!}{\\dimen0}{\\copy1}}\\fi\n";
        box += "\\noindent\\usebox1\\par\n\\endgroup\n";
        return box;
      }
      // Use a real zero-width box for vertical gaps before a fitted diagram so TeX
      // immediately accounts for the gap in \pagetotal before \dimen0 is computed.
      var flowGapBox = "\\par\\nointerlineskip\\vbox to " + gapIn + "in{}\\nointerlineskip\n";
      function flowTextBlock(body) {
        if (!body) return "";
        return twoColumnProfile ? body + "\\par\n" : "{\\fontsize{12}{18}\\selectfont\n" + body + "\\par}\n";
      }
      function flowColumnPicture(page, column) {
        var rects = typeof pageColumnRectsForExport === "function"
          ? pageColumnRectsForExport(page, margins)
          : [];
        var rect = rects[column];
        if (!rect) return "";
        var pageData = shiftPageData(this._texData, page);
        var origin = pageOrigin(page);
        var rectLeft = rect.x - origin.x, rectTop = rect.y - origin.y;
        pageData = pageData.replace(/\((-?[0-9.]+),(-?[0-9.]+)\)/g, function (match, x, y) {
          return "(" + fixed(Number(x) - rectLeft * 0.1, 4) + "," + fixed(Number(y) + rectTop * 0.1, 4) + ")";
        });
        return flowPagePicture(pageData, { left: 0, right: 0, top: 0, bottom: 0 },
          Math.max(1, rect.width), Math.max(1, rect.height), accessibility ? true : constrainMargins, false, null, page, column);
      }
      function twoColumnFigure(page, hostScope) {
        var width = "\\dimexpr(\\textwidth-\\columnsep)/2\\relax";
        var figure = accessibility ? "\\noindent\n" : (hostScope ? "\\clearpage\n" : "") + "\\begin{figure*}[p]\n\\centering\n";
        for (var column = 0; column < 2; column++) {
          if (accessibility) {
            var rect = pageColumnRectsForExport(page, margins)[column];
            var origin = pageOrigin(page);
            var left = (rect.x - origin.x) / 96, top = (rect.y - origin.y) / 96;
            figure += "\\makebox[0pt][l]{\\hspace*{\\dimexpr " + left.toFixed(5) +
              "in-1in-\\hoffset-\\ifodd\\value{page}\\oddsidemargin\\else\\evensidemargin\\fi\\relax}" +
              "\\raisebox{\\dimexpr-\\height+\\baselineskip-" + top.toFixed(5) +
              "in+1in+\\voffset+\\topmargin+\\headheight+\\headsep\\relax}[0pt][0pt]{";
            figure += flowColumnPicture.call(this, page, column) + "}}%\n";
          } else {
            if (column) figure += "\\hfill\n";
            figure += "\\begin{minipage}[t][\\textheight][t]{" + width + "}\n\\centering\n";
            figure += wrapFittedBox(flowColumnPicture.call(this, page, column), false);
            figure += "\\end{minipage}\n";
          }
        }
        if (accessibility) figure += "\\par\n";
        else {
          figure += "\\end{figure*}\n";
          if (hostScope) figure += "\\clearpage\n";
        }
        return figure;
      }
      if (!standalone) {
        var embeddedBody = "";
        if (beforeBody) embeddedBody += "\\par\n" + flowTextBlock(beforeBody) + flowGapBox;
        if (twoColumnProfile) {
          for (var fp = 0; fp < pages; fp++) embeddedBody += twoColumnFigure.call(this, fp, true);
        } else {
          for (var fp = 0; fp < pages; fp++) {
            if (fp) embeddedBody += "\\FSMPageBreak\n";
            var embPic = flowPagePicture(shiftPageData(this._texData, fp), marginFor(fp), pwPx, phPx, constrainMargins, fp === 0 && !!beforeBody, pageBounds[fp]);
            embeddedBody += wrapFittedBox(embPic, fp === pages - 1 && !!textBody);
          }
        }
        if (textBody) embeddedBody += "\\vspace*{" + gapIn + "in}\n" + flowTextBlock(textBody);
        var pmFirst = marginFor(0);
        var hostProfileNote = ieeeTwoColumn
          ? "% Insert in an IEEEtran conference two-column document; each editor page is a physical page with left and right diagram columns.\n"
          : customTwoColumn
            ? "% Insert in a two-column host document; set \\columnsep to " + pageColumnGapInches() + "in. Each editor page is a physical page with left and right diagram columns.\n"
            : "";
        return data +
          "% Requires \\usepackage{fontspec,unicode-math,tikz,graphicx,amsmath,amssymb} in the host document.\n" +
          "% Compile with XeLaTeX or LuaLaTeX. unicode-math requires an OpenType math font containing the requested glyph.\n" +
          hostProfileNote +
          "% Selected paper size: " + pageSize.w.toFixed(4) + "in x " + pageSize.h.toFixed(4) + "in; page 1 margins top=" + pmFirst.top + "in, bottom=" + pmFirst.bottom + "in, left=" + pmFirst.left + "in, right=" + pmFirst.right + "in.\n" +
          "\\providecommand{\\FSMPageBreak}{\\newpage}\n" + pageColors +
          embeddedBody;
      }
      var pm0 = marginFor(0), prevPm = pm0;
      var flowBody = "";
      if (beforeBody) flowBody += flowTextBlock(beforeBody) + flowGapBox;
      if (twoColumnProfile) {
        if (accessibility) flowBody += "\\onecolumn\n";
        for (var twoColPage = 0; twoColPage < pages; twoColPage++) {
          if (accessibility && twoColPage) flowBody += "\\newpage\n";
          flowBody += twoColumnFigure.call(this, twoColPage, true);
        }
        if (accessibility && textBody) flowBody += "\\twocolumn\n";
      } else {
        for (var p = 0; p < pages; p++) {
          var pm = marginFor(p);
          if (p) {
            if (pm.top !== prevPm.top || pm.bottom !== prevPm.bottom || pm.left !== prevPm.left || pm.right !== prevPm.right) {
              flowBody += "\\newgeometry{top=" + pm.top + "in,bottom=" + pm.bottom + "in,left=" + pm.left + "in,right=" + pm.right + "in}\n";
            } else {
              flowBody += "\\newpage\n";
            }
            prevPm = pm;
          }
          var flowPic = flowPagePicture(shiftPageData(this._texData, p), pm, pwPx, phPx, constrainMargins, p === 0 && !!beforeBody, pageBounds[p], p);
          if ((p === 0 && beforeBody) || !constrainMargins) flowBody += wrapFittedBox(flowPic, false);
          else flowBody += "\\noindent " + flowPic + "\\par\n";
        }
      }
      if (textBody) flowBody += "\\vspace*{" + gapIn + "in}\n" + flowTextBlock(textBody);
      var documentClass = ieeeTwoColumn
        ? "\\documentclass[conference" + (pageSizeKey === "a4" ? ",a4paper" : "") + "]{IEEEtran}\n"
        : customTwoColumn ? "\\documentclass[twocolumn]{article}\n" : "\\documentclass{article}\n";
      var pageSetupMargins = customTwoColumn && margins.base ? margins.base : pm0;
      var pageSetup = ieeeTwoColumn
        ? ""
        : "\\usepackage[paperwidth=" + pageSize.w.toFixed(4) + "in,paperheight=" + pageSize.h.toFixed(4) + "in,top=" + pageSetupMargins.top + "in,bottom=" + pageSetupMargins.bottom + "in,left=" + pageSetupMargins.left + "in,right=" + pageSetupMargins.right + "in]{geometry}\n";
      var columnSetup = customTwoColumn
        ? "\\setlength{\\columnsep}{" + pageColumnGapInches(exportProfile) + "in}\n"
        : "";
      var nativePackages = "\\usepackage{amsmath,amssymb,tikz,graphicx}\n";
      var fontPackages = ieeeTwoColumn && !accessibility ? "" : "\\usepackage{fontspec}\n\\usepackage{unicode-math}\n" + latexFontPreamble();
      var paragraphSetup = ieeeTwoColumn ? "" : "\\setlength{\\parindent}{0pt}\n\\setlength{\\parskip}{0pt}\n";
      var taggedMetadata = accessibility
        ? "\\DocumentMetadata{lang=" + accessibility.language.trim() + ",pdfstandard=ua-2,tagging=on,tagging-setup={math/setup={mathml-SE}}}\n"
        : "";
      var taggedTitle = accessibility
        ? "\\ExplSyntaxOn\n\\cs_new:Npn \\FSMBackslash { \\char_generate:nn {92}{12} }\n" +
          "\\cs_new:Npn \\FSMCaret { \\char_generate:nn {94}{12} }\n\\cs_new:Npn \\FSMTilde { \\char_generate:nn {126}{12} }\n\\ExplSyntaxOff\n" +
          "\\usepackage{hyperref}\n\\hypersetup{pdftitle={" + escapeTaggedText(accessibility.title.trim().replace(/\s+/g, " ")) + "},pdfdisplaydoctitle}\n"
        : "";
      return data + taggedMetadata + documentClass + pageSetup + columnSetup +
        nativePackages + fontPackages +
        taggedTitle + "\\pagestyle{empty}\n" + paragraphSetup +
        "\\begin{document}\n" + pageColors + flowBody + "\\end{document}\n";
    }
    var width = pageSize.w * 9.6, height = pageSize.h * 9.6;
    var outputPages = pageMode === false ? 1 : pages;
    var trimW = standalone ? width * PAGE_TRIM_RATIO_W : 0;
    var trimH = standalone ? height * PAGE_TRIM_RATIO_H : 0;
    if (pageMode === false) {
      if (typeof pagesLayOutHorizontally === "function" && pagesLayOutHorizontally()) width *= pages;
      else height *= pages;
    }
    for (var p = 0; p < outputPages; p++) {
      if (p && !standalone) paged += "\\FSMPageBreak\n";
      var pageData = pageMode !== false ? shiftPageData(this._texData, p) : this._texData;
      pageData = latexColorDefinitions() + pageData;
      var picture =
        "\\begin{tikzpicture}[x=0.264583cm,y=0.264583cm]\n" +
        "\\path[use as bounding box] (0," + (-trimH).toFixed(6) + ") rectangle (" + (width - trimW).toFixed(6) + "," + (-height).toFixed(3) + ");\n" +
        "\\clip (0," + (-trimH).toFixed(6) + ") rectangle (" + (width - trimW).toFixed(6) + "," + (-height).toFixed(3) + ");\n" +
        "\\tikzstyle{every node}+=[inner sep=0pt]\n" +
        pageData +
        "\\end{tikzpicture}\n";
      if (!standalone && pageMode !== false) {
        picture =
          "\\thispagestyle{empty}\n" +
          "\\begin{tikzpicture}[remember picture,overlay]\n" +
          "\\begin{scope}[shift={(current page.north west)}]\n" +
          "\\begin{scope}[x=0.264583cm,y=0.264583cm]\n" +
          "\\clip (0,0) rectangle (" + width.toFixed(3) + "," + (-height).toFixed(3) + ");\n" +
          "\\tikzstyle{every node}+=[inner sep=0pt]\n" + pageData +
          "\\end{scope}\n\\end{scope}\n\\end{tikzpicture}\\null\n";
      }
      paged += picture;
    }
    if (!standalone) {
      var headerComment =
        "% Note on LaTeX page geometry vs. diagram clipping:\n" +
        "% - The FSM diagram overlay clips its own states and arrows to each page's printable area using TikZ clipping.\n" +
        "% - This snippet does NOT alter your host document's physical page geometry (\\geometry).\n" +
        "% - To match host page text margins with each diagram page, use \\newgeometry{top=...in,bottom=...in,left=...in,right=...in} before each page.\n";
      return data + headerComment +
        "% Needs \\usepackage{fontspec,unicode-math,tikz,amsmath,amssymb}; compile with XeLaTeX or LuaLaTeX. set the host document to the selected paper size.\n" +
        "% unicode-math needs an OpenType math font containing the requested glyph.\n" +
        "% If the host uses the standalone class, add the tikz option to its documentclass in the preamble.\n" +
        "\\providecommand{\\FSMPageBreak}{\\newpage}\n" + pageColors + paged;
    }
    return (
      data +
      "\\documentclass[tikz,border=0pt]{standalone}\n" +
      "\\usepackage{amsmath,amssymb}\n\\usepackage{fontspec}\n\\usepackage{unicode-math}\n\\usepackage{tikz}\n" +
      latexFontPreamble() +
      "\\pagestyle{empty}\n\\setlength{\\parindent}{0pt}\n\\setlength{\\parskip}{0pt}\n" +
      "\n" +
      "\\begin{document}\n" +
      pageColors +
      paged +
      "\\end{document}\n"
    );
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
      this._texData +=
        "\\draw [" +
        this._opts() +
        "] (" +
        fixed(x, 3) +
        "," +
        fixed(-y, 3) +
        ") circle (" +
        fixed(radius, 3) +
        ");\n";
    } else {
      if (isReversed) {
        var temp = startAngle;
        startAngle = endAngle;
        endAngle = temp;
      }
      if (endAngle < startAngle) {
        endAngle += Math.PI * 2;
      }
      // TikZ needs the angles to be in between -2pi and 2pi or it breaks
      if (Math.min(startAngle, endAngle) < -2 * Math.PI) {
        startAngle += 2 * Math.PI;
        endAngle += 2 * Math.PI;
      } else if (Math.max(startAngle, endAngle) > 2 * Math.PI) {
        startAngle -= 2 * Math.PI;
        endAngle -= 2 * Math.PI;
      }
      startAngle = -startAngle;
      endAngle = -endAngle;
      this._texData +=
        "\\draw [" +
        this._opts() +
        "] (" +
        fixed(x + radius * Math.cos(startAngle), 3) +
        "," +
        fixed(-y + radius * Math.sin(startAngle), 3) +
        ") arc (" +
        fixed((startAngle * 180) / Math.PI, 5) +
        ":" +
        fixed((endAngle * 180) / Math.PI, 5) +
        ":" +
        fixed(radius, 3) +
        ");\n";
    }
  };
  this.moveTo = this.lineTo = function (x, y) {
    x *= this._scale;
    y *= this._scale;
    this._points.push({ x: x, y: y });
  };
  this.quadraticCurveTo = function (cx, cy, x, y) {
    this._quadratic = { cx: cx * this._scale, cy: cy * this._scale };
    this._points.push({ x: x * this._scale, y: y * this._scale });
  };
  this.bezierCurveTo = function (c1x, c1y, c2x, c2y, x, y) {
    this._points.push({ x: x * this._scale, y: y * this._scale, c1: { x: c1x * this._scale, y: c1y * this._scale }, c2: { x: c2x * this._scale, y: c2y * this._scale } });
  };
  this.stroke = function () {
    if (this._points.length == 0) return;
    if (this._points.some(function (point) { return !!point.c1; }) && this._points.length >= 2) {
      var first = this._points[0];
      this._texData += "\\draw [" + this._opts() + "] (" + fixed(first.x, 3) + "," + fixed(-first.y, 3) + ")";
      for (var ci = 1; ci < this._points.length; ci++) {
        var curvePoint = this._points[ci];
        if (curvePoint.c1) this._texData += " .. controls (" + fixed(curvePoint.c1.x, 3) + "," + fixed(-curvePoint.c1.y, 3) + ") and (" + fixed(curvePoint.c2.x, 3) + "," + fixed(-curvePoint.c2.y, 3) + ") .. (" + fixed(curvePoint.x, 3) + "," + fixed(-curvePoint.y, 3) + ")";
        else this._texData += " -- (" + fixed(curvePoint.x, 3) + "," + fixed(-curvePoint.y, 3) + ")";
      }
      this._texData += ";\n";
      return;
    }
    if (this._quadratic && this._points.length >= 2) {
      var a = this._points[0], b = this._points[this._points.length - 1], q = this._quadratic;
      var c1 = { x: a.x + (2 / 3) * (q.cx - a.x), y: a.y + (2 / 3) * (q.cy - a.y) };
      var c2 = { x: b.x + (2 / 3) * (q.cx - b.x), y: b.y + (2 / 3) * (q.cy - b.y) };
      this._texData += "\\draw [" + this._opts() + "] (" + fixed(a.x, 3) + "," + fixed(-a.y, 3) + ") .. controls (" + fixed(c1.x, 3) + "," + fixed(-c1.y, 3) + ") and (" + fixed(c2.x, 3) + "," + fixed(-c2.y, 3) + ") .. (" + fixed(b.x, 3) + "," + fixed(-b.y, 3) + ");\n";
      return;
    }
    this._texData += "\\draw [" + this._opts() + "]";
    for (var i = 0; i < this._points.length; i++) {
      var p = this._points[i];
      this._texData +=
        (i > 0 ? " --" : "") +
        " (" +
        fixed(p.x, 2) +
        "," +
        fixed(-p.y, 2) +
        ")";
    }
    this._texData += ";\n";
  };
  this.fill = function () {
    if (this._points.length == 0) return;
    this._texData += "\\fill [" + this._fillOpts() + "]";
    for (var i = 0; i < this._points.length; i++) {
      var p = this._points[i];
      this._texData +=
        (i > 0 ? " --" : "") +
        " (" +
        fixed(p.x, 2) +
        "," +
        fixed(-p.y, 2) +
        ")";
    }
    this._texData += ";\n";
  };
  this.measureText = function (text) {
    var c = canvas.getContext("2d");
    c.font = styleFontCSS(styleLinkFontSize);
    return c.measureText(text);
  };
  this.advancedFillText = function (text, originalText, x, y, angleOrNull, labelMode) {
    if (text.replace(" ", "").length > 0) {
      var nodeParams = "";
      // x and y start off as the center of the text, but will be moved to one side of the box when angleOrNull != null
      if (angleOrNull != null) {
        var width = this.measureText(text).width;
        var dx = Math.cos(angleOrNull);
        var dy = Math.sin(angleOrNull);
        if (Math.abs(dx) > Math.abs(dy)) {
          if (dx > 0) ((nodeParams = "[right] "), (x -= width / 2));
          else ((nodeParams = "[left] "), (x += width / 2));
        } else {
          if (dy > 0) ((nodeParams = "[below] "), (y -= styleLinkFontSize / 2));
          else ((nodeParams = "[above] "), (y += styleLinkFontSize / 2));
        }
      }
      x *= this._scale;
      y *= this._scale;
      this._texData +=
        "\\draw (" +
        fixed(x, 2) +
        "," +
        fixed(-y, 2) +
        ") node " +
        latexNodeParams((nodeParams ? nodeParams + "," : "") + "text=" + this._colorName(this.fillStyle), angleOrNull) +
        "{$" +
        labelToLatexMath(originalText, labelMode) +
        "$};\n";
    }
  };

  this.advancedFillMultilineText = function (originalText, x, y, angleOrNull, labelMode, fontSize) {
    var lines = String(originalText || "").split(/\r?\n/);
    if (lines.length < 2) {
      this.advancedFillText(lines[0] || "", lines[0] || "", x, y, angleOrNull, labelMode);
      return;
    }
    var width = Math.max.apply(null, lines.map(function (line) { return this.measureText(line).width; }, this));
    var nodeParams = "align=center";
    if (angleOrNull != null) {
      var dx = Math.cos(angleOrNull), dy = Math.sin(angleOrNull);
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > 0) { nodeParams += ", right"; x -= width / 2; }
        else { nodeParams += ", left"; x += width / 2; }
      } else if (dy > 0) {
        nodeParams += ", below";
        y -= fontSize / 2;
      } else {
        nodeParams += ", above";
        y += fontSize / 2;
      }
    }
    var body = lines.map(function (line) { return labelToLatexMath(line, labelMode); }).join(" \\\\" + "\n");
    this._texData +=
      "\\draw (" + fixed(x * this._scale, 2) + "," + fixed(-y * this._scale, 2) + ") node " +
      latexNodeParams((nodeParams ? nodeParams + "," : "") + "text=" + this._colorName(this.fillStyle), angleOrNull) +
      "{$\\begin{gathered}\n" + body + "\n\\end{gathered}$};\n";
  };

  this.fillCaptionText = function (text, x, y, fontSize) {
    if (!String(text || "").trim()) return;
    var pt = fixed(fontSize * 0.75, 2);
    var lead = fixed(fontSize * 0.75 * 1.2, 2);
    this._texData +=
      "\\draw (" +
      fixed(x * this._scale, 2) +
      "," +
      fixed(-y * this._scale, 2) +
      ") node [text=" + this._colorName(this.fillStyle) + ",font=\\fontsize{" + pt + "}{" + lead + "}\\selectfont] {" +
      escapePlainText(text) +
      "};\n";
  };

  this.translate = this.save = this.restore = this.clearRect = function () {};
}
