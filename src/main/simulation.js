function automataSimulationTokenize(input, alphabet) {
  var value = String(input == null ? "" : input);
  if (!value.trim()) return [];
  var symbols = (alphabet || []).filter(function (symbol) { return String(symbol).length > 0; });
  var tokens;
  if (/[,\r\n]/.test(value)) {
    tokens = value.split(/[,\r\n]/).map(function (symbol) { return symbol.trim(); });
    if (tokens.some(function (symbol) { return !symbol; })) {
      throw new Error("Separate input symbols with commas; empty symbols are not allowed.");
    }
  } else {
    var ways = new Array(value.length + 1).fill(0);
    var choice = new Array(value.length);
    ways[value.length] = 1;
    for (var position = value.length - 1; position >= 0; position--) {
      symbols.forEach(function (symbol) {
        if (value.slice(position, position + symbol.length) !== symbol) return;
        var following = position + symbol.length;
        if (!ways[following]) return;
        if (!choice[position]) choice[position] = { symbol: symbol, following: following };
        ways[position] = Math.min(2, ways[position] + ways[following]);
      });
    }
    if (!ways[0]) {
      throw new Error("The input cannot be split into alphabet symbols. Use commas for multi-character symbols.");
    }
    if (ways[0] > 1) {
      throw new Error("The input has more than one valid tokenization. Separate symbols with commas.");
    }
    tokens = [];
    for (var index = 0; index < value.length;) {
      var token = choice[index];
      tokens.push(token.symbol);
      index = token.following;
    }
  }
  var invalid = tokens.find(function (symbol) { return symbols.indexOf(symbol) < 0; });
  if (invalid) throw new Error("Input symbol “" + invalid + "” is outside the alphabet.");
  return tokens;
}

function automataSimulationIsEpsilon(symbol, labelMode) {
  if (typeof automataEpsilon === "function") return automataEpsilon(symbol, labelMode);
  return ["ε", "ϵ", "λ", "epsilon", "eps", "\\epsilon", "\\varepsilon"].indexOf(
    String(symbol == null ? "" : symbol).trim().toLowerCase(),
  ) >= 0;
}

function automataSimulationClosure(model, stateIds) {
  var reached = new Set(stateIds || []);
  var queue = Array.from(reached);
  for (var cursor = 0; cursor < queue.length; cursor++) {
    var state = queue[cursor];
    (model.edges || []).forEach(function (edge) {
      if (edge.from !== state || !automataSimulationIsEpsilon(edge.symbol, edge.labelMode) || reached.has(edge.to)) return;
      reached.add(edge.to);
      queue.push(edge.to);
    });
  }
  return Array.from(reached).sort(function (a, b) { return a - b; });
}

function automataSimulateNfa(model, input) {
  if (!model || !Array.isArray(model.nodes) || !Array.isArray(model.edges)) {
    throw new Error("The current machine graph is incomplete.");
  }
  var alphabet = Array.isArray(model.alphabet) ? model.alphabet : [];
  var tokens = automataSimulationTokenize(input, alphabet);
  var accepts = new Set(model.accepts || []);
  var current = automataSimulationClosure(model, model.starts || []);
  var steps = [{
    index: 0,
    symbol: null,
    active: current,
    transitions: [],
  }];
  tokens.forEach(function (symbol, index) {
    var next = new Set();
    var transitions = [];
    (model.edges || []).forEach(function (edge) {
      if (current.indexOf(edge.from) < 0 || edge.symbol !== symbol) return;
      next.add(edge.to);
      transitions.push({ from: edge.from, to: edge.to, symbol: symbol });
    });
    current = automataSimulationClosure(model, Array.from(next));
    steps.push({
      index: index + 1,
      symbol: symbol,
      active: current,
      transitions: transitions,
    });
  });
  return {
    tokens: tokens,
    steps: steps,
    accepted: current.some(function (state) { return accepts.has(state); }),
    stateNames: model.nodes.map(function (node, index) {
      return node && node.name ? node.name : "q" + index;
    }),
  };
}

