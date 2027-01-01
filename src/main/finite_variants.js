function automataGnfaSymbols(expression) {
  var chars = Array.from(String(expression || "")), symbols = [];
  for (var i = 0; i < chars.length; i++) {
    var ch = chars[i];
    if (ch === "\\") ch = chars[++i];
    else if ("|()*ε∅".indexOf(ch) >= 0 || /\s/.test(ch)) continue;
    if (ch && ch !== "," && symbols.indexOf(ch) < 0) symbols.push(ch);
  }
  return symbols;
}

function automataRestrictedType(type) {
  return ["partial-dfa", "unambiguous-nfa", "acyclic-dfa", "reversible-dfa"].indexOf(type) >= 0;
}

function automataUniqueAcceptorEdges(model) {
  var unique = new Map();
  model.edges.forEach(function (edge) {
    var symbol = automataEpsilon(edge.symbol, edge.labelMode) ? null : edge.symbol;
    var key = JSON.stringify([edge.from, symbol, edge.to]);
    if (!unique.has(key)) unique.set(key, { from: edge.from, to: edge.to, symbol: symbol });
  });
  return Array.from(unique.values());
}

function automataUnambiguous(model) {
  var n = model.nodes.length, edges = automataUniqueAcceptorEdges(model);
  if (n > 128 || edges.length > 2048) throw new Error("Unambiguity checking is limited to 128 states and 2,048 distinct transitions.");
  var epsilon = Array.from({ length: n }, function () { return []; });
  var ordinary = Array.from({ length: n }, function () { return []; });
  edges.forEach(function (edge) {
    (edge.symbol === null ? epsilon : ordinary)[edge.from].push(edge);
  });
  var work = 0, cache = new Map(), accepts = new Set(model.accepts);
  function tick() {
    if (++work > 5000000) throw new Error("Unambiguity checking exceeded 5,000,000 transition checks.");
  }
  function summary(start) {
    if (cache.has(start)) return cache.get(start);
    var counts = new Array(n).fill(0), queue = [{ state: start, count: 1 }];
    counts[start] = 1;
    for (var i = 0; i < queue.length; i++) {
      var item = queue[i];
      epsilon[item.state].forEach(function (edge) {
        tick();
        var amount = Math.min(2 - counts[edge.to], item.count);
        if (amount > 0) { counts[edge.to] += amount; queue.push({ state: edge.to, count: amount }); }
      });
    }
    var finalCount = 0, transitions = new Map();
    counts.forEach(function (count, state) {
      if (!count) return;
      if (accepts.has(state)) finalCount = Math.min(2, finalCount + count);
      ordinary[state].forEach(function (edge) {
        tick();
        if (!transitions.has(edge.symbol)) transitions.set(edge.symbol, new Map());
        var destinations = transitions.get(edge.symbol);
        destinations.set(edge.to, Math.min(2, (destinations.get(edge.to) || 0) + count));
      });
    });
    var result = { finalCount: finalCount, transitions: transitions };
    cache.set(start, result);
    return result;
  }
  var queue = [{ left: model.starts[0], right: model.starts[0], different: false }];
  var seen = new Set();
  for (var i = 0; i < queue.length; i++) {
    var item = queue[i], key = JSON.stringify([item.left, item.right, item.different]);
    if (seen.has(key)) continue;
    seen.add(key);
    if (seen.size > 100000) throw new Error("Unambiguity checking is limited to 100,000 state pairs.");
    var left = summary(item.left), right = summary(item.right);
    if (left.finalCount && right.finalCount && (item.different || left.finalCount > 1)) return false;
    left.transitions.forEach(function (destinations, symbol) {
      var other = right.transitions.get(symbol);
      if (!other) return;
      destinations.forEach(function (leftCount, a) {
        other.forEach(function (rightCount, b) {
          tick();
          var different = item.different || a !== b || leftCount > 1 || rightCount > 1;
          var first = Math.min(a, b), second = Math.max(a, b);
          var nextKey = JSON.stringify([first, second, different]);
          if (!seen.has(nextKey)) queue.push({ left: first, right: second, different: different });
          if (queue.length > 500000) throw new Error("Unambiguity checking is limited to 500,000 queued state pairs.");
        });
      });
    });
  }
  return true;
}

