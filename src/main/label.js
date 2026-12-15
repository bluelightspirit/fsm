// Label text parsing shared by the canvas and the exporters.
//   _x       subscript one character:            s_1
//   _a_b     consecutive subscripts join:        s_1_2  =  s_{12}
//   _{...}   subscript a group (or _(...)):      s_{12}
//   \_       toggle subscript mode on/off:       s\_12\_
//   \alpha, \Sigma ... Greek letters (also work inside subscripts)

var SUB_SCALE = 0.7; // subscript font size relative to normal
var SUB_DROP = 0.25; // how far subscripts sit below the baseline (fraction of font size)

function greekAt(text, pos) {
  if (text.charAt(pos) !== "\\") return null;
  for (var i = 0; i < greekLetterNames.length; i++) {
    var name = greekLetterNames[i];
    var offset = i + (i > 16 ? 1 : 0); // skips the final-sigma slot
    if (text.substr(pos + 1, name.length) === name) {
      return {
        raw: "\\" + name,
        t: String.fromCharCode(913 + offset),
        latex: "\\" + name + " ",
        len: name.length + 1,
        greek: true,
      };
    }
    var lower = name.toLowerCase();
    if (text.substr(pos + 1, lower.length) === lower) {
      return {
        raw: "\\" + lower,
        t: String.fromCharCode(945 + offset),
        latex: "\\" + lower + " ",
        len: lower.length + 1,
        greek: true,
      };
    }
  }
  return null;
}

// Accept common math wrappers in the label editor. When a wrapped expression
// spells a Greek name without a backslash (for example, $epsilon$), normalize
// it to the same shortcut used by the canvas and LaTeX exporter.
function labelUnwrapMath(text, mode) {
  var value = String(text == null ? "" : text).trim();
  var match = /^\$([\s\S]*)\$$/.exec(value) || /^\\\(([\s\S]*)\\\)$/.exec(value) || /^\\\[([\s\S]*)\\\]$/.exec(value);
  if (!match) return String(text == null ? "" : text);
  value = match[1];
  if (mode === "typst") value = value.replace(/\bwithout\b/g, "∖");
  if (mode === "typst" && typeof greekLetterNames !== "undefined") {
    value = value.replace(/\b[A-Za-z]+\b/g, function (word, offset) {
      if (value.charAt(offset - 1) === "\\") return word;
      for (var i = 0; i < greekLetterNames.length; i++) {
        var name = greekLetterNames[i];
        if (word === name || word === name.toLowerCase()) return "\\" + word;
      }
      return word;
    });
  }
  return value;
}

function unicodeSymbolToLatex(ch) {
  if (ch === "∖") return "\\setminus ";
  if (ch === "ε") return "\\varepsilon ";
  if (ch === "ϵ") return "\\epsilon ";
  if (ch === "ς") return "\\varsigma ";
  if (ch === "∅") return "\\emptyset ";
  if (ch === "′") return "'";
  if (ch === "→") return "\\to ";
  var code = ch.charCodeAt(0);
  if (typeof greekLetterNames !== "undefined") {
    if (code >= 945 && code <= 969) {
      var lowerIdx = code - 945 - (code > 962 ? 1 : 0);
      var lowerName = greekLetterNames[lowerIdx];
      if (lowerName) return lowerName === "Omicron" ? "o" : "\\" + lowerName.toLowerCase() + " ";
    }
    if (code >= 913 && code <= 937 && code !== 930) {
      var upperIdx = code - 913 - (code > 930 ? 1 : 0);
      var upperName = greekLetterNames[upperIdx];
      var romanFallback = { Alpha: "A", Beta: "B", Epsilon: "E", Zeta: "Z", Eta: "H", Iota: "I", Kappa: "K", Mu: "M", Nu: "N", Omicron: "O", Rho: "P", Tau: "T", Chi: "X" };
      if (upperName) return romanFallback[upperName] || "\\" + upperName + " ";
    }
  }
  return null;
}

function labelAtomAt(text, pos) {
  if (text.charAt(pos) === "\\" && text.charAt(pos + 1) === "_") return { raw: "_", t: "_", latex: "\\_", len: 2, greek: false };
  if (text.substr(pos, 9) === "\\setminus") return { raw: "\\setminus", t: "∖", latex: "\\setminus ", len: 9, greek: true };
  var g = greekAt(text, pos);
  if (g) return g;
  var ch = text.charAt(pos);
  var sym = unicodeSymbolToLatex(ch);
  if (sym !== null) return { raw: ch, t: ch, latex: sym, len: 1, greek: true };
  var esc = "%&#${}".indexOf(ch) >= 0 ? "\\" + ch : ch === "^" ? "\\^{}" : ch === "~" ? "\\~{}" : ch === "\\" ? "\\backslash " : ch;
  return { raw: ch, t: ch, latex: esc, len: 1, greek: false };
}

