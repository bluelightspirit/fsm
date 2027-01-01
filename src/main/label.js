// Label text parsing shared by the canvas and the exporters.
//   _x       subscript one character:            s_1
//   _a_b     consecutive subscripts join:        s_1_2  =  s_{12}
//   _{...}   subscript a group (or _(...)):      s_{12}
//   \_       toggle subscript mode on/off:       s\_12\_
//   \alpha, \Sigma ... Greek letters (also work inside subscripts)

var SUB_SCALE = 0.7; // subscript/superscript font size relative to normal
var SUB_DROP = 0.25; // how far subscripts sit below the baseline (fraction of font size)
var SUP_RISE = 0.38; // how far superscripts sit above the baseline (fraction of font size)

// Common LaTeX math commands -> [rawCmd, unicodeDisplay, latexOutput]
// Ordered longest-first where prefixes overlap.
var LABEL_LATEX_COMMANDS = [
  ["\\leftrightarrow", "↔", "\\leftrightarrow "],
  ["\\Leftrightarrow", "⇔", "\\Leftrightarrow "],
  ["\\rightarrow", "→", "\\rightarrow "],
  ["\\leftarrow", "←", "\\leftarrow "],
  ["\\Rightarrow", "⇒", "\\Rightarrow "],
  ["\\Leftarrow", "⇐", "\\Leftarrow "],
  ["\\varepsilon", "ε", "\\varepsilon "],
  ["\\varnothing", "∅", "\\varnothing "],
  ["\\mathbb{N}", "ℕ", "\\mathbb{N}"],
  ["\\mathbb{Z}", "ℤ", "\\mathbb{Z}"],
  ["\\mathbb{Q}", "ℚ", "\\mathbb{Q}"],
  ["\\mathbb{R}", "ℝ", "\\mathbb{R}"],
  ["\\mathbb{C}", "ℂ", "\\mathbb{C}"],
  ["\\subseteq", "⊆", "\\subseteq "],
  ["\\supseteq", "⊇", "\\supseteq "],
  ["\\setminus", "∖", "\\setminus "],
  ["\\emptyset", "∅", "\\emptyset "],
  ["\\varsigma", "ς", "\\varsigma "],
  ["\\vartheta", "ϑ", "\\vartheta "],
  ["\\epsilon", "ε", "\\epsilon "],
  ["\\varphi", "φ", "\\varphi "],
  ["\\varrho", "ϱ", "\\varrho "],
  ["\\forall", "∀", "\\forall "],
  ["\\exists", "∃", "\\exists "],
  ["\\subset", "⊂", "\\subset "],
  ["\\supset", "⊃", "\\supset "],
  ["\\mapsto", "↦", "\\mapsto "],
  ["\\nabla", "∇", "\\nabla "],
  ["\\otimes", "⊗", "\\otimes "],
  ["\\approx", "≈", "\\approx "],
  ["\\models", "⊨", "\\models "],
  ["\\langle", "⟨", "\\langle "],
  ["\\rangle", "⟩", "\\rangle "],
  ["\\notin", "∉", "\\notin "],
  ["\\times", "×", "\\times "],
  ["\\equiv", "≡", "\\equiv "],
  ["\\infty", "∞", "\\infty "],
  ["\\oplus", "⊕", "\\oplus "],
  ["\\vdash", "⊢", "\\vdash "],
  ["\\cdot", "⋅", "\\cdot "],
  ["\\circ", "∘", "\\circ "],
  ["\\star", "⋆", "\\star "],
  ["\\lnot", "¬", "\\lnot "],
  ["\\land", "∧", "\\land "],
  ["\\gets", "←", "\\gets "],
  ["\\cup", "∪", "\\cup "],
  ["\\cap", "∩", "\\cap "],
  ["\\neg", "¬", "\\neg "],
  ["\\lor", "∨", "\\lor "],
  ["\\neq", "≠", "\\neq "],
  ["\\leq", "≤", "\\leq "],
  ["\\geq", "≥", "\\geq "],
  ["\\top", "⊤", "\\top "],
  ["\\bot", "⊥", "\\bot "],
  ["\\ell", "ℓ", "\\ell "],
  ["\\in", "∈", "\\in "],
  ["\\ne", "≠", "\\ne "],
  ["\\le", "≤", "\\le "],
  ["\\ge", "≥", "\\ge "],
  ["\\pm", "±", "\\pm "],
  ["\\mp", "∓", "\\mp "],
  ["\\to", "→", "\\to "],
  ["\\{", "{", "\\{"],
  ["\\}", "}", "\\}"],
];