function automataAnalyzeRestricted(model, type, alphabet) {
  var errors = [], warnings = [], n = model.nodes.length;
  if ((model.labelIssues || []).length) errors.push("Fix the highlighted label syntax errors in States & arrows.");
  if (!n) errors.push("Add at least one state.");
  if (model.starts.length !== 1 || !Number.isInteger(model.starts[0]) || model.starts[0] < 0 || model.starts[0] >= n) {
    errors.push("Add exactly one valid start arrow.");
  }
  if (!model.accepts.length) warnings.push("No accepting states: no input is accepted.");
  var endpointsValid = true, transitionsValid = true;
  model.edges.forEach(function (edge) {
    if (!Number.isInteger(edge.from) || !Number.isInteger(edge.to) || edge.from < 0 || edge.to < 0 || edge.from >= n || edge.to >= n) {
      endpointsValid = false;
      return;
    }
    if (!edge.symbol || (automataEpsilon(edge.symbol, edge.labelMode) && type !== "unambiguous-nfa")) {
      transitionsValid = false;
      errors.push(type === "unambiguous-nfa" ? "Each transition needs a symbol or ε." : "DFA transitions need a non-ε input symbol.");
    } else if (!automataEpsilon(edge.symbol, edge.labelMode) && alphabet.indexOf(edge.symbol) < 0) {
      transitionsValid = false;
      errors.push("Transition symbol outside the selected alphabet: " + edge.symbol + ".");
    }
  });
  if (!endpointsValid) errors.push("A transition has an invalid endpoint.");
  if (!endpointsValid || !transitionsValid) return { errors: errors, warnings: warnings, valid: false };
  var edges = automataUniqueAcceptorEdges(model), outgoing = new Map(), incoming = new Map();
  edges.forEach(function (edge) {
    var out = JSON.stringify([edge.from, edge.symbol]), into = JSON.stringify([edge.to, edge.symbol]);
    if (type !== "unambiguous-nfa" && outgoing.has(out) && outgoing.get(out) !== edge.to) errors.push("DFA transitions must be deterministic.");
    outgoing.set(out, edge.to);
    if (type === "reversible-dfa" && incoming.has(into) && incoming.get(into) !== edge.from) errors.push("Reversible transitions must be injective for each symbol.");
    incoming.set(into, edge.from);
  });
  if (type === "acyclic-dfa") {
    var degree = new Array(n).fill(0), adjacency = Array.from({ length: n }, function () { return []; });
    edges.forEach(function (edge) { degree[edge.to]++; adjacency[edge.from].push(edge.to); });
    var queue = [];
    degree.forEach(function (value, state) { if (!value) queue.push(state); });
    for (var i = 0; i < queue.length; i++) adjacency[queue[i]].forEach(function (to) { if (--degree[to] === 0) queue.push(to); });
    if (queue.length !== n) errors.push("The whole graph must be acyclic, including unreachable states.");
  }
  if (type === "unambiguous-nfa" && !errors.length) {
    try { if (!automataUnambiguous(model)) errors.push("The NFA is ambiguous: an input has at least two accepting runs."); }
    catch (error) { errors.push(error.message); }
  }
  return { errors: errors, warnings: warnings, valid: !errors.length };
}

