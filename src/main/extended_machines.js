function automataIsExtendedType(type) {
  return ["partial-dfa", "unambiguous-nfa", "acyclic-dfa", "reversible-dfa", "gnfa", "2dfa", "2nfa", "afa", "nfst", "nmealy", "nmoore", "buchi", "cobuchi", "parity", "rabin", "streett", "markov", "hmm"].indexOf(type) >= 0;
}

function automataProbability(value, description) {
  var text = String(value == null ? "" : value).trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text)) {
    throw new Error(description + " must be a probability between 0 and 1.");
  }
  var number = Number(text);
  if (!isFinite(number) || number < 0 || number > 1) {
    throw new Error(description + " must be a probability between 0 and 1.");
  }
  return number;
}

function automataParseProbabilisticModel(model, type) {
  var names = new Set(), initials = [], emissions = [], symbols = new Set();
  if (!model.nodes.length) throw new Error("Add at least one state.");
  model.nodes.forEach(function (node, id) {
    var parts = String(node.name || "").split("/");
    if (parts.length !== (type === "hmm" ? 3 : 2) || !parts[0].trim()) {
      throw new Error(type === "hmm"
        ? "Each state must use name/initial-probability/symbol:probability|symbol:probability."
        : "Each state must use name/initial-probability.");
    }
    var name = parts[0].trim();
    if (name.indexOf(",") >= 0) throw new Error("State names cannot contain commas.");
    if (names.has(name)) throw new Error("State names must be unique for probability calculations.");
    names.add(name);
    initials.push(automataProbability(parts[1], "Initial probability for " + name));
    var emission = new Map();
    if (type === "hmm") {
      parts[2].split("|").forEach(function (entry) {
        var index = entry.lastIndexOf(":"), symbol = entry.slice(0, index).trim();
        if (index < 1 || !symbol || /[,/:|]/.test(symbol) || emission.has(symbol)) throw new Error("Each emission needs a unique symbol:probability without commas, slashes, colons, or pipes for " + name + ".");
        var probability = automataProbability(entry.slice(index + 1), "Emission probability for " + name);
        emission.set(symbol, probability);
        symbols.add(symbol);
      });
      var emissionSum = Array.from(emission.values()).reduce(function (a, b) { return a + b; }, 0);
      if (Math.abs(emissionSum - 1) > 1e-9) throw new Error("Emission probabilities for " + name + " must sum to 1.");
    }
    emissions.push(emission);
  });
  if (Math.abs(initials.reduce(function (a, b) { return a + b; }, 0) - 1) > 1e-9) {
    throw new Error("Initial probabilities must sum to 1.");
  }
  var rows = Array.from({ length: model.nodes.length }, function () { return new Map(); });
  model.edges.forEach(function (edge) {
    if (!Number.isInteger(edge.from) || !Number.isInteger(edge.to) || !rows[edge.from] || !rows[edge.to]) {
      throw new Error("A probability transition has an invalid endpoint.");
    }
    var probability = automataProbability(edge.symbol, "Transition probability");
    rows[edge.from].set(edge.to, (rows[edge.from].get(edge.to) || 0) + probability);
  });
  var stateNames = Array.from(names);
  rows.forEach(function (row, id) {
    var sum = Array.from(row.values()).reduce(function (a, b) { return a + b; }, 0);
    if (Math.abs(sum - 1) > 1e-9) throw new Error("Outgoing transition probabilities for " + stateNames[id] + " must sum to 1.");
  });
  return { names: stateNames, initials: initials, emissions: emissions, rows: rows, symbols: Array.from(symbols) };
}

