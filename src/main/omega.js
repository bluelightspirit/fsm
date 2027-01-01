function automataIsOmegaType(type) {
  return ["buchi", "cobuchi", "parity", "rabin", "streett"].indexOf(type) >= 0;
}

function automataParseOmegaAcceptance(model, type) {
  if (type !== "parity" && type !== "rabin" && type !== "streett") return null;
  var priorities = [], pairs = new Map(), membershipCount = 0;
  model.nodes.forEach(function (node, state) {
    var parts = String(node.name || "").split("/");
    if (parts.length !== 2 || !parts[0].trim()) {
      throw new Error(type === "parity"
        ? "Each parity state needs name/priority, for example q0/2."
        : "Each state needs name/memberships, for example q0/E1|F2 or q0/-.");
    }
    var annotation = parts[1].trim();
    if (type === "parity") {
      if (!/^(?:0|[1-9]\d?)$/.test(annotation) || Number(annotation) > 31) {
        throw new Error("Parity priorities must be integers from 0 to 31.");
      }
      priorities.push(Number(annotation));
      return;
    }
    if (annotation === "-") return;
    var seen = new Set();
    annotation.split("|").forEach(function (entry) {
      var match = /^([EF])([1-9]\d?)$/.exec(entry.trim());
      if (!match || Number(match[2]) > 32 || seen.has(entry.trim())) {
        throw new Error("Use distinct E1 through E32 or F1 through F32 memberships separated by |, or - for none.");
      }
      seen.add(entry.trim());
      if (++membershipCount > 2048) throw new Error("Acceptance is limited to 2,048 state memberships.");
      var number = Number(match[2]);
      if (!pairs.has(number)) pairs.set(number, { E: new Set(), F: new Set() });
      pairs.get(number)[match[1]].add(state);
    });
  });
  return { priorities: priorities, pairs: Array.from(pairs.values()) };
}