function automataCompileGnfa(model, alphabet) {
  if (model.nodes.length > 4096) throw new Error("GNFA compilation is limited to 4,096 states.");
  var graph = model.nodes.map(function () { return []; }), edgeCount = 0;
  function state() {
    if (graph.length >= 4096) throw new Error("GNFA compilation is limited to 4,096 states.");
    graph.push([]);
    return graph.length - 1;
  }
  function arc(from, to, symbol) {
    if (++edgeCount > 8192) throw new Error("GNFA compilation is limited to 8,192 transitions.");
    graph[from].push({ to: to, symbol: symbol });
  }
  model.edges.forEach(function (edge) {
    var chars = Array.from(String(edge.symbol || "")), position = 0;
    if (chars.length > 512) throw new Error("Each GNFA expression is limited to 512 characters.");
    function spaces() { while (position < chars.length && /\s/.test(chars[position])) position++; }
    function expression(depth) {
      if (depth > 128) throw new Error("GNFA expression nesting is limited to 128 levels.");
      var left = sequence(depth);
      spaces();
      while (chars[position] === "|") {
        position++;
        var right = sequence(depth), start = state(), end = state();
        arc(start, left.start, null); arc(start, right.start, null);
        arc(left.end, end, null); arc(right.end, end, null);
        left = { start: start, end: end };
        spaces();
      }
      return left;
    }
    function sequence(depth) {
      var left = null;
      spaces();
      while (position < chars.length && chars[position] !== ")" && chars[position] !== "|") {
        var part = atom(depth);
        if (left) { arc(left.end, part.start, null); left.end = part.end; }
        else left = part;
        spaces();
      }
      if (!left) throw new Error("GNFA expressions need an operand; use ε for the empty word.");
      return left;
    }
    function atom(depth) {
      spaces();
      var ch = chars[position++], part;
      if (ch === "(") {
        part = expression(depth + 1);
        spaces();
        if (chars[position++] !== ")") throw new Error("Unclosed GNFA expression parenthesis.");
      } else {
        var escaped = ch === "\\";
        if (escaped) ch = chars[position++];
        if (!ch || ch === "," || /\s/.test(ch) || (ch === "*" && !escaped) || (escaped && (ch === "ε" || ch === "∅"))) {
          throw new Error("Invalid GNFA symbol; commas, whitespace, and literal ε/∅ are unavailable.");
        }
        var start = state(), end = state();
        if (ch === "ε" && !escaped) arc(start, end, null);
        else if (ch !== "∅" || escaped) {
          if (alphabet.indexOf(ch) < 0) throw new Error("GNFA symbol outside the selected alphabet: " + ch + ".");
          arc(start, end, ch);
        }
        part = { start: start, end: end };
      }
      spaces();
      if (chars[position] === "*") {
        position++;
        var starStart = state(), starEnd = state();
        arc(starStart, part.start, null); arc(starStart, starEnd, null);
        arc(part.end, part.start, null); arc(part.end, starEnd, null);
        part = { start: starStart, end: starEnd };
      }
      return part;
    }
    var compiled = expression(0);
    spaces();
    if (position !== chars.length) throw new Error("Unexpected GNFA expression character: " + chars[position] + ".");
    arc(edge.from, compiled.start, null);
    arc(compiled.end, edge.to, null);
  });
  return graph;
}

function automataSimulateGnfa(model, alphabet, tokens) {
  var graph = automataCompileGnfa(model, alphabet), work = 0;
  function visit() {
    if (++work > 5000000) throw new Error("GNFA evaluation exceeded 5,000,000 transition checks.");
  }
  function closure(states) {
    var reached = new Set(states), queue = Array.from(reached);
    for (var i = 0; i < queue.length; i++) {
      graph[queue[i]].forEach(function (edge) {
        visit();
        if (edge.symbol === null && !reached.has(edge.to)) { reached.add(edge.to); queue.push(edge.to); }
      });
    }
    return reached;
  }
  var current = closure(model.starts);
  tokens.forEach(function (symbol) {
    var next = new Set();
    current.forEach(function (id) {
      graph[id].forEach(function (edge) { visit(); if (edge.symbol === symbol) next.add(edge.to); });
    });
    current = closure(next);
  });
  return model.accepts.some(function (id) { return current.has(id); });
}