function automataProbabilitySequence(machine, type, tokens) {
  if (!Array.isArray(tokens) || tokens.length > 10000) throw new Error("Enter at most 10,000 sequence symbols.");
  if (type === "markov") {
    if (!tokens.length) throw new Error("Enter at least one state name.");
    var ids = tokens.map(function (name) {
      var id = machine.names.indexOf(name);
      if (id < 0) throw new Error("Unknown state: " + name);
      return id;
    });
    var probability = machine.initials[ids[0]];
    for (var i = 1; i < ids.length; i++) probability *= machine.rows[ids[i - 1]].get(ids[i]) || 0;
    return probability;
  }
  if (!tokens.length) return 1;
  tokens.forEach(function (symbol) {
    if (machine.symbols.indexOf(symbol) < 0) throw new Error("Unknown observation: " + symbol);
  });
  var active = machine.initials.map(function (p, state) { return p * (machine.emissions[state].get(tokens[0]) || 0); });
  for (var t = 1; t < tokens.length; t++) {
    var next = new Array(machine.names.length).fill(0);
    active.forEach(function (p, from) {
      machine.rows[from].forEach(function (transition, to) {
        next[to] += p * transition * (machine.emissions[to].get(tokens[t]) || 0);
      });
    });
    active = next;
  }
  return active.reduce(function (a, b) { return a + b; }, 0);
}

function automataSimulateNfst(model, tokens, limit, type) {
  type = type || "nfst";
  if (["nfst", "nmealy", "nmoore"].indexOf(type) < 0) throw new Error("Unsupported transducer type.");
  if (!Number.isInteger(limit) || limit < 1 || limit > 10000) throw new Error("The NFST configuration limit must be between 1 and 10,000.");
  var accepting = new Set(model.accepts), queue = [], seen = new Set(), outputs = new Map(), truncated = false;
  var edges = Array.from({ length: model.nodes.length }, function () { return []; });
  model.edges.forEach(function (edge) { edges[edge.from].push(edge); });
  function add(state, position, output) {
    var key = JSON.stringify([state, position, output]);
    if (seen.has(key)) return;
    if (queue.length >= limit) { truncated = true; return; }
    seen.add(key);
    queue.push({ state: state, position: position, output: output });
  }
  model.starts.forEach(function (state) {
    add(state, 0, type === "nmoore" ? [model.nodes[state].output] : []);
  });
  for (var i = 0; i < queue.length; i++) {
    var current = queue[i];
    if (current.position === tokens.length && (type !== "nfst" || accepting.has(current.state))) {
      outputs.set(JSON.stringify(current.output), current.output);
    }
    edges[current.state].forEach(function (edge) {
      var parts = automataTransitionParts(edge.symbol, type);
      var epsilonInput = type === "nfst" && automataEpsilon(parts.symbol, edge.labelMode);
      if (!epsilonInput && (current.position >= tokens.length || tokens[current.position] !== parts.symbol)) return;
      var outputSymbol = type === "nmoore" ? model.nodes[edge.to].output : parts.output;
      var output = type === "nfst" && automataEpsilon(outputSymbol, edge.labelMode)
        ? current.output : current.output.concat([outputSymbol]);
      if (output.length > 128) { truncated = true; return; }
      add(edge.to, current.position + (epsilonInput ? 0 : 1), output);
    });
  }
  return { outputs: Array.from(outputs.values()), truncated: truncated, configurations: queue.length };
}