// Decide acceptance of prefix + loop^ω by a nondeterministic omega automaton.
function automataOmegaAcceptsLasso(model, prefix, loop, type) {
  if (!automataIsOmegaType(type) || !model || !Array.isArray(model.nodes) || !Array.isArray(model.starts) ||
      !Array.isArray(model.accepts) || !Array.isArray(model.edges) ||
      !Array.isArray(prefix) || !Array.isArray(loop) || !loop.length) {
    throw new Error("An omega lasso needs a machine, a finite prefix, and a nonempty repeating loop.");
  }
  var acceptance = automataParseOmegaAcceptance(model, type);
  var n = model.nodes.length;
  function validState(id) { return Number.isInteger(id) && id >= 0 && id < n; }
  if (!model.starts.length || !model.starts.every(validState) || !model.accepts.every(validState)) {
    throw new Error("Start and accepting states must exist in the machine.");
  }
  if (!prefix.concat(loop).every(function (symbol) { return typeof symbol === "string" && symbol.length > 0; })) {
    throw new Error("Infinite-word input symbols must be nonempty strings.");
  }
  var byState = Array.from({ length: n }, function () { return new Map(); });
  model.edges.forEach(function (edge) {
    if (!validState(edge.from) || !validState(edge.to) ||
        typeof edge.symbol !== "string" || !edge.symbol || automataEpsilon(edge.symbol, edge.labelMode)) {
      throw new Error("Infinite-word transitions need valid endpoints and non-epsilon input symbols.");
    }
    if (!byState[edge.from].has(edge.symbol)) byState[edge.from].set(edge.symbol, []);
    byState[edge.from].get(edge.symbol).push(edge.to);
  });
  var current = new Set(model.starts);
  prefix.forEach(function (symbol) {
    var next = new Set();
    current.forEach(function (state) {
      (byState[state].get(symbol) || []).forEach(function (target) { next.add(target); });
    });
    current = next;
  });
  var count = n * loop.length;
  if (count > 100000) throw new Error("Lasso is too large: at most 100,000 state/loop-position pairs are supported.");
  var graph = Array.from({ length: count }, function () { return []; });
  var reverse = Array.from({ length: count }, function () { return []; });
  var productEdges = 0;
  for (var state = 0; state < n; state++) {
    for (var pos = 0; pos < loop.length; pos++) {
      var from = state * loop.length + pos;
      (byState[state].get(loop[pos]) || []).forEach(function (target) {
        if (++productEdges > 500000) throw new Error("Lasso is too large: at most 500,000 product transitions are supported.");
        var to = target * loop.length + (pos + 1) % loop.length;
        graph[from].push(to);
        reverse[to].push(from);
      });
    }
  }
  var reachable = new Set(), queue = Array.from(current, function (id) { return id * loop.length; });
  for (var i = 0; i < queue.length; i++) {
    var vertex = queue[i];
    if (reachable.has(vertex)) continue;
    reachable.add(vertex);
    graph[vertex].forEach(function (target) { if (!reachable.has(target)) queue.push(target); });
  }
  function stateOf(vertex) { return Math.floor(vertex / loop.length); }
  function components(allowed) {
    var seen = new Set(), order = [];
    allowed.forEach(function (root) {
      if (seen.has(root)) return;
      seen.add(root);
      var stack = [{ vertex: root, next: 0 }];
      while (stack.length) {
        var frame = stack[stack.length - 1];
        if (frame.next < graph[frame.vertex].length) {
          var next = graph[frame.vertex][frame.next++];
          if (allowed.has(next) && !seen.has(next)) {
            seen.add(next);
            stack.push({ vertex: next, next: 0 });
          }
        } else {
          order.push(frame.vertex);
          stack.pop();
        }
      }
    });
    var assigned = new Set(), result = [];
    for (var j = order.length - 1; j >= 0; j--) {
      var root = order[j];
      if (assigned.has(root)) continue;
      var component = [], pending = [root];
      assigned.add(root);
      while (pending.length) {
        var item = pending.pop();
        component.push(item);
        reverse[item].forEach(function (previous) {
          if (allowed.has(previous) && !assigned.has(previous)) {
            assigned.add(previous);
            pending.push(previous);
          }
        });
      }
      if (component.length > 1 || graph[root].indexOf(root) >= 0) result.push(component);
    }
    return result;
  }
  function filtered(predicate) {
    return new Set(Array.from(reachable).filter(function (vertex) { return predicate(stateOf(vertex)); }));
  }
  function hasState(component, states) {
    return component.some(function (vertex) { return states.has(stateOf(vertex)); });
  }
  var marked = new Set(model.accepts);
  if (type === "buchi") return components(reachable).some(function (c) { return hasState(c, marked); });
  if (type === "cobuchi") return components(filtered(function (s) { return marked.has(s); })).length > 0;
  if (type === "parity") {
    return Array.from(new Set(acceptance.priorities)).some(function (priority) {
      if (priority % 2) return false;
      return components(filtered(function (s) { return acceptance.priorities[s] >= priority; }))
        .some(function (c) { return c.some(function (v) { return acceptance.priorities[stateOf(v)] === priority; }); });
    });
  }
  if (type === "rabin") {
    return acceptance.pairs.some(function (pair) {
      return components(filtered(function (s) { return !pair.E.has(s); }))
        .some(function (c) { return hasState(c, pair.F); });
    });
  }
  var candidates = [reachable];
  while (candidates.length) {
    var pieces = components(candidates.pop());
    for (var k = 0; k < pieces.length; k++) {
      var component = pieces[k];
      var bad = acceptance.pairs.find(function (pair) {
        return hasState(component, pair.E) && !hasState(component, pair.F);
      });
      if (!bad) return true;
      candidates.push(new Set(component.filter(function (v) { return !bad.E.has(stateOf(v)); })));
    }
  }
  return false;
}

function automataBuchiAcceptsLasso(model, prefix, loop) {
  return automataOmegaAcceptsLasso(model, prefix, loop, "buchi");
}