// ASCII shorthand arrows/operators -> [raw, unicodeDisplay, latexOutput]
var LABEL_ASCII_SHORTCUTS = [
  ["<->", "↔", "\\leftrightarrow "],
  ["<=>", "⇔", "\\Leftrightarrow "],
  ["|->", "↦", "\\mapsto "],
  ["->", "→", "\\to "],
  ["<-", "←", "\\leftarrow "],
  ["=>", "⇒", "\\Rightarrow "],
  ["!=", "≠", "\\neq "],
  ["<=", "≤", "\\leq "],
  [">=", "≥", "\\geq "],
];

var UNICODE_TO_LATEX = {
  "∇": "\\nabla ",
  "∖": "\\setminus ",
  "ε": "\\varepsilon ",
  "ϵ": "\\epsilon ",
  "ς": "\\varsigma ",
  "∅": "\\emptyset ",
  "′": "'",
  "→": "\\to ",
  "←": "\\leftarrow ",
  "↔": "\\leftrightarrow ",
  "⇒": "\\Rightarrow ",
  "⇐": "\\Leftarrow ",
  "⇔": "\\Leftrightarrow ",
  "↦": "\\mapsto ",
  "∪": "\\cup ",
  "∩": "\\cap ",
  "⊆": "\\subseteq ",
  "⊂": "\\subset ",
  "⊇": "\\supseteq ",
  "⊃": "\\supset ",
  "∈": "\\in ",
  "∉": "\\notin ",
  "∀": "\\forall ",
  "∃": "\\exists ",
  "¬": "\\neg ",
  "∧": "\\land ",
  "∨": "\\lor ",
  "×": "\\times ",
  "⋅": "\\cdot ",
  "∘": "\\circ ",
  "⋆": "\\star ",
  "⊕": "\\oplus ",
  "⊗": "\\otimes ",
  "∞": "\\infty ",
  "≠": "\\neq ",
  "≤": "\\leq ",
  "≥": "\\geq ",
  "≡": "\\equiv ",
  "≈": "\\approx ",
  "±": "\\pm ",
  "∓": "\\mp ",
  "⊤": "\\top ",
  "⊥": "\\bot ",
  "⊢": "\\vdash ",
  "⊨": "\\models ",
  "⟨": "\\langle ",
  "⟩": "\\rangle ",
  "ℓ": "\\ell ",
  "ℕ": "\\mathbb{N}",
  "ℤ": "\\mathbb{Z}",
  "ℚ": "\\mathbb{Q}",
  "ℝ": "\\mathbb{R}",
  "ℂ": "\\mathbb{C}",
};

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
  if (Object.prototype.hasOwnProperty.call(UNICODE_TO_LATEX, ch)) return UNICODE_TO_LATEX[ch];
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

function labelCommandAt(text, pos) {
  for (var i = 0; i < LABEL_LATEX_COMMANDS.length; i++) {
    var entry = LABEL_LATEX_COMMANDS[i];
    var cmd = entry[0];
    if (text.substr(pos, cmd.length) !== cmd) continue;
    var endsAlpha = /[A-Za-z]$/.test(cmd);
    if (endsAlpha && /[A-Za-z]/.test(text.charAt(pos + cmd.length))) continue;
    return { raw: cmd, t: entry[1], latex: entry[2], len: cmd.length, greek: true };
  }
  return null;
}

function labelAsciiShortcutAt(text, pos) {
  for (var i = 0; i < LABEL_ASCII_SHORTCUTS.length; i++) {
    var entry = LABEL_ASCII_SHORTCUTS[i];
    var raw = entry[0];
    if (text.substr(pos, raw.length) === raw) {
      return { raw: raw, t: entry[1], latex: entry[2], len: raw.length, greek: true };
    }
  }
  return null;
}

// Interpret each label mode's newline escape without changing its stored text.
function labelTextWithLineBreakEscapes(text, mode, enabled) {
  var value = String(text == null ? "" : text);
  if (enabled === false) return value;
  mode = mode || "latex";
  var out = "";
  for (var i = 0; i < value.length;) {
    if (value.charAt(i) !== "\\") {
      out += value.charAt(i++);
      continue;
    }
    var command = labelCommandAt(value, i) || greekAt(value, i);
    if (command) {
      out += command.raw;
      i += command.len;
      continue;
    }
    if (value.charAt(i + 1) === "n") {
      out += "\n";
      i += 2;
      continue;
    }
    if ((mode === "latex" || mode === "typst") && value.charAt(i + 1) === "\\") {
      out += "\n";
      i += 2;
      continue;
    }
    if (mode === "typst") {
      out += "\n";
      i++;
      continue;
    }
    out += value.charAt(i++);
  }
  return out;
}