function automataAnalyzeExtended(model, type, alphabet) {
  if (automataRestrictedType(type)) return automataAnalyzeRestricted(model, type, alphabet);
  if (["gnfa", "2dfa", "2nfa", "afa"].indexOf(type) >= 0) return automataAnalyzeFiniteVariant(model, type, alphabet);
  var errors = [], warnings = [];
  if ((model.labelIssues || []).length) errors.push("Fix the highlighted label syntax errors in States & arrows.");
  if (!model.nodes.length) errors.push("Add at least one state.");
  if (type === "markov" || type === "hmm") {
    if (model.nodes.length) {
      try { automataParseProbabilisticModel(model, type); }
      catch (error) { errors.push(error.message); }
    }
  } else {
    if (!model.starts.length) errors.push("Add at least one start arrow.");
    if ((type === "nfst" || type === "buchi" || type === "cobuchi") && !model.accepts.length) warnings.push("No accepting states: no input is accepted.");
    if (automataIsOmegaType(type)) {
      try { automataParseOmegaAcceptance(model, type); }
      catch (error) { errors.push(error.message); }
    }
    if (type === "nmoore" && model.nodes.some(function (node) { return !node.output; })) {
      errors.push("Each Moore state needs an output in its label, such as q0/x.");
    }
    model.edges.forEach(function (edge) {
      if (!Number.isInteger(edge.from) || !Number.isInteger(edge.to) || !model.nodes[edge.from] || !model.nodes[edge.to]) {
        errors.push("A transition has an invalid endpoint.");
        return;
      }
      var parts = automataTransitionParts(edge.symbol, type);
      if (!parts.symbol || ((type === "nfst" || type === "nmealy") && !parts.output)) errors.push(type === "nfst" ? "Each transition needs input/output; use ε for an empty tape." : type === "nmealy" ? "Each Mealy transition needs input/output." : "Each transition needs an input symbol.");
      else if (type !== "nfst" && automataEpsilon(parts.symbol, edge.labelMode)) errors.push(automataIsOmegaType(type) ? "Infinite-word transitions cannot use ε in this mode." : "Nondeterministic Moore/Mealy transitions cannot use ε as input.");
      else if (!automataEpsilon(parts.symbol, edge.labelMode) && alphabet.indexOf(parts.symbol) < 0) errors.push("Transition symbol outside the selected alphabet: " + parts.symbol + ".");
    });
  }
  return { errors: errors, warnings: warnings, valid: !errors.length };
}

