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

function automataSimulationIsEpsilon(symbol) {
  if (typeof automataEpsilon === "function") return automataEpsilon(symbol);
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
      if (edge.from !== state || !automataSimulationIsEpsilon(edge.symbol) || reached.has(edge.to)) return;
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

var automataSimulationSession = null;
var automataSimulationNotice = "";
var automataSimulationActiveStateIds = new Set();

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
  if (!supported) {
    automataSimulationSession = null;
    automataSimulationNotice = "Simulation is available for NFA and DFA machines only.";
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
  if (!reset || reset.dataset.wired) return;
  reset.dataset.wired = "1";
  reset.addEventListener("click", automataSimulationStart);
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