function automataAnalyzeFiniteVariant(model, type, alphabet) {
  var errors = [], warnings = [];
  if ((model.labelIssues || []).length) errors.push("Fix the highlighted label syntax errors in States & arrows.");
  if (!model.nodes.length) errors.push("Add at least one state.");
  if (model.starts.length !== 1) errors.push("Add exactly one start arrow.");
  if (!model.accepts.length) warnings.push("No accepting states: no input is accepted.");
  if (type === "afa" && model.nodes.some(function (node) {
    return ["exists", "forall", "∃", "∀"].indexOf(node.output) < 0;
  })) errors.push("Label each alternating state name/exists or name/forall (or name/∃ or name/∀).");
  if ((type === "2dfa" || type === "2nfa") && (alphabet.indexOf("⊢") >= 0 || alphabet.indexOf("⊣") >= 0)) {
    errors.push("The endmarkers ⊢ and ⊣ are reserved and cannot be input symbols.");
  }
  var deterministic = new Set(), endpointsValid = true;
  model.edges.forEach(function (edge) {
    if (!Number.isInteger(edge.from) || !Number.isInteger(edge.to) || !model.nodes[edge.from] || !model.nodes[edge.to]) {
      errors.push("A transition has an invalid endpoint.");
      endpointsValid = false;
      return;
    }
    if (type === "gnfa") return;
    var parts = automataTransitionParts(edge.symbol, type);
    if (!parts.symbol || automataEpsilon(parts.symbol, edge.labelMode)) {
      errors.push("Each transition needs a non-ε input symbol.");
      return;
    }
    var marker = parts.symbol === "⊢" || parts.symbol === "⊣";
    if ((type !== "2dfa" && type !== "2nfa") || !marker) {
      if (alphabet.indexOf(parts.symbol) < 0) errors.push("Transition symbol outside the selected alphabet: " + parts.symbol + ".");
    }
    if (type === "2dfa" || type === "2nfa") {
      if (["L", "R", "S"].indexOf(parts.output) < 0) errors.push("Two-way transitions need symbol/L, symbol/R, or symbol/S.");
      var key = JSON.stringify([edge.from, parts.symbol]);
      if (type === "2dfa" && deterministic.has(key)) errors.push("A deterministic two-way state may have only one transition per symbol.");
      deterministic.add(key);
    }
  });
  if (type === "gnfa" && endpointsValid) {
    try { automataCompileGnfa(model, alphabet); }
    catch (error) { errors.push(error.message); }
  }
  return { errors: errors, warnings: warnings, valid: !errors.length };
}

function automataSimulateTwoWay(model, tokens, type) {
  var tape = ["⊢"].concat(tokens, ["⊣"]), seen = new Set(), queue = [], accepting = new Set(model.accepts), work = 0;
  if (model.nodes.length * tape.length > 100000) throw new Error("Two-way evaluation is limited to 100,000 state/head-position pairs.");
  if (model.edges.length > 250000) throw new Error("Two-way evaluation is limited to 250,000 transitions.");
  var outgoing = model.nodes.map(function () { return new Map(); });
  model.edges.forEach(function (edge) {
    var part = automataTransitionParts(edge.symbol, type), row = outgoing[edge.from];
    if (!row.has(part.symbol)) row.set(part.symbol, []);
    row.get(part.symbol).push({ to: edge.to, direction: part.output });
  });
  function add(state, position) {
    if (position < 0 || position >= tape.length) return;
    var key = state + ":" + position;
    if (!seen.has(key)) { seen.add(key); queue.push({ state: state, position: position }); }
  }
  add(model.starts[0], 0);
  for (var i = 0; i < queue.length; i++) {
    var current = queue[i];
    if (accepting.has(current.state)) return true;
    (outgoing[current.state].get(tape[current.position]) || []).forEach(function (edge) {
      if (++work > 5000000) throw new Error("Two-way evaluation exceeded 5,000,000 transition checks.");
      add(edge.to, current.position + (edge.direction === "R" ? 1 : edge.direction === "L" ? -1 : 0));
    });
  }
  return false;
}

function automataSimulateAlternating(model, tokens) {
  if ((tokens.length + 1) * (model.nodes.length + model.edges.length) > 5000000) {
    throw new Error("Alternating evaluation is limited to 5,000,000 state/transition checks.");
  }
  var outgoing = model.nodes.map(function () { return new Map(); });
  model.edges.forEach(function (edge) {
    var row = outgoing[edge.from];
    if (!row.has(edge.symbol)) row.set(edge.symbol, []);
    row.get(edge.symbol).push(edge.to);
  });
  var accepting = new Set(model.accepts);
  var values = model.nodes.map(function (_, id) { return accepting.has(id); });
  for (var i = tokens.length - 1; i >= 0; i--) {
    values = model.nodes.map(function (node, id) {
      var targets = outgoing[id].get(tokens[i]) || [];
      if (!targets.length) return false;
      return node.output === "forall" || node.output === "∀"
        ? targets.every(function (to) { return values[to]; })
        : targets.some(function (to) { return values[to]; });
    });
  }
  return values[model.starts[0]];
}
