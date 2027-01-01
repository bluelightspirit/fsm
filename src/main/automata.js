// DFA/NFA/Moore/Mealy analysis and conversion for the current canvas graph.
var automataPanelSignature = "";
var automataPanelWorkspaceId = null;
var automataStatusMessage = "";
var automataManualValidationVisible = false;
var automataLeanCheckInFlight = false;
var automataLiveValidationStorageKey = "fsm-live-validation";
var sourceRegex = null;
var sourceRegexSyntax = null;

function automataLiveValidationEnabled() {
  var checkbox = typeof document !== "undefined" ? document.getElementById("automata-live-validation") : null;
  return !checkbox || checkbox.checked;
}

function automataEpsilon(symbol, labelMode) {
  var raw = String(symbol == null ? "" : symbol).trim();
  var wrapped = /^\$([\s\S]*)\$$/.exec(raw) || /^\\\(([\s\S]*)\\\)$/.exec(raw) || /^\\\[([\s\S]*)\\\]$/.exec(raw);
  if (labelMode === "latex" && wrapped && /^(?:epsilon|eps)$/i.test(wrapped[1].trim())) return false;
  var value = typeof labelUnwrapMath === "function" ? labelUnwrapMath(raw, "typst") : raw;
  value = String(value).trim().toLowerCase();
  return ["ε", "ϵ", "λ", "epsilon", "eps", "\\epsilon", "\\varepsilon"].indexOf(value) >= 0;
}