function labelAtomAt(text, pos) {
  if (text.charAt(pos) === "\\" && text.charAt(pos + 1) === "_") return { raw: "_", t: "_", latex: "\\_", len: 2, greek: false };
  if (text.charAt(pos) === "\\" && text.charAt(pos + 1) === "^") return { raw: "^", t: "^", latex: "\\^{}", len: 2, greek: false };
  var cmd = labelCommandAt(text, pos);
  if (cmd) return cmd;
  var g = greekAt(text, pos);
  if (g) return g;
  var shortcut = labelAsciiShortcutAt(text, pos);
  if (shortcut) return shortcut;
  var ch = text.charAt(pos);
  var sym = unicodeSymbolToLatex(ch);
  if (sym !== null) return { raw: ch, t: ch, latex: sym, len: 1, greek: true };
  var esc = "%&#${}".indexOf(ch) >= 0 ? "\\" + ch : ch === "^" ? "\\^{}" : ch === "~" ? "\\~{}" : ch === "\\" ? "\\backslash " : ch;
  return { raw: ch, t: ch, latex: esc, len: 1, greek: false };
}

// Returns [{sub: bool, sup: bool, raw, t, atoms}]: raw = source text, t = display text
// (Greek & math shortcuts converted to unicode), atoms = the individual characters.
function labelSegments(text, mode) {
  text = labelUnwrapMath(text, mode || "latex");
  var atoms = [];
  var i = 0;
  var a;
  while (i < text.length) {
    var ch = text.charAt(i);
    if (/[₀-₉]/.test(ch)) {
      var subscriptText = "";
      while (i < text.length && /[₀-₉]/.test(text.charAt(i))) {
        var digit = String.fromCharCode(text.charCodeAt(i) - 0x2080 + 0x30);
        subscriptText += digit;
        i++;
      }
      atoms.push({ raw: subscriptText, t: subscriptText, latex: subscriptText, sub: true, sup: false, greek: false });
      continue;
    }
    if (mode === "lean4" && ch === "_" && /[0-9]/.test(text.charAt(i + 1))) {
      var leanDigits = "";
      while (i + 1 < text.length && /[0-9]/.test(text.charAt(i + 1))) {
        leanDigits += text.charAt(i + 1);
        i++;
      }
      atoms.push({ raw: leanDigits, t: leanDigits, latex: leanDigits, sub: true, sup: false, greek: false });
      i++;
      continue;
    }
    if ((ch === "_" || ch === "^") && i + 1 < text.length) {
      var isSub = ch === "_";
      var open = text.charAt(i + 1);
      if ((open === "{" || open === "(") && mode !== "lean4") {
        var close = open === "{" ? "}" : ")";
        i += 2;
        while (i < text.length && text.charAt(i) !== close) {
          a = labelAtomAt(text, i);
          a.sub = isSub;
          a.sup = !isSub;
          atoms.push(a);
          i += a.len;
        }
        i += 1; // skip the closing bracket
        continue;
      }
      if (!(mode === "lean4" && (open === "{" || open === "("))) {
        a = labelAtomAt(text, i + 1);
        a.sub = isSub;
        a.sup = !isSub;
        atoms.push(a);
        i += 1 + a.len;
        continue;
      }
    }
    // (a trailing lone "_" or "^" falls through and shows literally while typing)
    a = labelAtomAt(text, i);
    if (mode === "lean4" && a.raw === "_") a.latex = "\\_";
    a.sub = false;
    a.sup = false;
    atoms.push(a);
    i += a.len;
  }
  var segs = [];
  for (var k = 0; k < atoms.length; k++) {
    var at = atoms[k];
    var last = segs[segs.length - 1];
    if (last && last.sub === at.sub && last.sup === at.sup) {
      last.raw += at.raw;
      last.t += at.t;
      last.atoms.push(at);
    } else {
      segs.push({ sub: at.sub, sup: at.sup, raw: at.raw, t: at.t, atoms: [at] });
    }
  }
  return segs;
}

function richTextWidth(c, segs, fontSize) {
  var w = 0;
  for (var i = 0; i < segs.length; i++) {
    c.font = styleFontCSS(segs[i].sub || segs[i].sup ? fontSize * SUB_SCALE : fontSize);
    w += c.measureText(segs[i].t).width;
  }
  c.font = styleFontCSS(fontSize);
  return w;
}

function drawRichSegments(c, segs, x, baselineY, fontSize) {
  for (var i = 0; i < segs.length; i++) {
    var s = segs[i];
    c.font = styleFontCSS(s.sub || s.sup ? fontSize * SUB_SCALE : fontSize);
    var dy = s.sub ? fontSize * SUB_DROP : (s.sup ? -fontSize * SUP_RISE : 0);
    c.fillText(s.t, x, baselineY + dy);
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
    else if (segs[i].sup) out += (out === "" ? "{}" : "") + "^{" + body + "}";
    else out += body;
  }
  return out;
}

// TikZ node options: anchor plus a font size matching the Typst export (96 CSS px/in -> 72 pt/in, so px * 0.75 = pt),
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
