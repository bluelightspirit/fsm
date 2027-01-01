function ExportAsPyFoma() {
  function pythonString(value) {
    return JSON.stringify(String(value == null ? "" : value));
  }

  function weightLiteral(value, context) {
    var text = value == null ? "0" : String(value).trim();
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(text) || !isFinite(Number(text))) {
      throw new Error(context + " must be a finite numeric weight.");
    }
    return text;
  }

  function pyFomaSymbol(symbol) {
    if (symbol === "\\.") throw new Error("PyFoma reserves backslash-dot for a literal dot; it cannot represent backslash-dot as a separate symbol.");
    if (/^\[\[(?:\$[\p{L}\p{N}_]+[?!=]?=(?:\$?[\p{L}\p{N}_]+|\{\})|\$[\p{L}\p{N}_]+=|!?\$[\p{L}\p{N}_]+)\]\]$/u.test(symbol)) {
      throw new Error("PyFoma interprets " + symbol + " as a flag diacritic, not an ordinary machine symbol.");
    }
    return symbol === "." ? "\\." : symbol;
  }

  this.toPyFoma = function (model, type, includeWeights, json) {
    if (["nfa", "dfa", "moore", "mealy"].indexOf(type) < 0) {
      throw new Error("PyFoma export supports NFA, DFA, Moore, and Mealy machines.");
    }
    if (!model || !model.nodes.length || !model.starts.length) {
      throw new Error("PyFoma export needs at least one state and one start state.");
    }
    if (type !== "nfa" && model.starts.length !== 1) {
      throw new Error("PyFoma export needs exactly one start state for this machine type.");
    }

    var states = [], stateIds = new Map(), transitions = [], initial, finalIds = [], alphabet = [];
    function addState(key, accepting, finalWeight) {
      if (stateIds.has(key)) return stateIds.get(key);
      var id = states.length;
      stateIds.set(key, id);
      states.push(true);
      if (accepting) finalIds.push({ id: id, weight: finalWeight });
      return id;
    }
    function addAlphabetSymbol(symbol) {
      if (symbol && alphabet.indexOf(symbol) < 0) alphabet.push(symbol);
    }

    if (type === "nfa" || type === "dfa") {
      var startOrder = model.starts.slice();
      var stateOrder = startOrder.concat(model.nodes.map(function (_, id) { return id; }).filter(function (id) {
        return startOrder.indexOf(id) < 0;
      }));
      stateOrder.forEach(function (nodeId) {
        addState("state:" + nodeId, model.accepts.indexOf(nodeId) >= 0, model.nodes[nodeId].finalWeight);
      });
      initial = stateIds.get("state:" + model.starts[0]);
      model.edges.forEach(function (edge) {
        var symbol = automataTransitionParts(edge.symbol, type).symbol;
        if (type === "nfa" && automataEpsilon(symbol, edge.labelMode)) symbol = "";
        transitions.push({ from: stateIds.get("state:" + edge.from), to: stateIds.get("state:" + edge.to), input: symbol, weight: edge.weight });
      });
    } else if (type === "moore") {
      var rootId = addState("root", false);
      initial = rootId;
      var mooreIds = new Map();
      var mooreOrder = [model.starts[0]].concat(model.nodes.map(function (_, id) { return id; }).filter(function (id) {
        return id !== model.starts[0];
      }));
      mooreOrder.forEach(function (nodeId) {
        var node = model.nodes[nodeId];
        mooreIds.set(nodeId, addState("moore:" + nodeId, true, node.output === "accept" ? node.finalWeight : "0"));
      });
      transitions.push({ from: rootId, to: mooreIds.get(model.starts[0]), input: "", output: model.nodes[model.starts[0]].output, weight: "0" });
      model.edges.forEach(function (edge) {
        var symbol = automataTransitionParts(edge.symbol, type).symbol;
        transitions.push({ from: mooreIds.get(edge.from), to: mooreIds.get(edge.to), input: symbol, output: model.nodes[edge.to].output, weight: edge.weight });
      });
    } else {
      var start = model.starts[0], queue = [];
      function addMealyState(stateId, accepted) {
        var key = "mealy:" + stateId + ":" + (accepted ? "1" : "0");
        var id = addState(key, true, accepted ? model.nodes[stateId].finalWeight : "0");
        var queuedKey = stateId + ":" + (accepted ? "1" : "0");
        if (queue.indexOf(queuedKey) < 0) queue.push(queuedKey);
        return id;
      }
      initial = addMealyState(start, false);
      var cursor = 0;
      while (cursor < queue.length) {
        var parts = queue[cursor++].split(":"), source = Number(parts[0]), sourceAccepting = parts[1] === "1";
        var sourceId = stateIds.get("mealy:" + source + ":" + (sourceAccepting ? "1" : "0"));
        model.edges.forEach(function (edge) {
          if (edge.from !== source) return;
          var transition = automataTransitionParts(edge.symbol, type);
          var targetId = addMealyState(edge.to, transition.output === "accept");
          transitions.push({ from: sourceId, to: targetId, input: transition.symbol, output: transition.output, weight: edge.weight });
        });
      }
    }

    var hasLiteralDot = false;
    transitions.forEach(function (transition) {
      if (transition.input === "." || transition.output === ".") hasLiteralDot = true;
      transition.input = pyFomaSymbol(transition.input);
      if (transition.output != null) transition.output = pyFomaSymbol(transition.output);
      addAlphabetSymbol(transition.input);
      addAlphabetSymbol(transition.output);
    });
    alphabet.sort();

    var lines = [
      "# Generated by FSM Designer. Install PyFoma with: python -m pip install pyfoma",
      "# Label syntax modes, machine type, alphabet, and caption settings are preserved in fsm-data.",
      "# Re-import into FSM Designer via \"Import diagram (.typ / .tex / .py / .lean / .dot)\" (reads fsm-data only; Python is not executed).",
      "# The initial state is states[0]; arcs use PyFoma's one- or two-tape label tuples.",
    ];
    if (json) lines.push("# fsm-data: " + String(json).replace(/[\r\n]+/g, " "));
    if (hasLiteralDot) lines.push("# PyFoma uses the escaped token '\\.' for a literal dot; apply() renders it as '\\.'.");
    if (type === "moore" || type === "mealy") {
      lines.push("# All input/output paths are exported, not only paths ending in an 'accept' output.");
      lines.push("# Final weights apply to 'accept' outputs; other stopping points have zero final weight.");
    }
    lines.push(includeWeights
      ? "# Weighted PyFoma export: transition and final-state weights are included."
      : "# Unweighted PyFoma export: transition weights default to zero; final weights are set to zero.");
    lines.push(
      "from pyfoma import FST, State",
      "",
      "myfst = FST()",
      "states = {i: State() for i in range(" + states.length + ")}",
      "myfst.finalstates = set()",
      "myfst.initialstate = states[" + initial + "]",
    );
    finalIds.forEach(function (finalState) {
      lines.push("states[" + finalState.id + "].finalweight = " +
        (includeWeights ? weightLiteral(finalState.weight, "Final-state") : "0"));
      lines.push("myfst.finalstates.add(states[" + finalState.id + "])");
    });
    transitions.forEach(function (transition) {
      var label = transition.output == null
        ? "(" + pythonString(transition.input) + ",)"
        : "(" + pythonString(transition.input) + ", " + pythonString(transition.output) + ")";
      lines.push("states[" + transition.from + "].add_transition(states[" + transition.to + "], " + label + (includeWeights ? ", " + weightLiteral(transition.weight, "Transition") + ")" : ")"));
    });
    lines.push("myfst.states = set(states.values())");
    lines.push("myfst.alphabet = {" + alphabet.map(pythonString).join(", ") + "}");
    lines.push("");
    return lines.join("\n");
  };
}