function automataSplitLabel(label) {
  var parts = [], current = "", braceDepth = 0, quoted = false, escaped = false;
  String(label || "").split("").forEach(function (ch) {
    if (quoted) {
      current += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') quoted = false;
      return;
    }
    if (ch === '"') { quoted = true; current += ch; return; }
    if (ch === "{") braceDepth++;
    else if (ch === "}") braceDepth = Math.max(0, braceDepth - 1);
    if ((ch === "," || ch === "\n" || ch === "\r") && braceDepth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = "";
    } else current += ch;
  });
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function automataExpandSymbolToken(token, alphabet) {
  var value = String(token || "").trim();
  var math = /^\$([\s\S]*)\$$/.exec(value) || /^\\\(([\s\S]*)\\\)$/.exec(value) || /^\\\[([\s\S]*)\\\]$/.exec(value);
  if (math) value = math[1].trim();
  function quotedAlphabetSymbol(symbol) {
    if (!/^"(?:[^"\\\u0000-\u001f]|\\["\\])*"$/.test(symbol)) return null;
    var decoded = JSON.parse(symbol);
    return alphabet.indexOf(decoded) >= 0 ? decoded : null;
  }
  var quoted = quotedAlphabetSymbol(value);
  if (quoted !== null) return [quoted];
  value = value.replace(/^(?:\\Sigma\b|Sigma\b)/, "Σ")
    .replace(/^(Σ\s*)(?:\\setminus\b|without\b)/, "$1∖");
  if (value === "Σ") return alphabet.slice();
  var match = /^Σ\s*(?:-|−|∖|\\)\s*\\?\{([\s\S]*?)\\?\}$/.exec(value);
  function alphabetSymbol(symbol) {
    if (alphabet.indexOf(symbol) >= 0) return symbol;
    var quotedSymbol = quotedAlphabetSymbol(symbol);
    if (quotedSymbol !== null) return quotedSymbol;
    if (/^\\[#$%&_]$/.test(symbol) && alphabet.indexOf(symbol.charAt(1)) >= 0) return symbol.charAt(1);
    if (typeof labelSymbolsToUnicode !== "function") return symbol;
    var decoded = labelSymbolsToUnicode(symbol);
    return alphabet.indexOf(decoded) >= 0 ? decoded : symbol;
  }
  if (!match) return [alphabetSymbol(value)];
  var excluded = automataSplitLabel(match[1]).map(alphabetSymbol);
  return alphabet.filter(function (symbol) { return excluded.indexOf(symbol) < 0; });
}

function automataAlphabetInputSymbols() {
  var input = document.getElementById("automata-alphabet");
  return input ? input.value.split(",").map(function (symbol) { return symbol.trim(); }).filter(Boolean) : [];
}

function automataFormatSymbolSet(symbols, alphabet) {
  var included = alphabet.filter(function (symbol, i) {
    return symbols.indexOf(symbol) >= 0 && alphabet.indexOf(symbol) === i;
  });
  if (!included.length || included.length !== symbols.length || included.length <= alphabet.length / 2) {
    return symbols.join(",");
  }
  var excluded = alphabet.filter(function (symbol) { return included.indexOf(symbol) < 0; });
  return excluded.length ? "Σ ∖ {" + excluded.join(",") + "}" : "Σ";
}

function automataGrammarVariable(index) {
  var subscripts = "₀₁₂₃₄₅₆₇₈₉";
  return "Q" + String(index).replace(/[0-9]/g, function (digit) { return subscripts[Number(digit)]; });
}

function automataSelectedType() {
  var select = document.getElementById("automata-type");
  return select ? select.value : "dfa";
}

function automataLibraryTypeError(backend, type) {
  if (backend === "xstate" && type !== "dfa") return "XState export supports DFA only; NFA, Moore, and Mealy semantics are not exported.";
  if (backend === "automatalib" && type !== "dfa" && type !== "nfa") return "automata-lib export supports DFA and NFA only; it has no native Moore or Mealy model.";
  if (backend === "pynini" && ["dfa", "nfa", "moore", "mealy"].indexOf(type) < 0) return "Pynini export supports DFA, NFA, Moore, and Mealy machines.";
  return "";
}

function automataUpdateLibraryExportButtons(mode, valid) {
  var exportable = ["nfa", "dfa", "moore", "mealy"].indexOf(mode) >= 0;
  var visible = exportable || (typeof automataIsExtendedType === "function" && automataIsExtendedType(mode));
  var reasons = [];
  [
    ["xstate", "XState", "DFA only"],
    ["pynini", "Pynini", "DFA, NFA, Moore, and Mealy"],
    ["automatalib", "automata-lib", "DFA and NFA with single-character symbols"],
  ].forEach(function (format) {
    var reason = visible ? automataLibraryTypeError(format[0], mode) : "";
    if (reason) reasons.push(reason);
    var button = document.getElementById("btn-" + format[0]);
    if (!button) return;
    button.hidden = !visible;
    button.disabled = !valid || !!reason;
    button.title = reason || (valid
      ? "Export as " + format[1] + " source (" + format[2] + "); unsupported symbols and nonzero weights are rejected."
      : "Fix the listed machine property errors before exporting.");
  });
  var notice = document.getElementById("machine-export-availability");
  if (notice) {
    notice.hidden = !reasons.length;
    notice.textContent = reasons.join(" ");
  }
}

function automataUpdateDOTExportButtons(mode, stateCount, valid) {
  var exportable = ["nfa", "dfa", "moore", "mealy"].indexOf(mode) >= 0;
  var visible = exportable || (typeof automataIsExtendedType === "function" && automataIsExtendedType(mode));
  [
    ["pyfoma", "PyFoma"],
    ["pyformlang", "Pyformlang / NetworkX"],
    ["pynini", "Pynini / OpenFst"],
    ["automatalib", "automata-lib"]
  ].forEach(function (entry) {
    var button = document.getElementById("btn-dot-" + entry[0]);
    if (!button) return;
    var linkedLibrary = entry[0] === "pynini" || entry[0] === "automatalib";
    var reason = linkedLibrary && exportable ? automataLibraryTypeError(entry[0], mode) : "";
    button.hidden = !visible;
    button.disabled = !exportable || !stateCount || (linkedLibrary && (!valid || !!reason));
    button.title = !exportable && visible ? "DOT machine export is unavailable for this machine type." : reason || (!stateCount
      ? "Add at least one state before exporting DOT."
      : linkedLibrary && !valid
        ? "Fix the listed machine property errors before exporting."
        : "Export this diagram as " + entry[1] + "-style Graphviz DOT.");
  });
}

function automataTransitionParts(raw, type) {
  var text = String(raw || "");
  if (["mealy", "nmealy", "nfst", "2dfa", "2nfa"].indexOf(type) < 0) return { symbol: text.trim(), output: "" };
  var slash = text.indexOf("/");
  return slash < 0 ? { symbol: text.trim(), output: "" } : { symbol: text.slice(0, slash).trim(), output: text.slice(slash + 1).trim() };
}

function automataMooreParts(raw) {
  var text = String(raw || ""), slash = text.lastIndexOf("/");
  return slash < 0 ? { name: text.trim(), output: "" } : { name: text.slice(0, slash).trim(), output: text.slice(slash + 1).trim() };
}

function automataTransitionLabelTokens(link) {
  var text = labelTextWithLineBreakEscapes(link.text, link.labelMode, link.interpretLineBreaks !== false);
  if (link.labelMode === "latex" || link.labelMode === "typst") text = labelUnwrapMath(text, link.labelMode);
  return automataSplitLabel(text);
}

function automataWeightedExportSelected() {
  if (typeof automataIsExtendedType === "function" && automataIsExtendedType(automataSelectedType())) return false;
  var checkbox = typeof document !== "undefined" ? document.getElementById("pyfoma-include-weights") : null;
  return !!(checkbox && checkbox.checked);
}

function automataNodeIsFinal(node, type) {
  if (type === "nfa" || type === "dfa") return !!node.isAcceptState;
  if (type === "moore") return automataMooreParts(node.text || "").output === "accept";
  if (type !== "mealy") return false;
  return links.some(function (link) {
    if (link instanceof StartLink) return false;
    var target = link instanceof SelfLink ? link.node : link.nodeB;
    return target === node && automataTransitionLabelTokens(link).some(function (token) {
      return automataTransitionParts(token, type).output === "accept";
    });
  });
}

function automataNodeIsFinalInModel(node, type, model) {
  if (type === "nfa" || type === "dfa") return !!node.accepting;
  if (type === "moore") return node.output === "accept";
  if (type !== "mealy") return false;
  return model.edges.some(function (edge) {
    return edge.to === node.id && automataTransitionParts(edge.symbol, type).output === "accept";
  });
}

function automataDisplayStateLabel(node) {
  if (!automataWeightedExportSelected() || !node.text || !automataNodeIsFinal(node, automataSelectedType())) return node.text;
  return node.text + "/" + (node.finalWeight == null ? "0" : String(node.finalWeight));
}

function automataDisplayTransitionLabel(link) {
  if (!automataWeightedExportSelected() || link instanceof StartLink) return link.text;
  var type = automataSelectedType();
  var tokens = automataTransitionLabelTokens(link);
  if (!tokens.length) return link.text;
  var target = link instanceof SelfLink ? link.node : link.nodeB;
  var targetOutput = type === "moore"
    ? automataMooreParts(target && target.text || "").output
    : "";
  var weight = link.weight == null ? "0" : String(link.weight);
  return tokens.map(function (token) {
    var parts = automataTransitionParts(token, type);
    var label = parts.symbol;
    if (type === "mealy" && parts.output) label += ":" + parts.output;
    else if (type === "moore" && targetOutput) label += ":" + targetOutput;
    return label + "/" + weight;
  }).join(", ");
}

function automataBuildModel() {
  var type = automataSelectedType();
  var nodeIds = new Map();
  nodes.forEach(function (node, i) { nodeIds.set(node, i); });
  var edges = [], starts = [], labelIssues = [], labelWarnings = [], labelPending = 0;
  function checkLabel(obj, description) {
    if (typeof labelModeMismatch !== "function") return;
    var issue = labelModeMismatch(obj.text, obj.labelMode || "latex");
    if (issue) labelIssues.push({ description: description, message: issue });
    else if (typeof labelCompilerCheck === "function") {
      var check = labelCompilerCheck(obj.text, obj.labelMode || "latex", obj.interpretLineBreaks);
      if (check && check.state === "invalid") labelIssues.push({ description: description, message: check.message });
      else if (check && check.state === "unavailable" && labelWarnings.indexOf(check.message) < 0) labelWarnings.push(check.message);
      else if (check && check.state === "pending") labelPending++;
    }
  }
  nodes.forEach(function (node, i) { checkLabel(node, "State " + (i + 1)); });
  links.forEach(function (link) {
    if (link instanceof StartLink) {
      var startIndex = nodeIds.get(link.node);
      if (startIndex != null) starts.push(startIndex);
      return;
    }
    var from, to;
    if (link instanceof SelfLink) from = to = nodeIds.get(link.node);
    else if (link instanceof Link) { from = nodeIds.get(link.nodeA); to = nodeIds.get(link.nodeB); }
    else return;
    checkLabel(link, "Arrow " + (from + 1) + " → " + (to + 1));
    var explicitAlphabet = automataAlphabetInputSymbols();
    var tokens = type === "gnfa"
      ? [labelTextWithLineBreakEscapes(link.text, link.labelMode, link.interpretLineBreaks !== false).trim()]
      : automataTransitionLabelTokens(link);
    var symbols = tokens.reduce(function (all, token) {
      if (type === "gnfa") return all.concat([token]);
      var parts = automataTransitionParts(token, type);
      var expanded = automataExpandSymbolToken(parts.symbol, explicitAlphabet);
      return all.concat(expanded.map(function (symbol) {
        return ["mealy", "nmealy", "nfst", "2dfa", "2nfa"].indexOf(type) >= 0 && parts.output ? symbol + "/" + parts.output : symbol;
      }));
    }, []);
    if (!symbols.length) edges.push({ from: from, to: to, symbol: "", label: link.text || "", labelMode: link.labelMode || "latex", weight: link.weight == null ? "0" : String(link.weight) });
    symbols.forEach(function (symbol) { edges.push({ from: from, to: to, symbol: symbol, label: link.text || "", labelMode: link.labelMode || "latex", weight: link.weight == null ? "0" : String(link.weight) }); });
  });
  var inferred = [];
  edges.forEach(function (edge) {
    if (type === "gnfa") {
      automataGnfaSymbols(edge.symbol).forEach(function (symbol) {
        if (inferred.indexOf(symbol) < 0) inferred.push(symbol);
      });
      return;
    }
    var parts = automataTransitionParts(edge.symbol, type), symbol = parts.symbol;
    if (symbol && !automataEpsilon(symbol, edge.labelMode) &&
      !(["2dfa", "2nfa"].indexOf(type) >= 0 && (symbol === "⊢" || symbol === "⊣")) &&
      inferred.indexOf(symbol) < 0) inferred.push(symbol);
  });
  inferred.sort();
  return {
    nodes: nodes.map(function (node, i) {
      var moore = type === "moore" || type === "nmoore" || type === "afa" ? automataMooreParts(node.text || "q" + i) : { name: node.text || "q" + i, output: "" };
      return { id: i, name: moore.name || "q" + i, output: moore.output, accepting: !!node.isAcceptState, finalWeight: node.finalWeight == null ? "0" : String(node.finalWeight) };
    }),
    starts: starts,
    accepts: nodes.map(function (node, i) { return node.isAcceptState ? i : -1; }).filter(function (i) { return i >= 0; }),
    edges: edges,
    inferredAlphabet: inferred,
    labelIssues: labelIssues,
    labelWarnings: labelWarnings,
    labelPending: labelPending,
  };
}

function automataAlphabet(model) {
  var input = document.getElementById("automata-alphabet");
  var type = automataSelectedType();
  if (type === "markov") return [];
  if (type === "hmm") {
    var symbols = [];
    model.nodes.forEach(function (node) {
      var parts = String(node.name || "").split("/");
      if (parts.length !== 3) return;
      parts[2].split("|").forEach(function (entry) {
        var index = entry.lastIndexOf(":"), symbol = entry.slice(0, index).trim();
        if (index > 0 && symbol && symbols.indexOf(symbol) < 0) symbols.push(symbol);
      });
    });
    return symbols.sort();
  }
  var raw = input ? input.value : "";
  if (!raw.trim()) return model.inferredAlphabet.slice();
  return raw.split(",").map(function (symbol) { return symbol.trim(); }).filter(function (symbol, i, all) { return symbol && !automataEpsilon(symbol) && all.indexOf(symbol) === i; }).sort();
}

function automataWeightStatus(model, type) {
  var invalid = [], hasNonzero = false;
  function inspect(value, description) {
    var text = value == null ? "0" : String(value).trim();
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(text)) {
      invalid.push(description);
      return;
    }
    var number = Number(text);
    if (!isFinite(number)) invalid.push(description);
    else if (number !== 0) hasNonzero = true;
  }
  model.nodes.forEach(function (node) {
    if (automataNodeIsFinalInModel(node, type, model)) inspect(node.finalWeight, "final weight for " + node.name);
  });
  model.edges.forEach(function (edge) {
    inspect(edge.weight, "transition weight on " + model.nodes[edge.from].name + " → " + model.nodes[edge.to].name);
  });
  return { valid: invalid.length === 0, invalid: invalid, hasNonzero: hasNonzero };
}

function automataAnalyze(model, type, alphabet) {
  if (typeof automataIsExtendedType === "function" && automataIsExtendedType(type)) return automataAnalyzeExtended(model, type, alphabet);
  var errors = [], warnings = [], n = model.nodes.length;
  var issues = model.labelIssues || [];
  if (issues.length) {
    errors.push(issues.length + " label(s) may not match their selected input mode or could not be parsed:\n" +
      issues.slice(0, 3).map(function (issue) { return "• " + issue.description + ": " + issue.message; }).join("\n") +
      (issues.length > 3 ? "\nSee highlighted labels in States & arrows for the remaining " + (issues.length - 3) + "." : ""));
  }
  (model.labelWarnings || []).forEach(function (message) { warnings.push("Label preview unavailable: " + message); });
  if (model.labelPending) warnings.push("Compiler checks pending for " + model.labelPending + " label(s).");
  var deterministicType = type === "dfa" || type === "moore" || type === "mealy";
  if (!n) errors.push("Add at least one state.");
  if (!model.starts.length) errors.push("No start arrow is assigned.");
  if (model.starts.length > 1) errors.push("There are " + model.starts.length + " start arrows; this machine type requires exactly one start state.");
  if ((type === "dfa" || type === "nfa") && !model.accepts.length) warnings.push("No accepting states: the machine accepts the empty language.");
  var epsilonCount = 0, emptyLabels = 0, invalidTargets = 0;
  var targets = new Map(), adjacency = Array.from({ length: n }, function () { return []; });
  model.edges.forEach(function (edge) {
    if (edge.from == null || edge.to == null || edge.from < 0 || edge.to < 0 || edge.from >= n || edge.to >= n) { invalidTargets++; return; }
    var parts = automataTransitionParts(edge.symbol, type);
    if (!parts.symbol || (type === "mealy" && !parts.output)) { emptyLabels++; return; }
    if (automataEpsilon(parts.symbol, edge.labelMode)) epsilonCount++;
    var key = edge.from + "\u0000" + parts.symbol;
    if (!targets.has(key)) targets.set(key, new Set());
    targets.get(key).add(type === "mealy" ? edge.to + "\u0001" + parts.output : edge.to);
    adjacency[edge.from].push({ to: edge.to, symbol: parts.symbol });
  });
  if (invalidTargets) errors.push(invalidTargets + " transition(s) point to a state that is no longer in the diagram.");
  if (emptyLabels) errors.push(type === "mealy" ? emptyLabels + " transition(s) need input/output labels, such as a/accept." : emptyLabels + " transition(s) have no input symbol.");
  if (type !== "nfa" && epsilonCount) errors.push("" + type.toUpperCase() + " machines cannot contain ε-transitions (" + epsilonCount + " found).");
  if (type === "moore" && model.nodes.some(function (node) { return !node.output; })) errors.push("Each Moore state needs an output in its label, such as q0/accept.");
  var alphabetSet = new Set(alphabet), outsideAlphabet = [];
  model.edges.forEach(function (edge) {
    var symbol = automataTransitionParts(edge.symbol, type).symbol;
    if (symbol && !automataEpsilon(symbol, edge.labelMode) && !alphabetSet.has(symbol) && outsideAlphabet.indexOf(symbol) < 0) outsideAlphabet.push(symbol);
  });
  if (outsideAlphabet.length) errors.push("Transition symbols outside the selected alphabet: " + outsideAlphabet.join(", ") + ".");
  if (["nfa", "dfa", "moore", "mealy"].indexOf(type) >= 0 && !invalidTargets) {
    var weightStatus = automataWeightStatus(model, type);
    if (!weightStatus.valid) {
      var weightMessage = "Invalid stored weights: " + weightStatus.invalid.join(", ") + ".";
      if (typeof document !== "undefined" && automataWeightedExportSelected()) errors.push(weightMessage);
      else warnings.push(weightMessage + " Weighted operations and Lean weight checks require valid weights.");
    }
  }
  var duplicateTransitions = [];
  targets.forEach(function (destinations, key) {
    if (destinations.size > 1) duplicateTransitions.push(key.split("\u0000")[0] + (type === "mealy" ? ": multiple outputs/destinations" : ": " + Array.from(destinations).map(function (i) { return model.nodes[i].name; }).join(" / ")));
  });
  var deterministic = duplicateTransitions.length === 0 && epsilonCount === 0;
  if (deterministicType && duplicateTransitions.length) errors.push(type.toUpperCase() + " is nondeterministic for " + duplicateTransitions.length + " state/symbol pair(s).");
  if (!alphabet.length && n) warnings.push("No input symbols are defined. Enter an alphabet above or add labeled arrows.");
  var missing = [];
  model.nodes.forEach(function (node) {
    alphabet.forEach(function (symbol) {
      var destinations = targets.get(node.id + "\u0000" + symbol);
      if (!destinations || destinations.size === 0) missing.push(node.name + " — " + symbol);
    });
  });
  if (deterministicType) {
    if (missing.length) errors.push(type.toUpperCase() + " is incomplete: " + missing.length + " transition(s) are missing.");
  }
  var reachable = new Set();
  var queue = model.starts.slice();
  while (queue.length) {
    var current = queue.shift();
    if (reachable.has(current) || current == null || current < 0 || current >= n) continue;
    reachable.add(current);
    adjacency[current].forEach(function (edge) { if (!reachable.has(edge.to)) queue.push(edge.to); });
  }
  var unreachable = model.nodes.filter(function (node) { return !reachable.has(node.id); }).map(function (node) { return node.name; });
  if (unreachable.length) warnings.push("Unreachable states: " + unreachable.join(", ") + ".");
  var reverse = Array.from({ length: n }, function () { return []; });
  adjacency.forEach(function (list, from) { list.forEach(function (edge) { reverse[edge.to].push(from); }); });
  var acceptanceStates = type === "moore" ? model.nodes.filter(function (node) { return node.output === "accept"; }).map(function (node) { return node.id; }) :
    type === "mealy" ? model.edges.filter(function (edge) { return automataTransitionParts(edge.symbol, type).output === "accept"; }).map(function (edge) { return edge.from; }) : model.accepts.slice();
  var canAccept = new Set(), back = acceptanceStates;
  while (back.length) {
    var accepted = back.shift();
    if (canAccept.has(accepted) || accepted < 0 || accepted >= n) continue;
    canAccept.add(accepted);
    reverse[accepted].forEach(function (from) { if (!canAccept.has(from)) back.push(from); });
  }
  var dead = model.nodes.filter(function (node) { return !canAccept.has(node.id); }).map(function (node) { return node.name; });
  return {
    errors: errors, warnings: warnings, deterministic: deterministic,
    complete: missing.length === 0, connected: unreachable.length === 0,
    epsilonCount: epsilonCount, unreachable: unreachable, dead: dead,
    missing: missing, alphabet: alphabet, valid: errors.length === 0,
  };
}

function automataAddResult(container, text, kind) {
  var item = document.createElement("div");
  item.className = "analysis-item" + (kind ? " " + kind : "");
  item.textContent = text;
  container.appendChild(item);
}

function refreshAutomataPanel(force, manualValidationRequest) {
  var panel = document.getElementById("automata-panel");
  if (!panel) return;
  var workspaceId = typeof Workspace !== "undefined" ? Workspace.getActiveId() : null;
  if (workspaceId !== automataPanelWorkspaceId) {
    automataPanelWorkspaceId = workspaceId;
    automataStatusMessage = "";
    automataManualValidationVisible = false;
    try {
      document.getElementById("automata-type").value = localStorage.getItem("fsm-automata-type-" + workspaceId) || "dfa";
      var savedAlphabet = localStorage.getItem("fsm-automata-alphabet-" + workspaceId);
      document.getElementById("automata-alphabet").value = savedAlphabet || "";
    } catch (e) { document.getElementById("automata-type").value = "dfa"; document.getElementById("automata-alphabet").value = ""; }
    force = true;
  }
  var model = automataBuildModel();
  var mode = document.getElementById("automata-type").value;
  var alphaInputEl = document.getElementById("automata-alphabet");
  if (alphaInputEl) {
    alphaInputEl.disabled = mode === "markov" || mode === "hmm";
    alphaInputEl.title = mode === "hmm" ? "The observation alphabet is inferred from state emission labels."
      : mode === "markov" ? "Markov state paths do not use an input alphabet." : "";
  }
  var signature = JSON.stringify({ nodes: model.nodes, starts: model.starts, edges: model.edges, labelIssues: model.labelIssues, labelWarnings: model.labelWarnings, labelPending: model.labelPending, mode: mode, alpha: alphaInputEl ? alphaInputEl.value : "" });
  if (typeof automataRefreshSimulationPanel === "function") {
    automataRefreshSimulationPanel(model, signature, mode);
  }
  var signatureChanged = signature !== automataPanelSignature;
  if (!force && !signatureChanged) return;
  if (manualValidationRequest) automataManualValidationVisible = true;
  else if (signatureChanged) automataManualValidationVisible = false;
  automataPanelSignature = signature;
  var extended = typeof automataIsExtendedType === "function" && automataIsExtendedType(mode);
  document.getElementById("automata-type").classList.toggle("limited-machine", extended);
  if (typeof automataRefreshExtendedPanel === "function") automataRefreshExtendedPanel(mode, signatureChanged);
  [
    "automata-convert", "automata-convert-target", "automata-to-grammar", "automata-to-grammar-pyformlang",
    "automata-to-grammar-pyfoma", "automata-to-grammar-lean4", "automata-to-regex-python",
    "automata-to-regex-pyfoma", "automata-to-regex-theory", "automata-to-regex-lean4"
  ].forEach(function (id) {
    var control = document.getElementById(id);
    if (control) {
      control.disabled = extended;
      control.title = extended ? "Conversions are unavailable for this machine type." : "";
    }
  });
  var leanButton = document.getElementById("automata-lean");
  if (leanButton) {
    leanButton.disabled = automataLeanCheckInFlight;
    leanButton.title = extended ? "Check encoded structural invariants with Lean; numeric and regex labels use Python preflight." : mode === "mealy"
      ? "Lean directly checks Mealy transition outputs, determinism, completeness, and endpoints."
      : mode === "moore"
        ? "Lean directly checks Moore state outputs, determinism, completeness, and endpoints."
        : "Check the current machine's structural invariants with Lean.";
  }
  var alpha = automataAlphabet(model);
  var report = automataAnalyze(model, mode, alpha);
  var exportableType = ["nfa", "dfa", "moore", "mealy"].indexOf(mode) >= 0;
  var showMachineFormats = exportableType || extended;
  var pyfomaWeightSetting = document.getElementById("pyfoma-weight-setting");
  if (pyfomaWeightSetting) pyfomaWeightSetting.hidden = !exportableType;
  var pyfomaWeightHelp = document.getElementById("pyfoma-weight-help");
  if (pyfomaWeightHelp) pyfomaWeightHelp.hidden = !exportableType;
  var pyfomaFormatButton = document.getElementById("btn-pyfoma");
  if (pyfomaFormatButton) {
    pyfomaFormatButton.hidden = !showMachineFormats;
    pyfomaFormatButton.disabled = !exportableType || !report.valid;
    pyfomaFormatButton.title = !exportableType ? "PyFoma machine export is unavailable for this machine type." : report.valid
      ? "Export this validated " + mode.toUpperCase() + " as PyFoma Python source."
      : "Fix the listed machine property errors before exporting.";
  }
  var pyformlangFormatButton = document.getElementById("btn-pyformlang");
  if (pyformlangFormatButton) {
    pyformlangFormatButton.hidden = !showMachineFormats;
    pyformlangFormatButton.disabled = !exportableType || !report.valid;
    pyformlangFormatButton.title = !exportableType ? "Pyformlang machine export is unavailable for this machine type." : report.valid
      ? "Export this validated " + mode.toUpperCase() + " as Pyformlang Python source."
      : "Fix the listed machine property errors before exporting.";
  }
  automataUpdateLibraryExportButtons(mode, report.valid);
  var lean4FormatButton = document.getElementById("btn-lean4");
  if (lean4FormatButton) {
    lean4FormatButton.hidden = !showMachineFormats;
    lean4FormatButton.disabled = !exportableType || !report.valid;
    lean4FormatButton.title = !exportableType ? "Lean 4 machine export is unavailable for this machine type." : report.valid
      ? "Export this validated " + mode.toUpperCase() + " as standalone Lean 4 source."
      : "Fix the listed machine property errors before exporting.";
  }
  var smt2FormatButton = document.getElementById("btn-smt2");
  if (smt2FormatButton) {
    smt2FormatButton.hidden = !showMachineFormats;
    smt2FormatButton.disabled = !exportableType || !report.valid;
    smt2FormatButton.title = !exportableType ? "SMT-LIB2 machine export is unavailable for this machine type." : report.valid
      ? "Export this validated " + mode.toUpperCase() + " as SMT-LIB2 (Z3 / cvc5)."
      : "Fix the listed machine property errors before exporting.";
  }
  var jffFormatButton = document.getElementById("btn-jff");
  if (jffFormatButton) {
    jffFormatButton.hidden = !showMachineFormats;
    jffFormatButton.disabled = !exportableType || !report.valid;
    jffFormatButton.title = !exportableType ? "JFLAP machine export is unavailable for this machine type." : report.valid
      ? "Export this validated " + mode.toUpperCase() + " as JFLAP (.jff) XML."
      : "Fix the listed machine property errors before exporting.";
  }
  automataUpdateDOTExportButtons(mode, model.nodes.length, report.valid);
  var summary = document.getElementById("automata-summary"), results = document.getElementById("automata-results");
  var alphaIsExplicit = !!(alphaInputEl && alphaInputEl.value.trim());
  var alphaLabel = alpha.length ? "{" + alpha.join(", ") + "}" : "∅";
  summary.textContent = model.nodes.length + " states · " + model.edges.filter(function (edge) { return !!edge.symbol; }).length + " transitions" +
    (mode === "markov" || mode === "hmm" ? "" : " · " + alpha.length + " symbols · Alphabet" + (alphaIsExplicit ? ": " : " (inferred): ") + alphaLabel);
  var showValidation = automataLiveValidationEnabled() || automataManualValidationVisible;
  results.hidden = !showValidation && !automataStatusMessage;
  while (results.firstChild) results.removeChild(results.firstChild);
  if (showValidation) {
    automataAddResult(results, "Validation: " + (report.valid ? "no structural errors" : report.errors.length + " error(s)"), report.valid ? "ok" : "error");
    report.errors.forEach(function (message) { automataAddResult(results, message, "error"); });
    if (!extended) {
      automataAddResult(results, "Deterministic: " + (report.deterministic ? "yes" : "no"));
      automataAddResult(results, "Complete over this alphabet: " + (report.complete ? "yes" : "no"));
      automataAddResult(results, "Connected from start: " + (report.connected ? "yes" : "no"));
      automataAddResult(results, "ε-transitions: " + report.epsilonCount);
      automataAddResult(results, "Unreachable: " + (report.unreachable.length ? report.unreachable.join(", ") : "none"));
      automataAddResult(results, "Dead states: " + (report.dead.length ? report.dead.join(", ") : "none"));
      if (report.missing.length) automataAddResult(results, "Missing transitions: " + report.missing.slice(0, 8).join("; ") + (report.missing.length > 8 ? "; …" : ""), mode === "dfa" ? "error" : "");
    }
    report.warnings.forEach(function (message) { automataAddResult(results, message); });
  }
  if (automataStatusMessage) automataAddResult(results, automataStatusMessage, automataStatusMessage.indexOf("verified") >= 0 ? "ok" : "");
}

function automataAcceptorFromModel(model, type, alphabet) {
  var transitions = model.edges.map(function (edge) {
    var parts = automataTransitionParts(edge.symbol, type);
    return { from: edge.from, to: edge.to, symbol: parts.symbol, output: parts.output, labelMode: edge.labelMode };
  });
  if (type === "nfa") {
    var epsilonEdges = transitions.filter(function (edge) { return automataEpsilon(edge.symbol, edge.labelMode); });
    function closure(seed) {
      var set = new Set(seed), queue = seed.slice();
      while (queue.length) {
        var q = queue.shift();
        epsilonEdges.forEach(function (edge) { if (edge.from === q && !set.has(edge.to)) { set.add(edge.to); queue.push(edge.to); } });
      }
      return Array.from(set).sort(function (a, b) { return a - b; });
    }
    function setKey(set) { return set.join(","); }
    var subsets = [closure(model.starts)], subsetIds = new Map([[setKey(subsets[0]), 0]]), dfaEdges = [], cursor = 0;
    while (cursor < subsets.length) {
      var current = subsets[cursor];
      alphabet.forEach(function (symbol) {
        var moved = new Set();
        current.forEach(function (q) { transitions.forEach(function (edge) { if (edge.from === q && edge.symbol === symbol) moved.add(edge.to); }); });
        var target = closure(Array.from(moved)), key = setKey(target);
        if (!subsetIds.has(key)) {
          if (subsets.length >= 256) throw new Error("Subset construction exceeded 256 states; conversion stopped.");
          subsetIds.set(key, subsets.length); subsets.push(target);
        }
        dfaEdges.push({ from: cursor, to: subsetIds.get(key), symbol: symbol });
      });
      cursor++;
    }
    return {
      nodes: subsets.map(function (set, id) { return { id: id, name: "q" + id, accepting: set.some(function (q) { return model.nodes[q].accepting; }) }; }),
      starts: [0], accepts: subsets.map(function (set, id) { return set.some(function (q) { return model.nodes[q].accepting; }) ? id : -1; }).filter(function (id) { return id >= 0; }),
      edges: dfaEdges, alphabet: alphabet,
    };
  }
  if (type === "mealy") {
    var map = new Map(), states = [], edgesOut = [], nameCounts = new Map();
    function getState(q, accepts) {
      var key = q + ":" + (accepts ? "1" : "0");
      if (!map.has(key)) {
        if (states.length >= 512) throw new Error("Mealy conversion exceeded 512 states; conversion stopped.");
        var baseName = model.nodes[q].name, copy = nameCounts.get(baseName) || 0;
        nameCounts.set(baseName, copy + 1);
        map.set(key, states.length); states.push({ q: q, accepting: accepts, name: baseName + (copy ? "′" + (copy + 1) : "") });
      }
      return map.get(key);
    }
    var initial = getState(model.starts[0], false), cursor = 0;
    while (cursor < states.length) {
      var current = states[cursor];
      transitions.forEach(function (edge) {
        if (edge.from !== current.q || automataEpsilon(edge.symbol, edge.labelMode)) return;
        var target = getState(edge.to, edge.output === "accept");
        edgesOut.push({ from: cursor, to: target, symbol: edge.symbol });
      });
      cursor++;
    }
    return {
      nodes: states.map(function (state, id) { return { id: id, name: state.name, accepting: state.accepting }; }),
      starts: [initial], accepts: states.map(function (state, id) { return state.accepting ? id : -1; }).filter(function (id) { return id >= 0; }),
      edges: edgesOut, alphabet: alphabet
    };
  }

  var nodes = model.nodes.map(function (node, id) {
    var accepting = type === "moore" ? node.output === "accept" : node.accepting;
    return { id: id, name: node.name, accepting: accepting };
  });
  if (type === "moore") {
    return {
      nodes: nodes, starts: model.starts.slice(), accepts: nodes.filter(function (node) { return node.accepting; }).map(function (node) { return node.id; }),
      edges: transitions.map(function (edge) { return { from: edge.from, to: edge.to, symbol: edge.symbol }; }), alphabet: alphabet
    };
  }
  return {
    nodes: nodes, starts: model.starts.slice(), accepts: model.accepts.slice(),
    edges: transitions.map(function (edge) { return { from: edge.from, to: edge.to, symbol: edge.symbol }; }), alphabet: alphabet
  };
}

// Shared right-linear grammar representation. Moore outputs mark accepting
// states; Mealy terminals preserve input/output traces as pair symbols.
function automataBuildType3Grammar(model, type) {
  var rules = [], terminals = [], stateCount = model.nodes.length;
  var start = model.starts[0];
  function addTerminal(from, to, symbol) {
    rules.push({ from: from, to: to, symbol: symbol });
    if (symbol && terminals.indexOf(symbol) < 0) terminals.push(symbol);
  }
  model.edges.forEach(function (edge) {
    var parts = automataTransitionParts(edge.symbol, type), terminal = parts.symbol;
    if (type === "mealy") terminal += "/" + parts.output;
    if (type === "nfa" && automataEpsilon(parts.symbol, edge.labelMode)) terminal = "";
    addTerminal(edge.from, edge.to, terminal);
  });
  if (type === "mealy") {
    model.nodes.forEach(function (node) { addTerminal(node.id, null, ""); });
  } else if (type === "moore") {
    model.nodes.filter(function (node) { return node.output === "accept"; }).forEach(function (node) { addTerminal(node.id, null, ""); });
  } else {
    model.accepts.forEach(function (state) { addTerminal(state, null, ""); });
  }
  rules.sort(function (a, b) { return a.from - b.from || a.symbol.localeCompare(b.symbol) || (a.to == null ? -1 : a.to) - (b.to == null ? -1 : b.to); });
  return { stateCount: stateCount, start: start, freshStart: false, stateNames: model.nodes.map(function (node, id) { return node.name || "q_" + id; }), rules: rules, terminals: terminals.sort() };
}

function automataType3GrammarToNfa(grammar) {
  // A → aB becomes an a-edge; A → ε marks the variable-state accepting.
  var accepting = new Set(grammar.rules.filter(function (rule) { return rule.to == null && !rule.symbol; }).map(function (rule) { return rule.from; }));
  var edges = grammar.rules.filter(function (rule) { return rule.to != null; }).map(function (rule) {
    return { from: rule.from, to: rule.to, symbol: rule.symbol || "ε" };
  });
  return {
    nodes: Array.from({ length: grammar.stateCount }, function (_, id) { return { id: id, name: grammar.freshStart && id === grammar.start ? "S" : grammar.stateNames[id] || "q_" + id, accepting: accepting.has(id) }; }),
    starts: [grammar.start], accepts: Array.from(accepting).sort(function (a, b) { return a - b; }), edges: edges, alphabet: grammar.terminals,
  };
}

function automataType3GrammarToDfa(grammar) {
  return automataAcceptorFromModel(automataType3GrammarToNfa(grammar), "nfa", grammar.terminals);
}

// Convert Moore/Mealy acceptor semantics through a right-linear Type 3 grammar.
function automataOutputMachineToNfa(model, type, alphabet) {
  var acceptor = type === "mealy" ? automataAcceptorFromModel(model, "mealy", alphabet) : model;
  var grammar = automataBuildType3Grammar(acceptor, type === "moore" ? "moore" : "dfa");
  var nfa = automataType3GrammarToNfa(grammar);
  nfa.alphabet = grammar.terminals;
  return { grammar: grammar, nfa: nfa };
}

function automataMealyToMoore(model, alphabet) {
  var transitions = model.edges.map(function (edge) {
    var parts = automataTransitionParts(edge.symbol, "mealy");
    return { from: edge.from, to: edge.to, symbol: parts.symbol, output: parts.output };
  });
  var ids = new Map(), states = [], edges = [];
  function stateFor(q, output) {
    var key = q + "\u0000" + output;
    if (!ids.has(key)) {
      if (states.length >= 512) throw new Error("Mealy-to-Moore conversion exceeded 512 states; conversion stopped.");
      ids.set(key, states.length); states.push({ q: q, output: output, name: model.nodes[q].name + " / " + output });
    }
    return ids.get(key);
  }
  var start = stateFor(model.starts[0], "∅"), cursor = 0;
  while (cursor < states.length) {
    var current = states[cursor];
    transitions.forEach(function (edge) {
      if (edge.from !== current.q) return;
      edges.push({ from: cursor, to: stateFor(edge.to, edge.output), symbol: edge.symbol });
    });
    cursor++;
  }
  return { nodes: states.map(function (state, id) { return { id: id, name: state.name, accepting: false }; }), starts: [start], accepts: [], edges: edges, alphabet: alphabet };
}

function automataMooreToMealy(model, alphabet) {
  var edges = model.edges.map(function (edge) {
    var parts = automataTransitionParts(edge.symbol, "moore");
    return { from: edge.from, to: edge.to, symbol: parts.symbol + "/" + model.nodes[edge.to].output };
  });
  return {
    nodes: model.nodes.map(function (node) { return { id: node.id, name: node.name, accepting: false }; }),
    starts: model.starts.slice(), accepts: [], edges: edges, alphabet: alphabet
  };
}

function automataConvertMachine() {
  var model = automataBuildModel(), source = automataSelectedType();
  if (typeof automataIsExtendedType === "function" && automataIsExtendedType(source)) throw new Error("Machine conversion is unavailable for this machine type.");
  var target = document.getElementById("automata-convert-target").value, alphabet = automataAlphabet(model);
  var report = automataAnalyze(model, source, alphabet);
  if (!report.valid) { automataStatusMessage = "Fix validation errors before converting."; refreshAutomataPanel(true); return; }
  var weights = automataWeightStatus(model, source);
  if (!weights.valid || weights.hasNonzero) {
    automataStatusMessage = !weights.valid
      ? "Enter finite numeric weights before converting."
      : "Machine conversion cannot preserve non-zero weights. Set the weights to zero before converting.";
    refreshAutomataPanel(true); return;
  }
  var result, emptyWordAccepted = false;
  if (source === "mealy" && target === "moore") result = automataMealyToMoore(model, alphabet);
  else if (source === "moore" && target === "mealy") result = automataMooreToMealy(model, alphabet);
  else if (source === target) result = {
    nodes: model.nodes.map(function (node) { return { id: node.id, name: source === "moore" ? node.name + " / " + node.output : node.name, accepting: node.accepting }; }),
    starts: model.starts.slice(), accepts: model.accepts.slice(),
    edges: model.edges.map(function (edge) { var p = automataTransitionParts(edge.symbol, source); return { from: edge.from, to: edge.to, symbol: source === "mealy" ? p.symbol + "/" + p.output : p.symbol }; }),
    alphabet: alphabet,
  };
  else if ((source === "moore" || source === "mealy") && (target === "dfa" || target === "nfa")) {
    var regular = automataOutputMachineToNfa(model, source, alphabet);
    result = target === "nfa" ? regular.nfa : automataAcceptorFromModel(regular.nfa, "nfa", regular.grammar.terminals);
  } else {
    var acceptor = automataAcceptorFromModel(model, source, alphabet);
    emptyWordAccepted = acceptor.accepts.indexOf(acceptor.starts[0]) >= 0;
    if (target === "nfa" || target === "dfa") result = acceptor;
    else if (target === "moore") {
      result = {
        nodes: acceptor.nodes.map(function (node) { return { id: node.id, name: node.name + " / " + (node.accepting ? "accept" : "reject"), accepting: false }; }),
        starts: acceptor.starts, accepts: [], edges: acceptor.edges, alphabet: alphabet
      };
    } else {
      result = {
        nodes: acceptor.nodes.map(function (node) { return { id: node.id, name: node.name, accepting: false }; }),
        starts: acceptor.starts, accepts: [],
        edges: acceptor.edges.map(function (edge) { var dest = acceptor.nodes[edge.to]; return { from: edge.from, to: edge.to, symbol: edge.symbol + "/" + (dest.accepting ? "accept" : "reject") }; }), alphabet: alphabet
      };
    }
  }
  result.type = target;
  var labels = { dfa: "DFA", nfa: "NFA", moore: "Moore machine", mealy: "Mealy machine" };
  automataCreateWorkspace(labels[target] + " from " + labels[source], result, result.alphabet || alphabet);
  var note = "Created a " + labels[target] + " in the workspace.";
  if (source === "mealy" && (target === "dfa" || target === "nfa")) note += " Converted through a right-linear Type 3 grammar over the input alphabet; its ε-productions mark accepting states. An 'accept' output on the final transition makes the state accepting; the empty word is rejected.";
  if (source === "moore" && (target === "dfa" || target === "nfa")) note += " Converted through a right-linear Type 3 grammar; Moore states outputting 'accept' produce ε and become accepting states.";
  if ((source === "moore" || source === "mealy") && target === "nfa") note += " (For a deterministic source, the resulting NFA may be identical to the DFA.)";
  if (source === "mealy" && target === "moore") note += " Moore's start state is labeled ∅ because Mealy machines emit no initial output.";
  if (source === "moore" && target === "mealy") note += " The initial Moore output has no matching Mealy transition, so only outputs produced after input symbols are preserved.";
  if ((source === "dfa" || source === "nfa") && (target === "moore" || target === "mealy")) note += " Outputs are 'accept' or 'reject' according to the acceptor state after each input.";
  if (target === "mealy" && emptyWordAccepted) note += " The source accepts the empty word, which a Mealy machine cannot represent because it emits no output before input.";
  automataStatusMessage = note;
  refreshAutomataPanel(true);
}

function automataGeneratedStateName(name, index, labelMode) {
  var value = String(name || ("q" + index));
  var match = /^([qQ])(\d+)(.*)$/.exec(value);
  if (!match) return labelMode === "latex" || labelMode === "typst" ? "$" + value + "$" : value;
  var base = match[1], digits = match[2], suffix = match[3];
  var stateName;
  if (labelMode === "latex") stateName = base + "_{" + digits + "}";
  else if (labelMode === "typst") stateName = base + "_" + (digits.length > 1 ? "(" + digits + ")" : digits);
  else if (labelMode === "lean4") {
    var subscriptDigits = "₀₁₂₃₄₅₆₇₈₉";
    stateName = base + digits.replace(/[0-9]/g, function (digit) { return subscriptDigits[Number(digit)]; });
  } else stateName = base + "_{" + digits + "}";
  if (suffix) return stateName + suffix;
  return labelMode === "latex" || labelMode === "typst" ? "$" + stateName + "$" : stateName;
}

function automataGeneratedTransitionLabel(text, labelMode, machineType) {
  if (labelMode === "latex" || labelMode === "typst") {
    function formatSymbol(symbol) {
      if (symbol === "ε") return labelMode === "latex" ? "\\varepsilon" : "epsilon";
      if (labelMode === "latex" && /^[#$%&_]$/.test(symbol)) return "\\" + symbol;
      if (labelMode === "latex" && Array.from(symbol).length === 1 && typeof unicodeSymbolToLatex === "function") {
        return (unicodeSymbolToLatex(symbol) || symbol).trim();
      }
      if (labelMode === "typst" && typeof greekLetterNames !== "undefined" && symbol.length === 1) {
        var code = symbol.charCodeAt(0);
        if (code >= 945 && code <= 969 && code !== 962) {
          return greekLetterNames[code - 945 - (code > 962 ? 1 : 0)].toLowerCase();
        }
      }
      if (labelMode === "typst" && /^[A-Za-z]{2,}$/.test(symbol)) return '"' + symbol + '"';
      if (labelMode === "typst" && /^[#$%&_{}]$/.test(symbol)) return JSON.stringify(symbol);
      return symbol;
    }
    if (machineType === "mealy") {
      var changed = false;
      var transitions = automataSplitLabel(text).map(function (token) {
        var slash = token.indexOf("/");
        if (slash < 0) return token;
        var symbol = token.slice(0, slash).trim();
        var formatted = formatSymbol(symbol);
        if (formatted !== symbol) changed = true;
        return formatted + token.slice(slash);
      });
      return changed ? "$" + transitions.join(",") + "$" : text;
    }
    var complement = /^Σ ∖ \{([\s\S]*)\}$/.exec(text);
    if (text === "Σ") text = labelMode === "latex" ? "\\Sigma" : "Sigma";
    else if (complement) {
      var excluded = automataSplitLabel(complement[1]).map(formatSymbol).join(",");
      text = labelMode === "latex" ? "\\Sigma \\setminus \\{" + excluded + "\\}"
        : "Sigma without {" + excluded + "}";
    } else text = automataSplitLabel(text).map(formatSymbol).join(",");
    return "$" + text + "$";
  }
  return text;
}

function automataCreateWorkspace(name, generated, alphabet, generatedLabelMode) {
  var width = pageWidthPx(), height = pageHeightPx();
  var count = generated.nodes.length;
  var generatedAlphabet = alphabet || [];
  var generatedType = generated.type || "nfa";
  if (["latex", "typst", "lean4"].indexOf(generatedLabelMode) < 0) generatedLabelMode = null;
  var columns = 4, rows = Math.max(5, Math.min(7, Math.ceil(count / (4 * MAX_PAGES))));
  var perPage = columns * rows;
  var generatedPages = Math.max(1, Math.ceil(count / perPage));
  var radius = nodeRadius;

  // Preserve generated state numbering; numeric ordering keeps Thompson-NFA
  // chains and branches local in the diagram.
  var stateOrder = generated.nodes.map(function (_, i) { return i; });
  stateOrder.sort(function (a, b) {
    var an = String(generated.nodes[a].name || "q" + a), bn = String(generated.nodes[b].name || "q" + b);
    var am = /^(\D*)(\d+)$/.exec(an), bm = /^(\D*)(\d+)$/.exec(bn);
    if (am && bm && am[1] === bm[1]) return Number(am[2]) - Number(bm[2]);
    return an.localeCompare(bn) || a - b;
  });

  var safeX = Math.max(radius + 20, styleStateFontSize * 3.2);
  var safeY = radius + 20;
  var orderRank = new Array(count);
  stateOrder.forEach(function (state, rank) { orderRank[state] = rank; });
  function displayGeneratedStateName(name, index) {
    if (generatedLabelMode) return automataGeneratedStateName(name, index, generatedLabelMode);
    var value = String(name || ("q" + index));
    var match = /^q(\d+)$/i.exec(value);
    return match ? value.charAt(0) + "_{" + match[1] + "}" : value;
  }
  var generatedNodes = generated.nodes.map(function (node, i) {
    var orderIndex = orderRank[i];
    var page = Math.floor(orderIndex / perPage);
    var cell = orderIndex % perPage;
    var row = Math.floor(cell / columns);
    var col = cell % columns;
    if (row % 2) col = columns - 1 - col;

    var pm = typeof marginsForPage === "function" ? marginsForPage(page, generatedPages) : pageMargins;
    var marginLeft = pm.left * PX_PER_INCH;
    var marginRight = pm.right * PX_PER_INCH;
    var marginTop = pm.top * PX_PER_INCH;
    var marginBottom = pm.bottom * PX_PER_INCH;
    var minX = marginLeft + safeX, maxX = width - marginRight - safeX;
    var minY = marginTop + safeY, maxY = height - marginBottom - safeY;
    if (maxX < minX) minX = maxX = width / 2;
    if (maxY < minY) minY = maxY = height / 2;

    var nodesOnPage = Math.min(count - page * perPage, perPage);
    var actualRows = Math.ceil(nodesOnPage / columns);
    var pageOffset = typeof pageOrigin === "function" ? pageOrigin(page) : { x: 0, y: page * height };
    var localY = actualRows <= 1
      ? (minY + maxY) / 2
      : minY + (maxY - minY) * row / (actualRows - 1);
    var x = pageOffset.x + minX + (columns === 1 ? 0 : (maxX - minX) * col / (columns - 1));
    var y = pageOffset.y + localY;
    var generatedNode = {
      text: displayGeneratedStateName(node.name, i), isAcceptState: !!node.accepting,
      x: x, y: y
    };
    if (generatedLabelMode) generatedNode.labelMode = generatedLabelMode;
    return generatedNode;
  });
  var generatedLinks = [];
  (generated.starts || []).forEach(function (i) { generatedLinks.push({ type: "StartLink", node: i, text: "", deltaX: 0, deltaY: -Math.max(50, nodeRadius * 2) }); });
  var grouped = new Map();
  (generated.edges || []).forEach(function (edge) {
    var key = edge.from + ":" + edge.to;
    if (!grouped.has(key)) grouped.set(key, { from: edge.from, to: edge.to, symbols: [] });
    var symbols = automataSplitLabel(edge.symbol);
    symbols.forEach(function (symbol) { if (grouped.get(key).symbols.indexOf(symbol) < 0) grouped.get(key).symbols.push(symbol); });
  });
  // Builds the same tent-shaped curvePoints link.js's _ensureCurvePoints()
  // would derive from a single perpendicularPart, so scoring and rendering
  // always agree on shape.
  function tentCurvePoints(base) {
    return [0.25, 0.5, 0.75].map(function (t) {
      return { t: t, perpendicular: base * (1 - Math.abs(2 * t - 1)) };
    });
  }
  // Mirrors link.js's Link.prototype.getEndPointsAndCircle bezier-segment math
  // exactly, so "does this clear the obstacle" is asked about the real curve.
  function bezierSegmentsFromRoute(route) {
    var segments = [];
    for (var si = 0; si < route.length - 1; si++) {
      var previous = route[Math.max(0, si - 1)], current = route[si];
      var next = route[si + 1], following = route[Math.min(route.length - 1, si + 2)];
      segments.push({
        startX: current.x, startY: current.y, endX: next.x, endY: next.y,
        control1X: current.x + (next.x - previous.x) / 6,
        control1Y: current.y + (next.y - previous.y) / 6,
        control2X: next.x - (following.x - current.x) / 6,
        control2Y: next.y - (following.y - current.y) / 6,
      });
    }
    return segments;
  }
  function sampleSegments(segments, perSeg) {
    var pts = [];
    segments.forEach(function (seg) {
      for (var i = 0; i <= perSeg; i++) {
        var t = i / perSeg, u = 1 - t;
        pts.push({
          x: u * u * u * seg.startX + 3 * u * u * t * seg.control1X + 3 * u * t * t * seg.control2X + t * t * t * seg.endX,
          y: u * u * u * seg.startY + 3 * u * u * t * seg.control1Y + 3 * u * t * t * seg.control2Y + t * t * t * seg.endY,
        });
      }
    });
    return pts;
  }
  function handlesFromCurvePoints(a, b, curvePoints) {
    var dx = b.x - a.x, dy = b.y - a.y, length = Math.sqrt(dx * dx + dy * dy) || 1;
    return curvePoints.map(function (p) {
      return { x: a.x + dx * p.t - (dy / length) * p.perpendicular, y: a.y + dy * p.t + (dx / length) * p.perpendicular };
    });
  }
  // Worst-case clearance (negative means it collides) of the curve actually
  // rendered by this set of curvePoints, sampled densely against obstacles.
  function realClearance(a, b, curvePoints, obstacles, radius, clearanceMargin) {
    var route = [a].concat(handlesFromCurvePoints(a, b, curvePoints), [b]);
    var segments = bezierSegmentsFromRoute(route);
    var pts = sampleSegments(segments, 20);
    var worst = Infinity;
    pts.forEach(function (p) {
      obstacles.forEach(function (node) {
        var d = Math.sqrt((p.x - node.x) * (p.x - node.x) + (p.y - node.y) * (p.y - node.y)) - radius - clearanceMargin;
        if (d < worst) worst = d;
      });
    });
    return worst;
  }
  function curveOffsetFor(source, target, linkIndex) {
    var a = generatedNodes[source], b = generatedNodes[target];
    var dx = b.x - a.x, dy = b.y - a.y;
    var length = Math.sqrt(dx * dx + dy * dy) || 1;
    var clearanceMargin = 8;
    var base = Math.max(20, radius * 0.8);
    var relevant = [];
    generatedNodes.forEach(function (node, i) {
      if (i === source || i === target) return;
      var ox = node.x - a.x, oy = node.y - a.y;
      var along = (ox * dx + oy * dy) / (length * length);
      if (along > -0.15 && along < 1.15) relevant.push(node);
    });
    if (!relevant.length) return 0;
    var preferredSign = (source < target ? 1 : -1) * (linkIndex % 2 ? -1 : 1);
    var signs = [preferredSign, -preferredSign];
    var maxBendCap = Math.min(width, height) * 0.4;
    for (var si = 0; si < signs.length; si++) {
      var sign = signs[si];
      for (var magnitude = base; magnitude <= maxBendCap; magnitude *= 1.25) {
        var candidate = tentCurvePoints(sign * magnitude);
        if (realClearance(a, b, candidate, relevant, radius, clearanceMargin) >= 0) return sign * magnitude;
      }
    }
    // Tight cluster where nothing fully clears: least-bad fallback rather than
    // an unbounded loop, so a pathological layout still produces something.
    return preferredSign * maxBendCap;
  }
  var curveIndex = 0;
  grouped.forEach(function (edge) {
    var label = automataFormatSymbolSet(edge.symbols, generatedAlphabet);
    if (generatedLabelMode) label = automataGeneratedTransitionLabel(label, generatedLabelMode, generatedType);
    var generatedLink;
    if (edge.from === edge.to) generatedLink = { type: "SelfLink", node: edge.from, text: label, anchorAngle: -Math.PI / 2 };
    else generatedLink = {
      type: "Link", nodeA: edge.from, nodeB: edge.to, text: label, parallelPart: 0.5,
      perpendicularPart: curveOffsetFor(edge.from, edge.to, curveIndex++), curvePoints: null
    };
    if (generatedLabelMode) generatedLink.labelMode = generatedLabelMode;
    if (generatedLink.type === "Link") autoCurveBidirectionalLink(generatedLink, generatedLinks, radius);
    generatedLinks.push(generatedLink);
  });
  flushHistory();
  if (!saveBackup(true)) throw new Error("The current FSM could not be saved; the new FSM was not created.");
  var data = {
    nodes: generatedNodes,
    links: generatedLinks,
    style: getStyle(),
    pages: generatedPages,
    pageSize: pageSizeKey,
    pageLayout: pagesLayOutHorizontally() ? "horizontal" : "vertical",
    margins: typeof pageBaseMarginsForSave === "function" ? pageBaseMarginsForSave() : pageMarginsForExport(),
    marginSettings: typeof pageMarginSettingsForSave === "function" ? pageMarginSettingsForSave() : null,
    constrainToMargins: constrainToMargins,
    labelModeDefault: generatedLabelMode || "latex",
    automataType: generatedType,
    automataAlphabet: generatedAlphabet.join(", "),
  };
  if (generated.sourceRegex) {
    data.sourceRegex = generated.sourceRegex;
    data.sourceRegexSyntax = generated.sourceRegexSyntax || "";
  }
  var newId = Workspace.createWithData(name, data);
  Workspace.switchTo(newId);
  deserializeState(data);
  if (generated && generated.sourceRegex) {
    captionLanguageText = generated.sourceRegex;
    if (typeof syncCaptionUI === "function") syncCaptionUI();
  }
  History.reset(snapshotJSON()); draw();
  var typeSelect = document.getElementById("automata-type"), alphabetInput = document.getElementById("automata-alphabet");
  if (typeSelect) typeSelect.value = generatedType;
  if (alphabetInput) alphabetInput.value = generatedAlphabet.join(", ");
  automataStatusMessage = "Created " + name + " with " + generatedNodes.length + " states in the workspace.";
  refreshAutomataPanel(true);
}

// Inserts the regex-syntax selector next to the existing mode dropdown the
// first time it's needed, since index.html doesn't define one. Mirrors how
// the style/names/import panels were built: created in JS, nothing to add
// to index.html by hand.
function ensureRegexSyntaxSelect() {
  var existing = document.getElementById("automata-regex-syntax");
  if (existing) return existing;
  var modeSelect = document.getElementById("automata-regex-mode");
  if (!modeSelect) return null;
  var select = document.createElement("select");
  select.id = "automata-regex-syntax";
  select.title = "Choose Pyformlang PythonRegex (Python syntax), Pyformlang Regex (textbook syntax), PyFoma-style, or formal-theory regex. Each supports ε-NFA, DFA, minimized DFA, Moore, and Mealy output.";
  [["python", "Pyformlang PythonRegex (Python syntax)"], ["pyformlang", "Pyformlang Regex (textbook)"], ["pyfoma", "PyFoma-style regex"], ["theory", "Formal (theory) regex (experimental)"]].forEach(function (pair) {
    var opt = document.createElement("option");
    opt.value = pair[0]; opt.textContent = pair[1];
    select.appendChild(opt);
  });
  select.style.marginLeft = "6px";
  modeSelect.insertAdjacentElement("afterend", select);
  ensureRegexLeanButton(select);
  return select;
}

var regexLeanChecking = false;
function syncRegexLeanButton() {
  var btn = document.getElementById("automata-regex-lean");
  var syntaxSelect = document.getElementById("automata-regex-syntax");
  if (!btn || !syntaxSelect) return;
  var modeSelect = document.getElementById("automata-regex-mode");
  var mode = modeSelect ? modeSelect.value : "nfa";
  var supported = syntaxSelect.value === "theory" && (mode === "nfa" || mode === "dfa");
  btn.disabled = !supported || regexLeanChecking;
  btn.title = supported
    ? "Check that Python and Lean agree exactly on this construction (ε-NFA, plus the DFA step when DFA output is selected)"
    : mode === "dfa_minimized"
      ? "Lean's regex-construction check does not verify minimization or sink completion."
      : "Regex-construction verification supports only formal syntax with ε-NFA or DFA output";
}

function ensureRegexLeanButton(syntaxSelect) {
  var existing = document.getElementById("automata-regex-lean");
  if (existing) return existing;
  var btn = document.createElement("button");
  btn.type = "button";
  btn.id = "automata-regex-lean";
  btn.textContent = "Verify with Lean";
  btn.style.marginLeft = "6px";
  btn.addEventListener("click", automataVerifyRegexWithLean);
  syntaxSelect.insertAdjacentElement("afterend", btn);

  syntaxSelect.addEventListener("change", syncRegexLeanButton);
  var modeSelect = document.getElementById("automata-regex-mode");
  if (modeSelect) modeSelect.addEventListener("change", syncRegexLeanButton);
  syncRegexLeanButton();
  return btn;
}

function automataVerifyRegexWithLean() {
  var input = document.getElementById("automata-regex");
  var btn = document.getElementById("automata-regex-lean");
  var expression = input.value.trim();
  if (!expression) { automataStatusMessage = "Enter a regular expression first."; refreshAutomataPanel(true); return; }
  regexLeanChecking = true;
  syncRegexLeanButton();
  automataStatusMessage = "Verifying this construction with Lean (this can take a while on a cold PyPantograph start)\u2026";
  refreshAutomataPanel(true);
  fetch("/api/automata/lean-regex-check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ regex: expression, mode: (document.getElementById("automata-regex-mode") || {}).value || "nfa" }),
  })
    .then(function (response) { return response.json(); })
    .then(function (result) {
      automataStatusMessage = result.message || (result.ok ? "Lean verification succeeded." : "Lean verification failed.");
      refreshAutomataPanel(true);
    })
    .catch(function (error) {
      automataStatusMessage = "Lean verification request failed: " + error.message;
      refreshAutomataPanel(true);
    })
    .finally(function () {
      regexLeanChecking = false;
      syncRegexLeanButton();
    });
}

function automataGenerateRegex(nameOverride, options) {
  options = options || {};
  var input = document.getElementById("automata-regex");
  var modeSelect = document.getElementById("automata-regex-mode");
  var mode = options.mode || (modeSelect ? modeSelect.value : "nfa");
  var syntaxSelect = ensureRegexSyntaxSelect();
  var syntax = options.syntax || (syntaxSelect ? syntaxSelect.value : "theory");
  var button = options.button || document.getElementById("automata-regex-create");
  var labelModeSelect = document.getElementById("automata-regex-label-mode");
  if (!input || !button) {
    automataStatusMessage = "Regex generation controls are unavailable.";
    refreshAutomataPanel(true);
    return;
  }
  var expression = typeof options.regex === "string" ? options.regex.trim() : input.value.trim();
  if (!expression) { automataStatusMessage = "Enter a regular expression first."; refreshAutomataPanel(true); return; }
  input.value = expression;
  if (modeSelect) modeSelect.value = mode;
  if (syntaxSelect) syntaxSelect.value = syntax;
  syncRegexLeanButton();
  if (labelModeSelect && options.labelMode) labelModeSelect.value = options.labelMode;
  button.disabled = true;
  var engineLabel = syntax === "theory" ? "the experimental formal-theory engine"
    : syntax === "pyfoma" ? "the PyFoma-style regex engine"
      : syntax === "pyformlang" ? "Pyformlang's textbook Regex"
        : "Pyformlang's PythonRegex";
  automataStatusMessage = "Generating an automaton with " + engineLabel + "…"; refreshAutomataPanel(true);
  fetch("/api/automata/regex", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ regex: expression, mode: mode, syntax: syntax }) })
    .then(function (response) { return response.json().then(function (body) { if (!response.ok) throw new Error(body.error || "Regex conversion failed"); return body.automaton; }); })
    .then(function (generated) {
      generated.sourceRegex = expression;
      generated.sourceRegexSyntax = syntax;
      var tag = generated.experimental ? " [experimental formal-theory]"
        : syntax === "pyfoma" ? " [PyFoma]"
          : syntax === "pyformlang" ? " [Pyformlang Regex]"
            : " [Pyformlang PythonRegex]";
      var generatedLabelMode = options.labelMode || (labelModeSelect ? labelModeSelect.value : "latex");
      var workspaceName = typeof nameOverride === "string" && nameOverride
        ? nameOverride
        : "From regex: " + expression + tag;
      automataCreateWorkspace(workspaceName, generated, generated.alphabet, generatedLabelMode);
      if (generated.type === "mealy" && generated.emptyWordAccepted) {
        automataStatusMessage = "Created the Mealy machine, but it cannot represent acceptance of the empty word because it emits no output before input.";
        refreshAutomataPanel(true);
      }
    })
    .catch(function (error) {
      automataStatusMessage = error.message;
      refreshAutomataPanel(true);
      if (typeof options.onError === "function") options.onError(error);
    })
    .finally(function () { button.disabled = false; });
}

function automataShowRegularGrammar(format) {
  format = format || "plain";
  var machineType = automataSelectedType(), model = automataBuildModel(), output = document.getElementById("automata-grammar");
  if (typeof automataIsExtendedType === "function" && automataIsExtendedType(machineType)) {
    automataStatusMessage = "Grammar conversion is unavailable for this machine type."; refreshAutomataPanel(true); return;
  }
  var grammarReport = automataAnalyze(model, machineType, automataAlphabet(model));
  if (machineType === "mealy") {
    var mealyReport = automataAnalyze(model, machineType, automataAlphabet(model));
    if (!mealyReport.valid) {
      automataStatusMessage = "Cannot display a deterministic Mealy trace grammar while the machine is invalid: " + mealyReport.errors.join(" ");
      output.hidden = true;
      refreshAutomataPanel(true); return;
    }
  }
  if (machineType === "moore" && model.nodes.some(function (node) { return !node.output; })) { automataStatusMessage = "Give every Moore state an output before converting."; refreshAutomataPanel(true); return; }
  if (machineType === "mealy" && model.edges.some(function (edge) { var p = automataTransitionParts(edge.symbol, machineType); return !p.symbol || !p.output; })) { automataStatusMessage = "Give every Mealy arrow an input/output label before converting."; refreshAutomataPanel(true); return; }
  if (model.nodes.length === 0 || model.starts.length !== 1) {
    automataStatusMessage = "A regular grammar needs at least one state and exactly one start arrow.";
    refreshAutomataPanel(true); return;
  }
  var grammar = automataBuildType3Grammar(model, machineType);
  var hasUnlabeled = model.edges.some(function (edge) { return !edge.symbol; });
  if (hasUnlabeled) {
    automataStatusMessage = "Add an input symbol to every arrow before converting this FSM to a grammar.";
    refreshAutomataPanel(true); return;
  }
  var reachable = new Set([grammar.start]), queue = [grammar.start];
  while (queue.length) {
    var current = queue.shift();
    grammar.rules.forEach(function (rule) {
      if (rule.from === current && rule.to != null && !reachable.has(rule.to)) { reachable.add(rule.to); queue.push(rule.to); }
    });
  }
  var generating = new Set(grammar.rules.filter(function (rule) { return rule.to == null && !rule.symbol; }).map(function (rule) { return rule.from; }));
  var changed = true;
  while (changed) {
    changed = false;
    grammar.rules.forEach(function (rule) {
      if (rule.to != null && generating.has(rule.to) && !generating.has(rule.from)) { generating.add(rule.from); changed = true; }
    });
  }
  var keptStates = Array.from(reachable).filter(function (id) { return generating.has(id); });
  if (keptStates.indexOf(grammar.start) < 0) keptStates.push(grammar.start);
  keptStates.sort(function (a, b) { return a - b; });
  keptStates = [grammar.start].concat(keptStates.filter(function (id) { return id !== grammar.start; }));
  var variableIds = new Map(keptStates.map(function (id, index) { return [id, index]; }));
  var structured = keptStates.map(function () { return []; });
  grammar.rules.forEach(function (rule) {
    if (!variableIds.has(rule.from)) return;
    if (rule.to == null && !rule.symbol) structured[variableIds.get(rule.from)].push({ sym: "", to: null });
    else if (rule.to != null && variableIds.has(rule.to)) {
      structured[variableIds.get(rule.from)].push({ sym: rule.symbol || "", to: variableIds.get(rule.to) });
    }
  });
  var variablePrefix = "Q";
  while (grammar.terminals.some(function (terminal) {
    return keptStates.some(function (_, i) { return terminal === variablePrefix + i; });
  })) variablePrefix += "Q";
  function qAscii(i) { return variablePrefix + i; }
  function escStr(s) { return JSON.stringify(String(s == null ? "" : s)); }
  var formatLabel = "right-linear grammar";
  if (format === "pyformlang") {
    formatLabel = "Pyformlang CFG";
    var terminalsNeedConstructors = structured.some(function (rules) {
      return rules.some(function (r) {
        return r.sym && (/[A-Z\s|]/.test(r.sym.charAt(0)) || /\s|\||->/.test(r.sym));
      });
    });
    var pflLines = structured.map(function (rules, i) {
      if (!rules.length) return "";
      var rhs = rules.map(function (r) {
        if (r.to == null) return "epsilon";
        return (r.sym ? '"TER:' + r.sym + '" ' : "") + qAscii(r.to);
      });
      return qAscii(i) + " -> " + rhs.join(" | ");
    }).filter(Boolean);
    if (terminalsNeedConstructors) {
      var productions = [];
      structured.forEach(function (rules, i) {
        rules.forEach(function (r) {
          var body = [];
          if (r.sym) body.push("Terminal(" + escStr(r.sym) + ")");
          if (r.to != null) body.push("Variable(" + escStr(qAscii(r.to)) + ")");
          productions.push("    Production(Variable(" + escStr(qAscii(i)) + "), [" + body.join(", ") + "]),");
        });
      });
      output.textContent = "from pyformlang.cfg import CFG, Variable, Terminal, Production\n\n" +
        "cfg = CFG(start_symbol=Variable(" + escStr(qAscii(0)) + "), productions=[\n" + productions.join("\n") + "\n])\n";
    } else {
      output.textContent = "from pyformlang.cfg import CFG, Variable\n\n" +
        "cfg = CFG.from_text(" + escStr(pflLines.join("\n")) + ", start_symbol=Variable(" + escStr(qAscii(0)) + "))\n";
    }
  } else if (format === "pyfoma") {
    formatLabel = "PyFoma right-linear grammar (FST.rlg)";
    if (structured.some(function (rules) {
      return rules.some(function (rule) { return rule.sym === "\\."; });
    })) {
      automataStatusMessage = "PyFoma reserves the symbol \\. for a literal dot, so it cannot represent backslash-dot as one grammar terminal.";
      output.hidden = true;
      refreshAutomataPanel(true); return;
    }
    var dictLines = structured.map(function (rules, i) {
      var entries = rules.map(function (r) {
        if (r.to == null) return '("", "#")';
        var symbol = r.sym === "." ? "\\." : r.sym;
        var terminal = symbol ? "'" + symbol.replace(/'/g, "\\'") + "'" : "";
        return "(" + escStr(terminal) + ", " + escStr(qAscii(r.to)) + ")";
      });
      return "    " + escStr(qAscii(i)) + ": [" + entries.join(", ") + "],";
    });
    output.textContent =
      "from pyfoma import FST\n\n" +
      "grammar = {\n" +
      dictLines.join("\n") + "\n" +
      "}\n" +
      "fst = FST.rlg(grammar, " + escStr(qAscii(0)) + ")\n";
  } else if (format === "lean4") {
    formatLabel = "Lean 4 right-linear grammar";
    var leanRules = [];
    structured.forEach(function (rules, i) {
      rules.forEach(function (r) {
        if (r.to == null) leanRules.push("  Rule.fin " + escStr(qAscii(i)));
        else leanRules.push("  Rule.step " + escStr(qAscii(i)) + " " + escStr(r.sym) + " " + escStr(qAscii(r.to)));
      });
    });
    output.textContent =
      "-- Right-linear grammar generated by FSM Designer (standalone Lean 4).\n" +
      "namespace FSMGrammar\n\n" +
      "inductive Rule where\n" +
      "  | step (lhs : String) (sym : String) (rhs : String)\n" +
      "  | fin (lhs : String)\n" +
      "  deriving Repr, DecidableEq\n\n" +
      "def startSymbol : String := " + escStr(qAscii(0)) + "\n" +
      "def rules : List Rule := [\n" +
      leanRules.join(",\n") + (leanRules.length ? "\n" : "") +
      "]\n\n" +
      "end FSMGrammar\n";
  } else {
    output.textContent = structured.map(function (rules, i) {
      var rendered = rules.map(function (r) {
        if (r.to == null) return "ε";
        return (r.sym ? r.sym + " " : "") + automataGrammarVariable(r.to);
      });
      return automataGrammarVariable(i) + " → " + (rendered.length ? rendered.join(" | ") : "∅");
    }).join("\n");
  }
  output.hidden = false;
  automataStatusMessage = machineType === "mealy"
    ? "Displayed the " + formatLabel + " trace grammar; each Mealy terminal is an input/output pair. Convert to DFA to get the accepted input language over the original alphabet."
    : machineType === "moore"
      ? "Displayed a " + formatLabel + " for the Moore machine's input language; states outputting 'accept' produce ε."
      : "Displayed an equivalent " + formatLabel + "; each Q-state corresponds to a state in this FSM.";
  if (machineType === "dfa" && grammarReport.dead.length) {
    automataStatusMessage += " Removed nonaccepting dead state(s) " + grammarReport.dead.join(", ") + " and rules leading only to them; they cannot generate a terminal word.";
  }
  refreshAutomataPanel(true);
}

// Kleene's construction: view the right-linear grammar as its equivalent FSM,
// add a fresh start/final pair, then eliminate the old state variables.
function automataRegexEmpty() { return { k: "empty" }; }
function automataRegexEps() { return { k: "eps" }; }
function automataRegexLit(s) { return { k: "lit", s: s }; }
function automataRegexAlt(a, b) {
  if (a.k === "empty") return b; if (b.k === "empty" || JSON.stringify(a) === JSON.stringify(b)) return a;
  return { k: "alt", a: a, b: b };
}
function automataRegexCat(a, b) {
  if (a.k === "empty" || b.k === "empty") return automataRegexEmpty();
  if (a.k === "eps") return b; if (b.k === "eps") return a;
  return { k: "cat", a: a, b: b };
}
function automataRegexStar(a) {
  if (a.k === "empty" || a.k === "eps") return automataRegexEps();
  if (a.k === "star") return a;
  return { k: "star", a: a };
}
function automataLeanCharLiteral(ch) {
  if (ch === "\\") return "'\\\\'";
  if (ch === "'") return "'\\''";
  if (ch === "\n") return "'\\n'";
  if (ch === "\r") return "'\\r'";
  if (ch === "\t") return "'\\t'";
  return "'" + ch + "'";
}
function automataRegexRender(ast, syntax, parent) {
  if (syntax === "lean4") {
    function leanArg(node) {
      var body = automataRegexRender(node, "lean4", 0);
      return node.k === "empty" || node.k === "eps" ? body : "(" + body + ")";
    }
    if (ast.k === "empty") return "Regex.empty";
    if (ast.k === "eps") return "Regex.eps";
    if (ast.k === "lit") return "Regex.char " + automataLeanCharLiteral(ast.s);
    if (ast.k === "alt") return "Regex.alt " + leanArg(ast.a) + " " + leanArg(ast.b);
    if (ast.k === "cat") return "Regex.seq " + leanArg(ast.a) + " " + leanArg(ast.b);
    return "Regex.star " + leanArg(ast.a);
  }
  parent = parent || 0;
  var prec = ast.k === "alt" ? 1 : ast.k === "cat" ? 2 : ast.k === "star" ? 3 : 4, s;
  if (ast.k === "empty") s = "∅";
  else if (ast.k === "eps") s = syntax === "theory" ? "ε" : syntax === "pyfoma" ? "''" : "$";
  else if (ast.k === "lit") {
    var reserved = syntax === "theory" ? /[\\.|+*()$]/ : syntax === "pyfoma" ? /[\\|&*+()?:@,/_~'<>$\[\]{}.\-\s]/ : /[\\.^$|?*+()[\]{}]/;
    s = reserved.test(ast.s) ? "\\" + ast.s : ast.s;
  } else if (ast.k === "alt") s = automataRegexRender(ast.a, syntax, prec) + (syntax === "theory" ? "+" : "|") + automataRegexRender(ast.b, syntax, prec);
  else if (ast.k === "cat") s = automataRegexRender(ast.a, syntax, prec) + automataRegexRender(ast.b, syntax, prec);
  else s = automataRegexRender(ast.a, syntax, prec) + "*";
  return prec < parent ? "(" + s + ")" : s;
}

function automataMinimizeDfa(model, alphabet) {
  var n = model.nodes.length;
  if (!n || model.starts.length !== 1) return model;
  var transition = Array.from({ length: n }, function () { return new Map(); }), missing = false, invalid = false;
  model.edges.forEach(function (edge) {
    if (edge.from < 0 || edge.from >= n || edge.to < 0 || edge.to >= n) { invalid = true; return; }
    var row = transition[edge.from], previous = row.get(edge.symbol);
    if (previous != null && previous !== edge.to) invalid = true;
    row.set(edge.symbol, edge.to);
  });
  alphabet.forEach(function (symbol) { transition.forEach(function (row) { if (!row.has(symbol)) missing = true; }); });
  if (invalid) return model;
  var sink = missing ? n : -1, total = n + (missing ? 1 : 0);
  if (missing) {
    transition.push(new Map());
    alphabet.forEach(function (symbol) { transition[n].set(symbol, n); });
    for (var state = 0; state < n; state++) alphabet.forEach(function (symbol) { if (!transition[state].has(symbol)) transition[state].set(symbol, sink); });
  }
  var reachable = new Set(), queue = [model.starts[0]];
  while (queue.length) {
    var current = queue.shift();
    if (reachable.has(current) || current < 0 || current >= total) continue;
    reachable.add(current);
    alphabet.forEach(function (symbol) { queue.push(transition[current].get(symbol)); });
  }
  var accepting = new Set(model.accepts || []);
  model.nodes.forEach(function (node, id) { if (node.accepting) accepting.add(id); });
  var acceptingStates = [], rejectingStates = [];
  Array.from(reachable).forEach(function (id) { (accepting.has(id) ? acceptingStates : rejectingStates).push(id); });
  var groups = [];
  if (acceptingStates.length) groups.push(acceptingStates);
  if (rejectingStates.length) groups.push(rejectingStates);
  var blockOf = new Array(total).fill(-1);
  while (true) {
    groups.forEach(function (group, block) { group.forEach(function (id) { blockOf[id] = block; }); });
    var refined = [], signatures = new Map();
    groups.forEach(function (group) {
      group.forEach(function (id) {
        var signature = (accepting.has(id) ? "1" : "0") + "|" + alphabet.map(function (symbol) { return blockOf[transition[id].get(symbol)]; }).join(",");
        if (!signatures.has(signature)) { signatures.set(signature, []); refined.push(signatures.get(signature)); }
        signatures.get(signature).push(id);
      });
    });
    if (refined.length === groups.length) { groups = refined; break; }
    groups = refined;
  }
  groups.forEach(function (group, block) { group.forEach(function (id) { blockOf[id] = block; }); });
  var startBlock = blockOf[model.starts[0]], blockOrder = [startBlock], seenBlocks = new Set([startBlock]), cursor = 0;
  while (cursor < blockOrder.length) {
    var representative = groups[blockOrder[cursor]][0];
    alphabet.forEach(function (symbol) {
      var targetBlock = blockOf[transition[representative].get(symbol)];
      if (!seenBlocks.has(targetBlock)) { seenBlocks.add(targetBlock); blockOrder.push(targetBlock); }
    });
    cursor++;
  }
  var newId = new Map(blockOrder.map(function (block, id) { return [block, id]; }));
  var nodesOut = blockOrder.map(function (block, id) { return { id: id, name: "q" + id, accepting: accepting.has(groups[block][0]) }; });
  var acceptsOut = nodesOut.filter(function (node) { return node.accepting; }).map(function (node) { return node.id; });
  var edgesOut = [];
  blockOrder.forEach(function (block, id) {
    var representative = groups[block][0];
    alphabet.forEach(function (symbol) { edgesOut.push({ from: id, to: newId.get(blockOf[transition[representative].get(symbol)]), symbol: symbol }); });
  });
  return { nodes: nodesOut, starts: [0], accepts: acceptsOut, edges: edgesOut, alphabet: alphabet.slice() };
}

function automataShowRegex(syntax) {
  var machineType = automataSelectedType(), model = automataBuildModel(), output = document.getElementById("automata-grammar");
  if (typeof automataIsExtendedType === "function" && automataIsExtendedType(machineType)) {
    automataStatusMessage = "Regex conversion is unavailable for this machine type."; refreshAutomataPanel(true); return;
  }
  var alphabet = automataAlphabet(model);
  if (machineType === "moore" && model.nodes.some(function (node) { return !node.output; })) { automataStatusMessage = "Give every Moore state an output before converting."; refreshAutomataPanel(true); return; }
  if (machineType === "mealy" && model.edges.some(function (edge) { var p = automataTransitionParts(edge.symbol, machineType); return !p.symbol || !p.output; })) { automataStatusMessage = "Give every Mealy arrow an input/output label before converting."; refreshAutomataPanel(true); return; }
  model = automataAcceptorFromModel(model, machineType, alphabet);
  model = automataMinimizeDfa(model, alphabet);
  if (!model.nodes.length || model.starts.length !== 1) {
    automataStatusMessage = "A regular expression needs at least one state and exactly one start arrow.";
    refreshAutomataPanel(true); return;
  }
  if (model.nodes.length > 48) {
    automataStatusMessage = "Regex conversion is limited to 48 FSM states to keep the expression manageable.";
    refreshAutomataPanel(true); return;
  }
  if (model.edges.some(function (e) { return !e.symbol || e.from == null || e.to == null; })) {
    automataStatusMessage = "Add a symbol to every arrow before converting the grammar to a regex.";
    refreshAutomataPanel(true); return;
  }
  if (model.edges.some(function (e) { return !automataEpsilon(e.symbol, e.labelMode) && e.symbol.length !== 1; })) {
    automataStatusMessage = "Regex conversion currently requires each input symbol to be one character.";
    refreshAutomataPanel(true); return;
  }
  var n = model.nodes.length, start = n, accept = n + 1, R = Array.from({ length: n + 2 }, function () { return Array.from({ length: n + 2 }, automataRegexEmpty); });
  R[start][model.starts[0]] = automataRegexEps();
  model.accepts.forEach(function (q) { R[q][accept] = automataRegexEps(); });
  model.edges.forEach(function (e) {
    var label = automataEpsilon(e.symbol, e.labelMode) ? automataRegexEps() : automataRegexLit(e.symbol);
    R[e.from][e.to] = automataRegexAlt(R[e.from][e.to], label);
  });
  var alive = Array.from({ length: n + 2 }, function (_, i) { return i; });
  for (var q = 0; q < n; q++) {
    var loop = automataRegexStar(R[q][q]);
    alive.forEach(function (i) {
      if (i === q || R[i][q].k === "empty") return;
      alive.forEach(function (j) {
        if (j === q || R[q][j].k === "empty") return;
        R[i][j] = automataRegexAlt(R[i][j], automataRegexCat(automataRegexCat(R[i][q], loop), R[q][j]));
      });
    });
    alive.forEach(function (i) { R[i][q] = automataRegexEmpty(); R[q][i] = automataRegexEmpty(); });
    alive = alive.filter(function (i) { return i !== q; });
  }
  var emptyLanguage = R[start][accept].k === "empty";
  var expression = automataRegexRender(R[start][accept], syntax);
  if (expression.length > 20000) {
    automataStatusMessage = "The equivalent regex exceeded 20,000 characters; simplify the FSM and try again.";
    refreshAutomataPanel(true); return;
  }
  var labelMap = {
    theory: "Formal theory regex: ",
    pyfoma: "PyFoma-style regex: ",
    lean4: "Lean 4 Regex (RegexNFA.Regex): ",
    python: "Pyformlang PythonRegex-style regex: ",
  };
  output.textContent = emptyLanguage && syntax !== "lean4"
    ? "Empty language (notation only, not an input regex): ∅"
    : (labelMap[syntax] || labelMap.python) + expression;
  output.hidden = false;
  if (syntax !== "lean4" && !emptyLanguage) {
    captionLanguageText = expression;
    var langInput = document.getElementById("caption-language-text");
    if (langInput) langInput.value = expression;
  }
  automataStatusMessage = "Converted the equivalent right-linear grammar to a regular expression by state elimination.";
  if (emptyLanguage && syntax !== "lean4") {
    automataStatusMessage = "The language is empty. ∅ is mathematical notation, not a compatible input regex for this syntax.";
  }
  refreshAutomataPanel(true);
}

function wireAutomataUI() {
  var mode = document.getElementById("automata-type"), alpha = document.getElementById("automata-alphabet");
  var validate = document.getElementById("automata-validate"), lean = document.getElementById("automata-lean"), convert = document.getElementById("automata-convert");
  var regexButton = document.getElementById("automata-regex-create"), grammarButton = document.getElementById("automata-to-grammar");
  var grammarPyformlangButton = document.getElementById("automata-to-grammar-pyformlang"), grammarPyfomaButton = document.getElementById("automata-to-grammar-pyfoma"), grammarLean4Button = document.getElementById("automata-to-grammar-lean4");
  var pythonRegexButton = document.getElementById("automata-to-regex-python"), pyfomaRegexButton = document.getElementById("automata-to-regex-pyfoma"), theoryRegexButton = document.getElementById("automata-to-regex-theory"), lean4RegexButton = document.getElementById("automata-to-regex-lean4");
  var liveValidation = document.getElementById("automata-live-validation");
  if (typeof wireExtendedMachineUI === "function") wireExtendedMachineUI();
  if (liveValidation && !liveValidation.dataset.wired) {
    liveValidation.dataset.wired = "1";
    try {
      var savedLiveValidation = localStorage.getItem(automataLiveValidationStorageKey);
      if (savedLiveValidation !== null) liveValidation.checked = savedLiveValidation !== "0";
    } catch (e) {}
    liveValidation.addEventListener("change", function () {
      automataManualValidationVisible = false;
      try { localStorage.setItem(automataLiveValidationStorageKey, liveValidation.checked ? "1" : "0"); } catch (e) {}
      refreshAutomataPanel(true);
    });
  }
  if (!mode || mode.dataset.wired) return;
  mode.dataset.wired = "1";
  function saveSettings(event) {
    var id = Workspace.getActiveId();
    try { localStorage.setItem("fsm-automata-type-" + id, mode.value); localStorage.setItem("fsm-automata-alphabet-" + id, alpha.value); } catch (e) { }
    automataStatusMessage = "";
    refreshAutomataPanel(true);
    if (typeof refreshNamesPanel === "function") refreshNamesPanel();
    if (event.type === "input") commitHistoryDebounced();
    else commitHistory();
  }
  mode.addEventListener("change", saveSettings);
  alpha.addEventListener("input", saveSettings);
  var pyfomaWeightSetting = document.getElementById("pyfoma-include-weights");
  if (pyfomaWeightSetting && !pyfomaWeightSetting.dataset.wired) {
    pyfomaWeightSetting.dataset.wired = "1";
    pyfomaWeightSetting.addEventListener("change", function () {
      draw();
      commitHistory();
    });
  }
  validate.addEventListener("click", function () {
    automataStatusMessage = "";
    refreshAutomataPanel(true, !automataLiveValidationEnabled());
  });
  lean.addEventListener("click", function () {
    if (automataLeanCheckInFlight) return;
    var model = automataBuildModel(), type = mode.value, leanAlphabet = automataAlphabet(model);
    var report = automataAnalyze(model, type, leanAlphabet);
    var leanModel = model, leanType = type, signature = automataPanelSignature, workspaceId = automataPanelWorkspaceId;
    if (type === "mealy" || type === "moore") {
      if (model.starts.length !== 1) {
        automataStatusMessage = "The Lean check needs exactly one start arrow for this machine.";
        refreshAutomataPanel(true);
        return;
      }
      leanModel = {
        nodes: model.nodes.map(function (node) { return { id: node.id, name: node.name, output: node.output, finalWeight: node.finalWeight }; }),
        starts: model.starts.slice(),
        accepts: model.nodes.filter(function (node) { return automataNodeIsFinalInModel(node, type, model); }).map(function (node) { return node.id; }),
        edges: model.edges.map(function (edge) {
          var parts = automataTransitionParts(edge.symbol, type);
          return { from: edge.from, to: edge.to, symbol: parts.symbol, output: parts.output, weight: edge.weight };
        }),
      };
      leanType = type;
    }
    var editorErrorCount = report.errors.length;
    automataStatusMessage = editorErrorCount
      ? "Checking with Lean independently of editor validation…"
      : "Checking this graph with PyPantograph…";
    automataLeanCheckInFlight = true;
    refreshAutomataPanel(true);
    fetch("/api/lean/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ automaton: leanModel, alphabet: leanAlphabet, type: leanType, includeWeights: ["nfa", "dfa", "moore", "mealy"].indexOf(type) >= 0 }) })
      .then(function (response) { return response.json().then(function (body) { if (!response.ok) throw new Error(body.error || "Lean check failed"); return body; }); })
      .then(function (body) {
        var message;
        if (signature !== automataPanelSignature || workspaceId !== automataPanelWorkspaceId) {
          automataStatusMessage = "The machine changed while Lean was checking; run the check again.";
          refreshAutomataPanel(true);
          return;
        }
        if (body.lean && body.lean.ok) message = type === "unambiguous-nfa"
          ? "Python checked unambiguity; Lean verified encoded graph structure and input symbols. The unambiguity check, translation, and simulation are not proved."
          : type === "markov" || type === "hmm"
          ? "Lean verified encoded graph structure and exact decimal probability ranges and normalization within 1e-9. Python parses the labels; simulation is not proved."
          : type === "gnfa"
            ? "Lean verified encoded graph structure and regex symbol membership. Python checks regex syntax; parsing and simulation are not proved."
            : type === "dfa" || type === "nfa"
              ? "Lean verified encoded graph structure, weight count, and positive denominator. Python parses weights; translation and weighted simulation are not proved."
              : type === "moore"
          ? "Lean verified the Moore machine's outputs, complete deterministic transitions, weight count and positive denominator. Python parses weights; translation is not proved."
          : type === "mealy"
            ? "Lean verified the Mealy machine's outputs, complete deterministic transitions, weight count and positive denominator. Python parses weights; translation is not proved."
            : "Lean verified the encoded machine's structural invariants; simulation is not proved.";
        else {
          message = (body.lean && body.lean.message) || "PyPantograph could not verify this graph.";
          if ((type === "markov" || type === "hmm") && message.indexOf("Lean rejected") === 0) {
            message += " Lean checks exact decimal sums; browser floating-point sums can differ at the tolerance boundary.";
          }
        }
        automataStatusMessage = editorErrorCount
          ? message + " Editor validation still reports " + editorErrorCount + " error(s); see the validation details above."
          : message;
        refreshAutomataPanel(true);
      })
      .catch(function (error) {
        automataStatusMessage = signature !== automataPanelSignature || workspaceId !== automataPanelWorkspaceId
          ? "The machine changed while Lean was checking; run the check again."
          : "Lean check unavailable: " + error.message;
        refreshAutomataPanel(true);
      })
      .finally(function () { automataLeanCheckInFlight = false; refreshAutomataPanel(true); });
  });
  convert.addEventListener("click", function () {
    try { automataConvertMachine(); }
    catch (error) { automataStatusMessage = error.message; refreshAutomataPanel(true); }
  });
  ensureRegexSyntaxSelect();
  regexButton.addEventListener("click", automataGenerateRegex);
  grammarButton.addEventListener("click", function () { automataShowRegularGrammar("plain"); });
  if (grammarPyformlangButton) grammarPyformlangButton.addEventListener("click", function () { automataShowRegularGrammar("pyformlang"); });
  if (grammarPyfomaButton) grammarPyfomaButton.addEventListener("click", function () { automataShowRegularGrammar("pyfoma"); });
  if (grammarLean4Button) grammarLean4Button.addEventListener("click", function () { automataShowRegularGrammar("lean4"); });
  pythonRegexButton.addEventListener("click", function () { automataShowRegex("python"); });
  if (pyfomaRegexButton) pyfomaRegexButton.addEventListener("click", function () { automataShowRegex("pyfoma"); });
  theoryRegexButton.addEventListener("click", function () { automataShowRegex("theory"); });
  if (lean4RegexButton) lean4RegexButton.addEventListener("click", function () { automataShowRegex("lean4"); });
  if (typeof wireAutomataSimulationUI === "function") wireAutomataSimulationUI();
  refreshAutomataPanel(true);
}