function automataMinimumWeightedCost(model, input) {
  var tokens = automataSimulationTokenize(input, model.alphabet || []);
  var n = model.nodes.length, queue = [], ids = new Map(), arcs = [], reverse = [], scanWork = 0;
  var weights = model.edges.map(function (edge) { return edge.weight; }).concat(
    model.accepts.map(function (id) { return model.nodes[id].finalWeight; }),
  );
  var parsed = weights.map(function (value) {
    var text = value == null ? "0" : String(value).trim();
    var match = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(text);
    if (!match || !isFinite(Number(text))) throw new Error("Weights must be finite decimal numbers.");
    var fraction = match[3] != null ? match[3] : (match[4] || "");
    var digits = ((match[2] || "0") + fraction).replace(/^0+/, "") || "0";
    if (digits === "0") return { digits: "0", exponent: 0 };
    var exponent = Number(match[5] || 0) - fraction.length;
    if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 1024 || digits.length > 1024) {
      throw new Error("Weights exceed the 1,024-digit decimal precision limit.");
    }
    return { digits: (match[1] === "-" ? "-" : "") + digits, exponent: exponent };
  });
  var nonzero = parsed.filter(function (weight) { return weight.digits !== "0"; });
  var scale = nonzero.length ? nonzero.reduce(function (minimum, weight) {
    return Math.min(minimum, weight.exponent);
  }, nonzero[0].exponent) : 0;
  var integers = parsed.map(function (weight) {
    if (weight.digits === "0") return 0n;
    var zeros = weight.exponent - scale;
    if (zeros + weight.digits.replace("-", "").length > 1024) {
      throw new Error("Weights exceed the 1,024-digit decimal precision limit.");
    }
    return BigInt(weight.digits) * (10n ** BigInt(zeros));
  });
  function decimalText(value) {
    var sign = value < 0n ? "-" : "", digits = (value < 0n ? -value : value).toString();
    if (value === 0n) return "0";
    var exponent = scale;
    while (digits.length > 1 && digits.endsWith("0")) { digits = digits.slice(0, -1); exponent++; }
    var point = digits.length + exponent;
    if (point > 21 || point < -5) {
      return sign + digits.charAt(0) + (digits.length > 1 ? "." + digits.slice(1) : "") + "e" + (point - 1);
    }
    if (point <= 0) return sign + "0." + "0".repeat(-point) + digits;
    if (point >= digits.length) return sign + digits + "0".repeat(point - digits.length);
    return sign + digits.slice(0, point) + "." + digits.slice(point);
  }
  var outgoing = model.nodes.map(function () { return []; });
  model.edges.forEach(function (edge, index) {
    outgoing[edge.from].push({ edge: edge, weight: integers[index] });
  });
  function add(state, position) {
    var key = position * n + state;
    if (ids.has(key)) return ids.get(key);
    if (queue.length >= 100000) throw new Error("Weighted evaluation is limited to 100,000 reachable configurations.");
    var id = queue.length;
    ids.set(key, id);
    queue.push({ state: state, position: position });
    reverse.push([]);
    return id;
  }
  var initial = model.starts.map(function (state) { return add(state, 0); });
  for (var cursor = 0; cursor < queue.length; cursor++) {
    var current = queue[cursor];
    outgoing[current.state].forEach(function (weightedEdge) {
      if (++scanWork > 5000000) throw new Error("Weighted evaluation exceeded 5,000,000 transition checks.");
      var edge = weightedEdge.edge;
      var epsilon = automataSimulationIsEpsilon(edge.symbol, edge.labelMode);
      if (!epsilon && (current.position >= tokens.length || edge.symbol !== tokens[current.position])) return;
      var target = add(edge.to, current.position + (epsilon ? 0 : 1));
      if (arcs.length >= 250000) throw new Error("Weighted evaluation is limited to 250,000 reachable transitions.");
      arcs.push({ from: cursor, to: target, weight: weightedEdge.weight });
      reverse[target].push(cursor);
    });
  }
  var accepting = new Set(model.accepts), useful = new Set(), back = [];
  queue.forEach(function (item, id) {
    if (item.position === tokens.length && accepting.has(item.state)) { useful.add(id); back.push(id); }
  });
  for (var j = 0; j < back.length; j++) {
    reverse[back[j]].forEach(function (id) { if (!useful.has(id)) { useful.add(id); back.push(id); } });
  }
  var relevantArcs = arcs.filter(function (edge) { return useful.has(edge.from) && useful.has(edge.to); });
  var distances = new Array(queue.length).fill(null), work = 0;
  initial.forEach(function (id) { distances[id] = 0n; });
  for (var pass = 0; pass < useful.size; pass++) {
    var changed = false;
    relevantArcs.forEach(function (edge) {
      if (++work > 5000000) throw new Error("Weighted evaluation exceeded 5,000,000 transition checks.");
      if (distances[edge.from] === null) return;
      var candidate = distances[edge.from] + edge.weight;
      if (distances[edge.to] === null || candidate < distances[edge.to]) { distances[edge.to] = candidate; changed = true; }
    });
    if (!changed) break;
    if (pass === useful.size - 1) return { unbounded: true };
  }
  var best = null, finalWeights = new Map();
  model.accepts.forEach(function (id, index) { finalWeights.set(id, integers[model.edges.length + index]); });
  queue.forEach(function (item, id) {
    if (item.position === tokens.length && accepting.has(item.state) && distances[id] !== null) {
      var cost = distances[id] + finalWeights.get(item.state);
      if (best === null || cost < best) best = cost;
    }
  });
  return { unbounded: false, accepted: best !== null, costText: best === null ? null : decimalText(best) };
}