// Returns [{sub: bool, raw, t, atoms}]: raw = source text, t = display text
// (Greek converted to unicode), atoms = the individual characters.
function labelSegments(text, mode) {
  text = labelUnwrapMath(text, mode || "latex");
  var atoms = [];
  var i = 0;
  var a;
  while (i < text.length) {
    var ch = text.charAt(i);
    if (ch === "_" && i + 1 < text.length) {
      var open = text.charAt(i + 1);
      if (open === "{" || open === "(") {
        var close = open === "{" ? "}" : ")";
        i += 2;
        while (i < text.length && text.charAt(i) !== close) {
          a = labelAtomAt(text, i);
          a.sub = true;
          atoms.push(a);
          i += a.len;
        }
        i += 1; // skip the closing bracket
        continue;
      }
      a = labelAtomAt(text, i + 1);
      a.sub = true;
      atoms.push(a);
      i += 1 + a.len;
      continue;
    }
    // (a trailing lone "_" falls through and shows as a literal underscore while typing)
    a = labelAtomAt(text, i);
    a.sub = false;
    atoms.push(a);
    i += a.len;
  }
  var segs = [];
  for (var k = 0; k < atoms.length; k++) {
    var at = atoms[k];
    var last = segs[segs.length - 1];
    if (last && last.sub === at.sub) {
      last.raw += at.raw;
      last.t += at.t;
      last.atoms.push(at);
    } else {
      segs.push({ sub: at.sub, raw: at.raw, t: at.t, atoms: [at] });
    }
  }
  return segs;
}

function richTextWidth(c, segs, fontSize) {
  var w = 0;
  for (var i = 0; i < segs.length; i++) {
    c.font = styleFontCSS(segs[i].sub ? fontSize * SUB_SCALE : fontSize);
    w += c.measureText(segs[i].t).width;
  }
  c.font = styleFontCSS(fontSize);
  return w;
}

function drawRichSegments(c, segs, x, baselineY, fontSize) {
  for (var i = 0; i < segs.length; i++) {
    var s = segs[i];
    c.font = styleFontCSS(s.sub ? fontSize * SUB_SCALE : fontSize);
    c.fillText(s.t, x, baselineY + (s.sub ? fontSize * SUB_DROP : 0));
    x += c.measureText(s.t).width;
  }
  c.font = styleFontCSS(fontSize);
}

// Words (2+ letters) come out upright like the canvas and Typst; single letters stay math italic.
function latexOfAtoms(atoms) {
  var out = "";
  var run = "";
  function flush() {
    out += run.length > 1 ? "\\mathrm{" + run + "}" : run;
    run = "";
  }
  for (var i = 0; i < atoms.length; i++) {
    var a = atoms[i];
    if (!a.greek && /^[A-Za-z]$/.test(a.raw)) {
      run += a.raw;
      continue;
    }
    flush();
    out += a.raw === " " ? "\\mbox{ }" : a.latex;
  }
  flush();
  return out;
}

function labelToLatexMath(text, mode) {
  if (mode === "typst") {
    if (typeof TylaxConverter === "undefined") throw new Error("Tylax is not available for Typst-to-LaTeX conversion.");
    return TylaxConverter.typstToLatex(text);
  }
  var segs = labelSegments(text, mode || "latex");
  var out = "";
  for (var i = 0; i < segs.length; i++) {
    var body = latexOfAtoms(segs[i].atoms);
    if (segs[i].sub) out += (out === "" ? "{}" : "") + "_{" + body + "}";
    else out += body;
  }
  return out;
}

// TikZ node options: anchor plus a font size matching the Typst export (text px * 0.55 = pt),
// so labels no longer depend on the size of the document they are pasted into.
function latexNodeParams(nodeParams, angleOrNull) {
  var size = angleOrNull == null ? styleStateFontSize : styleLinkFontSize;
  var pt = fixed(size * 0.75, 2);
  var lead = fixed(size * 0.75 * 1.2, 2);
  var anchor = nodeParams.replace(/[\[\]\s]/g, "");
  return (
    "[" + (anchor ? anchor + ", " : "") + "font=\\fontsize{" + pt + "}{" + lead + "}\\selectfont] "
  );
}