function automataRefreshExtendedPanel(type, changed) {
  var panel = document.getElementById("extended-machine-panel");
  if (!panel) return;
  panel.hidden = !automataIsExtendedType(type);
  if (panel.hidden) return;
  var descriptions = {
    "partial-dfa": "One start arrow; each state has at most one transition per input symbol. Missing transitions reject. ε is not allowed.",
    "unambiguous-nfa": "One start arrow; ε transitions are allowed. Every accepted word must have at most one accepting run. Identical transitions are treated as one transition. Validation is limited to 128 states, 2,048 distinct transitions, and 5,000,000 checks.",
    "acyclic-dfa": "One start arrow; transitions are deterministic and the entire graph, including unreachable states, must be acyclic. Missing transitions reject; ε is not allowed.",
    "reversible-dfa": "One start arrow; transitions are deterministic and, for each symbol, at most one state may transition to any given target. Missing transitions reject; ε is not allowed.",
    gnfa: "Use Unicode labels for regex transitions: | is union, juxtaposition is concatenation, * is repetition, parentheses group, ε is the empty word, and ∅ is the empty language. Each literal is one Unicode character. Escape operators with backslash and disable line-break interpretation when needed. Commas and whitespace cannot be literal input symbols. Mark accepting states and add one start arrow. PyFoma weights are ignored.",
    "2dfa": "Use Unicode labels symbol/direction, for example ⊢/R, a/L, or ⊣/S. Directions L, R, S move left, right, or stay. The head begins on ⊢; ⊢ and ⊣ are reserved endmarkers. Entering an accepting state accepts immediately. Moves off the tape and nonaccepting loops reject. At most one transition per state and symbol; PyFoma weights are ignored.",
    "2nfa": "Use Unicode labels symbol/direction, for example ⊢/R, a/L, or ⊣/S. Directions L, R, S move left, right, or stay. The head begins on ⊢; ⊢ and ⊣ are reserved endmarkers. An input is accepted if any run reaches an accepting state. Moves off the tape and nonaccepting loops reject. Multiple transitions are allowed; PyFoma weights are ignored.",
    afa: "Use Unicode state labels name/exists or name/forall (also ∃ or ∀). Each arrow consumes one input symbol. An existential state accepts if any successor accepts; a universal state requires all successors to accept. No transition means rejection. After the input is consumed, double-ring states accept. One start arrow; ε transitions and PyFoma weights are unsupported.",
    nfst: "Mark accepting states and add start arrows. Label transitions input/output, one atomic symbol per tape; use ε for an empty tape. Epsilon spellings are reserved. Multiple transitions are allowed. PyFoma weights are ignored. Simulation explores at most 10,000 configurations and outputs of at most 128 symbols, and reports truncation.",
    nmealy: "Add start arrows and label transitions input/output. Multiple transitions per input are allowed; ε input is not supported. Every reached state is a valid stopping point; accepting markers and PyFoma weights are ignored. Outputs begin on the first transition. Simulation explores at most 10,000 configurations and outputs of at most 128 symbols, and reports truncation.",
    nmoore: "Add start arrows and label states name/output; transitions carry input symbols. Multiple transitions per input are allowed; ε input is not supported. Every reached state is a valid stopping point; accepting markers and PyFoma weights are ignored. Each run emits its start state's output first. Simulation explores at most 10,000 configurations and outputs of at most 128 symbols, and reports truncation.",
    buchi: "Mark accepting states and add start arrows. Transitions consume input symbols; ε is not supported. PyFoma weights are ignored. An infinite word is entered as a finite prefix followed by a nonempty repeating loop.",
    cobuchi: "Mark the good states with double rings. A run accepts if it visits states outside this set only finitely often. Add start arrows; transitions consume symbols and cannot use ε.",
    parity: "Use Unicode labels name/priority, for example q0/2. Priorities are integers from 0 to 31. A run accepts if the smallest priority occurring infinitely often is even. Double-ring markers are ignored.",
    rabin: "Use Unicode state labels name/E1|F2 (membership in E₁ and F₂) or name/- for no memberships. IDs range from 1 to 32. A run accepts if some pair has finitely many E visits and infinitely many F visits. Double-ring markers are ignored.",
    streett: "Use Unicode state labels name/E1|F2 (membership in E₁ and F₂) or name/- for no memberships. IDs range from 1 to 32. A run accepts if, for every pair, infinitely many E visits imply infinitely many F visits. Double-ring markers are ignored.",
    markov: "Use Unicode label mode. Label each state name/initial-probability (for example A/0.6) and each arrow with its transition probability. Initial probabilities and outgoing probabilities for each state must sum to 1. Start arrows, accepting markers, and PyFoma weights are ignored. Enter a comma-separated state path.",
    hmm: "Use Unicode label mode. Label each state name/initial-probability/symbol:probability|symbol:probability (for example A/0.6/x:0.5|y:0.5) and each arrow with its transition probability. Initial, outgoing, and per-state emission probabilities must each sum to 1. Start arrows, accepting markers, and PyFoma weights are ignored.",
  };
  document.getElementById("extended-machine-heading").textContent = {
    "partial-dfa": "Simulate partial DFA", "unambiguous-nfa": "Simulate unambiguous NFA",
    "acyclic-dfa": "Simulate acyclic DFA", "reversible-dfa": "Simulate reversible DFA",
    gnfa: "Simulate generalized NFA", "2dfa": "Simulate two-way DFA",
    "2nfa": "Simulate two-way NFA", afa: "Simulate alternating automaton",
    nfst: "Simulate nondeterministic FST", nmealy: "Simulate nondeterministic Mealy machine",
    nmoore: "Simulate nondeterministic Moore machine", buchi: "Check Büchi infinite word",
    cobuchi: "Check co-Büchi infinite word", parity: "Check parity infinite word",
    rabin: "Check Rabin infinite word", streett: "Check Streett infinite word",
    markov: "Markov state-path probability", hmm: "HMM observation probability",
  }[type];
  document.getElementById("extended-machine-help").textContent = descriptions[type] +
    " Machine conversions and machine-format exports are unavailable. Workspace, LaTeX, Typst, and Pandoc exports retain the editable snapshot; images do not.";
  document.getElementById("extended-machine-loop-label").hidden = !automataIsOmegaType(type);
  document.getElementById("extended-machine-input-label").firstChild.nodeValue =
    automataIsOmegaType(type) ? "Finite prefix " : type === "markov" ? "State path (comma-separated) " : type === "hmm" ? "Observations " : "Input ";
  document.getElementById("extended-machine-input").placeholder =
    type === "markov" ? "A,B,A" : type === "hmm" ? "xy or x,y" : automataIsOmegaType(type) ? "Optional prefix" : "Input symbols";
  if (changed) document.getElementById("extended-machine-result").textContent = "";
}