var automataSimulationSession = null;
var automataSimulationNotice = "";
var automataSimulationActiveStateIds = new Set();
var automataWeightedSimulationSignature = "";

function automataSimulationStateNames(ids, result) {
  return ids.map(function (id) {
    return result.stateNames[id] || "q" + id;
  });
}

function automataSimulationRender() {
  var status = document.getElementById("automata-simulation-status");
  var trace = document.getElementById("automata-simulation-trace");
  var previous = document.getElementById("automata-simulation-previous");
  var next = document.getElementById("automata-simulation-next");
  var run = document.getElementById("automata-simulation-run");
  while (trace.firstChild) trace.removeChild(trace.firstChild);

  if (!automataSimulationSession) {
    automataSimulationActiveStateIds.clear();
    status.textContent = automataSimulationNotice || "Start a simulation to see the trace.";
    previous.disabled = true;
    next.disabled = true;
    run.disabled = true;
    return;
  }

  var session = automataSimulationSession;
  var finalIndex = session.result.steps.length - 1;
  var current = session.result.steps[session.step];
  automataSimulationActiveStateIds = new Set(current.active);
  previous.disabled = session.step === 0;
  next.disabled = session.step >= finalIndex;
  run.disabled = session.step >= finalIndex;
  if (session.step === finalIndex) {
    status.textContent = session.result.accepted
      ? (session.result.tokens.length ? "Accepted after all input symbols." : "Accepted the empty input.")
      : (session.result.tokens.length ? "Rejected after all input symbols." : "Rejected the empty input.");
  } else {
    status.textContent = session.step === 0
      ? "Initial ε-closure."
      : "Step " + session.step + " of " + finalIndex + " after " + JSON.stringify(current.symbol) + ".";
  }
  status.textContent += " Active states: " +
    (automataSimulationStateNames(current.active, session.result).join(", ") || "none") + ".";

  session.result.steps.forEach(function (step, index) {
    var item = document.createElement("li");
    var prefix = index === 0 ? "Start (ε-closure)" : "After " + JSON.stringify(step.symbol);
    var activeNames = automataSimulationStateNames(step.active, session.result);
    var transitionText = step.transitions.map(function (transition) {
      var from = session.result.stateNames[transition.from] || "q" + transition.from;
      var to = session.result.stateNames[transition.to] || "q" + transition.to;
      return from + " —" + transition.symbol + "→ " + to;
    });
    item.textContent = prefix + ": " + (activeNames.join(", ") || "no active states") +
      (transitionText.length ? " (" + transitionText.join("; ") + ")" : "");
    if (index === session.step) item.setAttribute("aria-current", "step");
    trace.appendChild(item);
  });
}

function automataRefreshSimulationPanel(model, signature, mode) {
  var input = document.getElementById("automata-simulation-input");
  if (!input) return;
  var supported = mode === "nfa" || mode === "dfa";
  var reset = document.getElementById("automata-simulation-reset");
  input.disabled = !supported;
  reset.disabled = !supported;
  var weighted = document.getElementById("automata-weighted-run");
  var weightedResult = document.getElementById("automata-weighted-result");
  if (weighted) weighted.disabled = !supported;
  if (weightedResult && (!supported || signature !== automataWeightedSimulationSignature)) weightedResult.textContent = "";
  if (!supported) {
    automataSimulationSession = null;
    automataSimulationNotice = "Simulation is available for NFA and DFA machines only.";
  } else if (automataSimulationNotice === "Simulation is available for NFA and DFA machines only.") {
    automataSimulationNotice = "";
  } else if (automataSimulationSession && automataSimulationSession.signature !== signature) {
    automataSimulationSession = null;
    automataSimulationNotice = "The machine changed. Start / reset to simulate the updated graph.";
  }
  automataSimulationRender();
}

