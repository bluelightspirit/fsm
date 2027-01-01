function pandocPlainText(text) {
  return String(text || "").trim().split(/\n\s*\n/).filter(Boolean).map(function (paragraph) {
    return paragraph.replace(/\s*\n\s*/g, " ").replace(/[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/g, "\\$&");
  }).join("\n\n");
}

function pandocDocumentHeader(tikz, layout) {
  if (!tikz && !layout) return "";
  var lines = ["---"];
  if (layout) {
    function inches(value) {
      if (typeof value !== "number" || !isFinite(value) || value < 0) throw new Error("Invalid Pandoc page layout.");
      return String(Number(value.toFixed(5))) + "in";
    }
    var width = inches(layout.width), height = inches(layout.height), gap = inches(layout.gap);
    var top = inches(layout.margins.top), bottom = inches(layout.margins.bottom);
    var left = inches(layout.margins.left), right = inches(layout.margins.right);
    if (!layout.width || !layout.height || (layout.columns !== 1 && layout.columns !== 2)) {
      throw new Error("Invalid Pandoc page layout.");
    }
    lines.push("geometry:", "  - paperwidth=" + width, "  - paperheight=" + height,
      "  - top=" + top, "  - bottom=" + bottom, "  - left=" + left, "  - right=" + right,
      "margin: {top: " + top + ", bottom: " + bottom + ", left: " + left + ", right: " + right + "}",
      "columns: " + layout.columns);
    if (layout.typstPaper) lines.push("papersize: " + layout.typstPaper);
    if (layout.columns === 2) lines.push("classoption: [twocolumn]");
  }
  if (tikz || layout) {
    lines.push("header-includes:");
    if (tikz) lines.push("  - \\usepackage{tikz,graphicx}", "  - \\usepackage{amsmath,amssymb}");
    if (layout && layout.columns === 2) lines.push("  - \\setlength{\\columnsep}{" + gap + "}");
    if (layout) {
      lines.push("  - |", "    ```{=typst}");
      if (layout.typstPaper) lines.push("    #set columns(gutter: " + gap + ")");
      else lines.push('    #panic("This Pandoc Typst document requires a Letter or A4 portrait page size. Choose one in FSM Designer or disable full-document settings.")');
      lines.push("    ```");
    }
  }
  lines.push("---");
  return lines.join("\n") + "\n\n";
}

function pandocMarkdown(snapshot, before, body, after, tikz, layout) {
  var header = pandocDocumentHeader(tikz, layout);
  var comment = "<!-- fsm-data: " + snapshot.replace(/--/g, "\\u002d\\u002d") + " -->";
  return [header + comment, pandocPlainText(before), body, pandocPlainText(after)]
    .filter(Boolean).join("\n\n") + "\n";
}

function pandocRawLatex(tex, background, paged, offsetX) {
  var start = tex.indexOf("\\begin{tikzpicture}");
  var end = tex.lastIndexOf("\\end{tikzpicture}");
  if (start < 0 || end < start) throw new Error("The LaTeX exporter did not produce a TikZ picture.");
  var picture = tex.slice(start, end + "\\end{tikzpicture}".length);
  if (background) {
    var clip = /^\\clip[^\n]*;$/m;
    if (!clip.test(picture)) throw new Error("The TikZ picture has no canvas clipping boundary.");
    picture = picture.replace(clip, "$&\n\\fill[" + background + "] (current bounding box.south west) rectangle (current bounding box.north east);");
  }
  picture = "\\begingroup\n\\sbox0{%\n" + picture + "%\n}\n\\sbox1{\\copy0}\n" +
    "\\ifdim\\wd1>\\linewidth \\sbox1{\\resizebox{\\linewidth}{!}{\\copy0}}\\fi\n" +
    "\\ifdim\\dimexpr\\ht1+\\dp1\\relax>" + (paged ? "\\textheight" : "0.9\\textheight") +
      " \\sbox1{\\resizebox{!}{" + (paged ? "\\textheight" : "0.9\\textheight") + "}{\\copy1}}\\fi\n" +
    "\\noindent" + (offsetX ? "\\hspace*{" + offsetX + "in}" : "") + "\\usebox1\\par\n\\endgroup";
  var longest = (picture.match(/`+/g) || []).reduce(function (n, run) { return Math.max(n, run.length); }, 2);
  var fence = "`".repeat(longest + 1);
  return fence + "{=latex}\n" + picture + "\n" + fence;
}

function pandocColumnBreak() {
  return "```{=latex}\n\\newpage\n```\n\n```{=typst}\n#colbreak()\n```";
}

function pandocColumnRect(page, column, margins) {
  var rect = pageColumnRectsForExport(page, margins)[column];
  if (!rect || rect.width <= 0 || rect.height <= 0) {
    throw new Error("Page " + (page + 1) + ", column " + (column + 1) + " has no printable area.");
  }
  return rect;
}

function pandocPagedMargins(margins) {
  var base = margins.base, width = pageWidthPx(), height = pageHeightPx();
  var left = base.left * PX_PER_INCH, right = width - base.right * PX_PER_INCH;
  var top = base.top * PX_PER_INCH, bottom = height - base.bottom * PX_PER_INCH;
  var gap = margins.columnGap * PX_PER_INCH;
  var colWidth = (right - left - (margins.columns - 1) * gap) / margins.columns;
  var firstRight = left + colWidth, secondLeft = firstRight + gap;
  for (var page = 0; page < pageCount; page++) {
    var origin = pageOrigin(page);
    for (var column = 0; column < margins.columns; column++) {
      var rect = pandocColumnRect(page, column, margins);
      var x = rect.x - origin.x, y = rect.y - origin.y;
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + rect.height);
      if (column === 0) {
        left = Math.min(left, x);
        firstRight = Math.max(firstRight, x + rect.width);
      } else {
        secondLeft = Math.min(secondLeft, x);
        right = Math.max(right, x + rect.width);
      }
    }
  }
  if (margins.columns === 1) right = firstRight;
  else {
    if (firstRight > secondLeft + 0.01) throw new Error("Page-column printable areas overlap across the shared layout; adjust the column margins before exporting Pandoc Markdown.");
    colWidth = Math.max(firstRight - left, right - secondLeft);
    left = Math.min(left, secondLeft - colWidth);
    if (secondLeft + colWidth > width) {
      secondLeft = width - colWidth;
      left = Math.min(left, secondLeft - colWidth);
    }
    if (left < -0.01 || secondLeft < firstRight - 0.01) {
      throw new Error("Page-column printable areas cannot fit in a common two-column layout.");
    }
    gap = Math.max(0, secondLeft - left - colWidth);
    right = secondLeft + colWidth;
  }
  var adjusted = { top: top / PX_PER_INCH, bottom: (height - bottom) / PX_PER_INCH,
    left: left / PX_PER_INCH, right: (width - right) / PX_PER_INCH };
  var expanded = ["top", "bottom", "left", "right"].some(function (side) {
    return Math.abs(adjusted[side] - base[side]) > 0.0001;
  }) || Math.abs(gap / PX_PER_INCH - margins.columnGap) > 0.0001;
  return { base: adjusted, columns: margins.columns, columnGap: gap / PX_PER_INCH, expanded: expanded };
}

function pandocColumnPosition(page, column, margins, outputMargins) {
  var rect = pandocColumnRect(page, column, margins), origin = pageOrigin(page);
  var base = outputMargins.base, gap = outputMargins.columnGap * PX_PER_INCH;
  var baseWidth = (pageWidthPx() - (base.left + base.right) * PX_PER_INCH -
    (outputMargins.columns - 1) * gap) / outputMargins.columns;
  var x = (rect.x - origin.x - base.left * PX_PER_INCH - column * (baseWidth + gap)) / PX_PER_INCH;
  var y = (rect.y - origin.y - base.top * PX_PER_INCH) / PX_PER_INCH;
  return { x: Number(x.toFixed(5)), y: Number(y.toFixed(5)) };
}

function pandocColumnOffset(page, column, margins, outputMargins, tikz) {
  var position = pandocColumnPosition(page, column, margins, outputMargins), x = position.x, y = position.y;
  // Reserve TeX's top and paragraph spacing without letting an exact-height image spill into the next column.
  var latex = "\\enlargethispage{1pt}\n" +
    (y ? "\\vspace*{\\dimexpr" + y + "in-\\topskip-\\parskip-1pt\\relax}\n" : "");
  // Pandoc's default Typst template inserts an empty 1em title block before an untitled document.
  var typst = (exportStandalone() && page === 0 && column === 0 ? "#v(-1em)\n" : "") +
    (y ? "#v(" + y + "in)\n" : "") + (x ? "#h(" + x + "in)\n" : "");
  return (latex ? "```{=latex}\n" + latex + "```\n\n" : "") +
    (typst ? "```{=typst}\n" + typst + "```\n\n" : "") +
    (x && !tikz ? "`\\noindent\\hspace*{" + x + "in}`{=latex}" : "");
}

async function saveAsPandocMarkdown(mode) {
  var shouldCopy = exportCopyEnabled(), shouldDownload = exportDownloadEnabled();
  if (!shouldCopy && !shouldDownload) { showToast("Select Copy export, Download export, or both", "error"); return; }
  try {
    var paged = exportPaged() && constrainToMargins &&
      (mode === "tikz" || (mode === "image" && selectedImageExportMode() === "pages"));
    var sourceMargins = paged ? pageMarginsForExport() : null;
    var outputMargins = paged ? pandocPagedMargins(sourceMargins) : null;
    if (outputMargins && outputMargins.expanded && !exportStandalone()) {
      throw new Error("Enable Full document to expand the shared margins for these page overrides.");
    }
    var body;
    if (mode === "image") {
      var ppi = selectedExportPpi();
      if (ppi == null) return;
      var imageMode = selectedImageExportMode(), count = imageMode === "pages" ? pageCount : 1;
      var images = [];
      var pagedImages = paged;
      var columns = pagedImages ? pageColumnCount() : 1;
      var margins = sourceMargins;
      for (var page = 0; page < count; page++) {
        for (var column = 0; column < columns; column++) {
          var rect = pagedImages ? pandocColumnRect(page, column, margins) : null;
          var rendered;
          if (pagedImages) {
            var oldSelection = selectedObject;
            selectedObject = null;
            try { rendered = renderImageRegion(ppi / 96, page, column); }
            finally { selectedObject = oldSelection; }
          } else rendered = renderAdditionalRasterImage(imageMode, ppi / 96, page, "png", true);
          fillExportBackground(rendered.canvas);
          var url = rendered.canvas.toDataURL("image/png");
          if (url.indexOf("data:image/png;base64,") !== 0) throw new Error("Could not encode the diagram as PNG.");
          var alt = count > 1 || columns > 1 ? "FSM diagram, page " + (page + 1) : "FSM diagram";
          if (columns > 1) alt += ", column " + (column + 1);
          var width = pagedImages
            ? String(Number((rect.width / PX_PER_INCH).toFixed(5))) + "in"
            : "100%";
          images.push((pagedImages ? pandocColumnOffset(page, column, margins, outputMargins) : "") +
            "[![" + alt + "](" + url + "){width=" + width + "}]{.fsm-diagram}");
        }
      }
      body = images.join(pagedImages ? "\n\n" + pandocColumnBreak() + "\n\n" : "\n\n");
    } else if (mode === "tikz") {
      if (hasTypstLabelsForLatexExport()) await prepareTylaxForLatexExport();
      var exporter = new ExportAsLaTeX();
      exporter.darkPage = exportColorTheme() === "dark";
      var oldSelectedObject = selectedObject, wasLocked = constrainToMargins;
      selectedObject = null;
      var pagedTikz = paged;
      constrainToMargins = pagedTikz && wasLocked;
      try { drawUsing(exporter, getExportColors()); }
      finally { selectedObject = oldSelectedObject; constrainToMargins = wasLocked; }
      var tex = exporter.toLaTeX(null, false, pageCount, pageMarginsForExport(), pagedTikz && wasLocked,
        pagedTikz ? "flow" : false);
      if (pagedTikz) {
        var pictures = tex.match(/\\begin\{tikzpicture\}[\s\S]*?\\end\{tikzpicture\}/g) || [];
        if (pictures.length !== pageCount * pageColumnCount()) throw new Error("Could not extract every page and column from the TikZ export.");
        var tikzMargins = sourceMargins, tikzColumns = pageColumnCount();
        body = pictures.map(function (picture, index) {
          var page = Math.floor(index / tikzColumns), column = index % tikzColumns;
          return pandocColumnOffset(page, column, tikzMargins, outputMargins, true) +
            pandocRawLatex(picture, exportBackgroundColor(), true, pandocColumnPosition(page, column, tikzMargins, outputMargins).x);
        })
          .join("\n\n" + pandocColumnBreak() + "\n\n");
      } else body = pandocRawLatex(tex, exportBackgroundColor());
    } else throw new Error("Unknown Pandoc Markdown export mode.");
    var layout = null;
    if (exportStandalone()) {
      var pageSize = PAGE_SIZES[pageSizeKey], margins = pageMarginsForExport();
      var documentMargins = outputMargins || margins;
      layout = { width: pageSize.w, height: pageSize.h, margins: documentMargins.base, columns: documentMargins.columns, gap: documentMargins.columnGap,
        typstPaper: pageSizeKey === "letter" ? "us-letter" : (pageSizeKey === "a4" ? "a4" : null) };
    }
    var markdown = pandocMarkdown(snapshotJSON(), exportBeforeText(), body, exportFollowingText(), mode === "tikz", layout);
    var filename = activeFSMFileName("md").replace(/\.md$/i, mode === "tikz" ? "-tikz.md" : "-image.md");
    var downloaded = !shouldDownload || downloadBlob(filename, markdown, "text/markdown;charset=utf-8");
    var copied = shouldCopy ? await copyToClipboard(markdown) : false;
    var status, failed = false;
    if (shouldDownload && !downloaded) { status = "Could not download Pandoc Markdown"; failed = true; }
    else if (!shouldDownload && !copied) { status = "Could not copy Pandoc Markdown"; failed = true; }
    else if (shouldDownload && shouldCopy) status = copied ? "Pandoc Markdown downloaded and copied" : "Pandoc Markdown downloaded; clipboard copy unavailable";
    else if (shouldDownload) status = "Pandoc Markdown downloaded";
    else status = "Pandoc Markdown copied";
    if (!failed && mode === "image" && layout && !layout.typstPaper) {
      status += ". Typst conversion requires Letter or A4 portrait, or full-document settings disabled.";
    }
    if (!failed && outputMargins && outputMargins.expanded) status += ". Shared document margins were expanded to preserve page clipping.";
    showToast(status, failed ? "error" : undefined);
  } catch (error) {
    console.error("Pandoc Markdown export failed:", error);
    showToast("Pandoc Markdown export failed: " + error.message, "error");
  }
}