function automataRunExtendedMachine() {
  var type = automataSelectedType(), model = automataBuildModel(), alphabet = automataAlphabet(model);
  var result = document.getElementById("extended-machine-result");
  if (!automataIsExtendedType(type)) { result.textContent = "Select an extended machine type first."; return; }
  var report = automataAnalyzeExtended(model, type, alphabet);
  if (!report.valid) { result.textContent = "Cannot evaluate: " + report.errors.join(" "); return; }
  var input = document.getElementById("extended-machine-input").value;
  try {
    if (input.length > 10000) throw new Error("Input is limited to 10,000 characters.");
    if (automataRestrictedType(type)) {
      model.alphabet = alphabet;
      result.textContent = automataSimulateNfa(model, input).accepted ? "Accepted." : "Rejected.";
    } else if (["gnfa", "2dfa", "2nfa", "afa"].indexOf(type) >= 0) {
      var word = automataSimulationTokenize(input, alphabet);
      var accepted = type === "gnfa" ? automataSimulateGnfa(model, alphabet, word)
        : type === "afa" ? automataSimulateAlternating(model, word)
          : automataSimulateTwoWay(model, word, type);
      result.textContent = accepted ? "Accepted." : "Rejected.";
    } else if (type === "nfst" || type === "nmealy" || type === "nmoore") {
      var tokens = automataSimulationTokenize(input, alphabet);
      var simulation = automataSimulateNfst(model, tokens, 10000, type);
      result.textContent = (simulation.outputs.length
        ? "Outputs (symbol lists): " + simulation.outputs.slice(0, 100).map(function (output) { return JSON.stringify(output); }).join(", ") +
          (simulation.outputs.length > 100 ? " (showing the first 100)" : "")
        : simulation.truncated ? "No output found within the limits." : "No output for this input.") +
        (simulation.truncated ? " Results are truncated and may be incomplete." : " All reachable configurations were explored.");
    } else if (automataIsOmegaType(type)) {
      var prefix = automataSimulationTokenize(input, alphabet);
      var loopInput = document.getElementById("extended-machine-loop").value;
      if (loopInput.length > 10000) throw new Error("The repeating loop is limited to 10,000 characters.");
      var loop = automataSimulationTokenize(loopInput, alphabet);
      result.textContent = automataOmegaAcceptsLasso(model, prefix, loop, type)
        ? "Accepted: some infinite run satisfies the acceptance condition."
        : "Rejected: no infinite run satisfies the acceptance condition.";
    } else {
      var machine = automataParseProbabilisticModel(model, type);
      var sequence = type === "markov"
        ? (input.trim() ? input.split(",").map(function (token) { return token.trim(); }) : [])
        : automataSimulationTokenize(input, machine.symbols);
      if (sequence.some(function (token) { return !token; })) throw new Error("Sequence entries cannot be empty.");
      result.textContent = "Probability: " + automataProbabilitySequence(machine, type, sequence) +
        " (floating-point arithmetic; very small values may underflow).";
    }
  } catch (error) { result.textContent = "Cannot evaluate: " + error.message; }
}

function wireExtendedMachineUI() {
  var run = document.getElementById("extended-machine-run");
  if (!run || run.dataset.wired) return;
  run.dataset.wired = "1";
  run.addEventListener("click", automataRunExtendedMachine);
  ["extended-machine-input", "extended-machine-loop"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", function () {
      document.getElementById("extended-machine-result").textContent = "";
    });
  });
}