function automataSimulationStart() {
  var mode = automataSelectedType();
  if (mode !== "nfa" && mode !== "dfa") {
    automataSimulationNotice = "Simulation is available for NFA and DFA machines only.";
    automataSimulationSession = null;
    automataSimulationRender();
    return;
  }
  var model = automataBuildModel();
  var alphabet = automataAlphabet(model);
  var alphaInput = document.getElementById("automata-alphabet");
  var signature = JSON.stringify({
    nodes: model.nodes,
    starts: model.starts,
    edges: model.edges,
    mode: mode,
    alpha: alphaInput ? alphaInput.value : "",
  });
  model.alphabet = alphabet;
  try {
    automataSimulationSession = {
      result: automataSimulateNfa(model, document.getElementById("automata-simulation-input").value),
      step: 0,
      signature: signature,
    };
    automataSimulationNotice = "";
  } catch (error) {
    automataSimulationSession = null;
    automataSimulationNotice = error.message;
  }
  automataSimulationRender();
  if (typeof draw === "function") draw();
}

function wireAutomataSimulationUI() {
  var reset = document.getElementById("automata-simulation-reset");
  var previous = document.getElementById("automata-simulation-previous");
  var next = document.getElementById("automata-simulation-next");
  var run = document.getElementById("automata-simulation-run");
  var input = document.getElementById("automata-simulation-input");
  var weighted = document.getElementById("automata-weighted-run");
  var weightedResult = document.getElementById("automata-weighted-result");
  if (!reset || reset.dataset.wired) return;
  reset.dataset.wired = "1";
  reset.addEventListener("click", automataSimulationStart);
  if (weighted && weightedResult) {
    input.addEventListener("input", function () { weightedResult.textContent = ""; });
    weighted.addEventListener("click", function () {
      var mode = automataSelectedType(), model = automataBuildModel();
      if (mode !== "nfa" && mode !== "dfa") {
        weightedResult.textContent = "Weighted simulation is available for NFA and DFA machines only.";
        return;
      }
      var alphabet = automataAlphabet(model), report = automataAnalyze(model, mode, alphabet);
      if (!report.valid) { weightedResult.textContent = "Cannot evaluate: " + report.errors.join(" "); return; }
      var weights = automataWeightStatus(model, mode);
      if (!weights.valid) { weightedResult.textContent = "Cannot evaluate: invalid " + weights.invalid.join(", ") + "."; return; }
      model.alphabet = alphabet;
      try {
        if (input.value.length > 10000) throw new Error("Input is limited to 10,000 characters.");
        var result = automataMinimumWeightedCost(model, input.value);
        weightedResult.textContent = result.unbounded ? "Unbounded below: a reachable negative ε-cycle can lead to acceptance."
          : result.accepted ? "Minimum accepting cost: " + result.costText + " (exact decimal arithmetic)."
            : "Rejected: no accepting path.";
        automataWeightedSimulationSignature = automataPanelSignature;
      } catch (error) { weightedResult.textContent = "Cannot evaluate: " + error.message; }
    });
  }
  input.addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
      event.preventDefault();
      automataSimulationStart();
    }
  });
  previous.addEventListener("click", function () {
    if (!automataSimulationSession) return;
    automataSimulationSession.step = Math.max(0, automataSimulationSession.step - 1);
    automataSimulationRender();
    if (typeof draw === "function") draw();
  });
  next.addEventListener("click", function () {
    if (!automataSimulationSession) return;
    automataSimulationSession.step = Math.min(
      automataSimulationSession.result.steps.length - 1,
      automataSimulationSession.step + 1,
    );
    automataSimulationRender();
    if (typeof draw === "function") draw();
  });
  run.addEventListener("click", function () {
    if (!automataSimulationSession) return;
    automataSimulationSession.step = automataSimulationSession.result.steps.length - 1;
    automataSimulationRender();
    if (typeof draw === "function") draw();
  });
  automataSimulationRender();
}
