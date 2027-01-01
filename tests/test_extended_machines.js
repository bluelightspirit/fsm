"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const context = {};
for (const file of ["src/main/automata.js", "src/main/extended_machines.js", "src/main/finite_variants.js", "src/main/omega.js", "src/main/simulation.js"]) {
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), context, { filename: file });
}
const machine = (names, edges, starts = [0], accepts = [1]) => ({
  nodes: names.map((name, id) => ({ id, name })),
  edges: edges.map(([from, to, symbol]) => ({ from, to, symbol, labelMode: "lean4" })),
  starts, accepts,
});

test("NFST simulation keeps nondeterministic outputs and both kinds of epsilon", () => {
  const model = machine(["q0", "q1"], [[0, 0, "ε/ε"], [0, 1, "a/x"], [0, 1, "a/y"], [1, 1, "ε/z"]]);
  assert.equal(context.automataAnalyze(model, "nfst", ["a"]).valid, true);
  const result = context.automataSimulateNfst(model, ["a"], 5);
  assert.equal(result.truncated, true);
  const outputs = Array.from(result.outputs, (value) => Array.from(value).join(""));
  assert.ok(outputs.includes("x"));
  assert.ok(outputs.includes("y"));
  const finite = machine(["q0", "q1"], [[0, 1, "ε/x"]]);
  const empty = context.automataSimulateNfst(finite, [], 10);
  assert.equal(empty.truncated, false);
  assert.deepEqual(Array.from(empty.outputs[0]), ["x"]);
});

test("NFST validation rejects malformed transitions and symbols outside the alphabet", () => {
  const invalid = machine(["q0", "q1"], [[0, 1, "a"], [0, 1, "b/x"]]);
  const result = context.automataAnalyze(invalid, "nfst", ["a"]);
  assert.equal(result.valid, false);
  assert.match(result.errors.join(" "), /input\/output/);
  assert.match(result.errors.join(" "), /outside the selected alphabet/);
});

test("nondeterministic Mealy returns all transition outputs without accepting markers", () => {
  const model = machine(["q0", "q1"], [[0, 0, "a/x"], [0, 1, "a/y"]], [0], []);
  assert.equal(context.automataAnalyze(model, "nmealy", ["a"]).valid, true);
  const result = context.automataSimulateNfst(model, ["a"], 100, "nmealy");
  assert.deepEqual(Array.from(result.outputs, (output) => Array.from(output).join("")), ["x", "y"]);
  const empty = context.automataSimulateNfst(model, [], 100, "nmealy");
  assert.deepEqual(Array.from(empty.outputs[0]), []);
  const literal = machine(["q0", "q1"], [[0, 1, "a/ε"]], [0], []);
  assert.deepEqual(Array.from(context.automataSimulateNfst(literal, ["a"], 100, "nmealy").outputs[0]), ["ε"]);
  const epsilon = machine(["q0", "q1"], [[0, 1, "ε/x"]], [0], []);
  assert.match(context.automataAnalyze(epsilon, "nmealy", []).errors.join(" "), /cannot use ε as input/);
});

test("nondeterministic Moore emits the initial and reached states' outputs", () => {
  const model = machine(["q0", "q1"], [[0, 0, "a"], [0, 1, "a"]], [0], []);
  model.nodes[0].output = "idle";
  model.nodes[1].output = "ε";
  assert.equal(context.automataAnalyze(model, "nmoore", ["a"]).valid, true);
  const result = context.automataSimulateNfst(model, ["a"], 100, "nmoore");
  assert.deepEqual(Array.from(result.outputs, (output) => Array.from(output).join(",")), ["idle,idle", "idle,ε"]);
  assert.deepEqual(Array.from(context.automataSimulateNfst(model, [], 100, "nmoore").outputs[0]), ["idle"]);
  model.starts = [0, 1];
  assert.deepEqual(Array.from(context.automataSimulateNfst(model, [], 100, "nmoore").outputs, (output) => Array.from(output).join("")), ["idle", "ε"]);
  model.nodes[1].output = "";
  assert.match(context.automataAnalyze(model, "nmoore", ["a"]).errors.join(" "), /Each Moore state needs an output/);
});

test("Markov state-path probability and normalization", () => {
  const model = machine(["A/0.6", "B/0.4"], [[0, 0, "0.7"], [0, 1, "0.3"], [1, 0, "0.4"], [1, 1, "0.6"]], [], []);
  const parsed = context.automataParseProbabilisticModel(model, "markov");
  assert.ok(Math.abs(context.automataProbabilitySequence(parsed, "markov", ["A", "B", "A"]) - 0.072) < 1e-12);
  assert.throws(() => context.automataProbabilitySequence(parsed, "markov", ["missing"]), /Unknown state/);
  const invalid = machine(["A/0.6", "B/0.3"], [[0, 0, "1"], [1, 1, "1"]], [], []);
  assert.throws(() => context.automataParseProbabilisticModel(invalid, "markov"), /Initial probabilities must sum/);
  const badRow = machine(["A/1", "B/0"], [[0, 0, "0.5"], [1, 1, "1"]], [], []);
  assert.throws(() => context.automataParseProbabilisticModel(badRow, "markov"), /Outgoing transition probabilities/);
});

test("HMM forward algorithm sums hidden paths and validates emissions", () => {
  const model = machine(["A/0.6/x:0.5|y:0.5", "B/0.4/x:0.1|y:0.9"],
    [[0, 0, "0.7"], [0, 1, "0.3"], [1, 0, "0.4"], [1, 1, "0.6"]], [], []);
  const parsed = context.automataParseProbabilisticModel(model, "hmm");
  assert.ok(Math.abs(context.automataProbabilitySequence(parsed, "hmm", ["x", "y"]) - 0.2156) < 1e-12);
  assert.equal(context.automataProbabilitySequence(parsed, "hmm", []), 1);
  assert.throws(() => context.automataProbabilitySequence(parsed, "hmm", ["z"]), /Unknown observation/);
  const bad = machine(["A/1/x:0.2|y:0.2"], [[0, 0, "1"]], [], []);
  assert.throws(() => context.automataParseProbabilisticModel(bad, "hmm"), /Emission probabilities/);
  const ambiguous = machine(["A/1/x,y:1"], [[0, 0, "1"]], [], []);
  assert.throws(() => context.automataParseProbabilisticModel(ambiguous, "hmm"), /without commas/);
});

test("Büchi validation requires symbol-consuming transitions", () => {
  const valid = machine(["q0", "q1"], [[0, 1, "a"]]);
  assert.equal(context.automataAnalyze(valid, "buchi", ["a"]).valid, true);
  const invalid = machine(["q0", "q1"], [[0, 1, "ε"]]);
  assert.match(context.automataAnalyze(invalid, "buchi", []).errors.join(" "), /cannot use ε/);
});

test("omega validation checks acceptance annotations and input symbols", () => {
  for (const type of ["cobuchi", "parity", "rabin", "streett"]) {
    const names = type === "parity" ? ["q0/2", "q1/1"]
      : type === "rabin" || type === "streett" ? ["q0/E1", "q1/F1"] : ["q0", "q1"];
    const valid = machine(names, [[0, 1, "a"]]);
    assert.equal(context.automataAnalyze(valid, type, ["a"]).valid, true, type);
    valid.edges[0].symbol = "ε";
    assert.match(context.automataAnalyze(valid, type, ["a"]).errors.join(" "), /cannot use ε/);
    valid.edges[0].symbol = "z";
    assert.match(context.automataAnalyze(valid, type, ["a"]).errors.join(" "), /outside the selected alphabet/);
    if (type !== "cobuchi") {
      valid.edges[0].symbol = "a";
      valid.nodes[0].name = "q0/invalid";
      assert.equal(context.automataAnalyze(valid, type, ["a"]).valid, false, type);
    }
  }
});

test("restricted DFA validation allows missing transitions and checks cycles and reversibility", () => {
  const partial = machine(["q0", "q1", "q2"], [[0, 1, "a"], [1, 2, "a"]], [0], [2]);
  for (const type of ["partial-dfa", "acyclic-dfa", "reversible-dfa"]) {
    assert.equal(context.automataAnalyze(partial, type, ["a", "b"]).valid, true, type);
  }
  const ambiguous = machine(["q0", "q1", "q2"], [[0, 1, "a"], [0, 2, "a"]], [0], [2]);
  assert.match(context.automataAnalyze(ambiguous, "partial-dfa", ["a"]).errors.join(" "), /deterministic/);
  const cycle = machine(["q0", "q1", "q2"], [[0, 1, "a"], [2, 2, "b"]], [0], [1]);
  assert.match(context.automataAnalyze(cycle, "acyclic-dfa", ["a", "b"]).errors.join(" "), /acyclic/);
  const irreversible = machine(["q0", "q1", "q2"], [[0, 2, "a"], [1, 2, "a"]], [0], [2]);
  assert.match(context.automataAnalyze(irreversible, "reversible-dfa", ["a"]).errors.join(" "), /injective/);
});

test("unambiguous NFA detects distinct accepting runs, including epsilon paths and cycles", () => {
  const unique = machine(["q0", "q1", "q2"], [[0, 1, "ε"], [1, 2, "a"], [0, 2, "b"]], [0], [2]);
  assert.equal(context.automataAnalyze(unique, "unambiguous-nfa", ["a", "b"]).valid, true);
  unique.edges.push({ from: 0, to: 2, symbol: "a" });
  assert.match(context.automataAnalyze(unique, "unambiguous-nfa", ["a", "b"]).errors.join(" "), /ambiguous/);
  const duplicate = machine(["q0", "q1"], [[0, 1, "a"], [0, 1, "a"]], [0], [1]);
  assert.equal(context.automataAnalyze(duplicate, "unambiguous-nfa", ["a"]).valid, true);
  const epsilonCycle = machine(["q0", "q1"], [[0, 0, "ε"], [0, 1, "a"]], [0], [1]);
  assert.match(context.automataAnalyze(epsilonCycle, "unambiguous-nfa", ["a"]).errors.join(" "), /ambiguous/);
  epsilonCycle.edges = [{ from: 0, to: 0, symbol: "ε" }];
  assert.equal(context.automataAnalyze(epsilonCycle, "unambiguous-nfa", ["a"]).valid, true);
  const epsilonDiamond = machine(["q0", "q1", "q2", "q3"], [[0, 1, "ε"], [0, 2, "ε"], [1, 3, "ε"], [2, 3, "ε"]], [0], [3]);
  assert.match(context.automataAnalyze(epsilonDiamond, "unambiguous-nfa", []).errors.join(" "), /ambiguous/);
});

test("unambiguity agrees with bounded run enumeration on all two-state epsilon NFAs", () => {
  const possible = [];
  for (let from = 0; from < 2; from++) {
    for (let to = 0; to < 2; to++) {
      for (const symbol of ["ε", "a"]) possible.push([from, to, symbol]);
    }
  }
  for (let mask = 0; mask < 256; mask++) {
    const model = machine(["q0", "q1"], possible.filter((_, i) => mask & (1 << i)), [0], [1]);
    const counts = new Map(), queue = [{ state: 0, word: "", depth: 0 }];
    for (let i = 0; i < queue.length; i++) {
      const { state, word, depth } = queue[i];
      if (state === 1) counts.set(word, (counts.get(word) || 0) + 1);
      if (depth < 8) model.edges.filter((edge) => edge.from === state).forEach((edge) => {
        queue.push({ state: edge.to, word: word + (edge.symbol === "ε" ? "" : edge.symbol), depth: depth + 1 });
      });
    }
    const witnessed = Array.from(counts.values()).some((count) => count > 1);
    assert.equal(context.automataUnambiguous(model), !witnessed, `edge mask ${mask}`);
  }
});

test("extended machine conversions are rejected even when invoked directly", () => {
  const originalBuild = context.automataBuildModel;
  const originalType = context.automataSelectedType;
  context.automataBuildModel = () => machine(["q0"], [], [], []);
  for (const type of ["partial-dfa", "unambiguous-nfa", "acyclic-dfa", "reversible-dfa", "gnfa", "2dfa", "2nfa", "afa", "nfst", "nmealy", "nmoore", "buchi", "cobuchi", "parity", "rabin", "streett", "markov", "hmm"]) {
    context.automataSelectedType = () => type;
    assert.throws(() => context.automataConvertMachine(), /conversion is unavailable/);
  }
  context.automataBuildModel = originalBuild;
  context.automataSelectedType = originalType;
});

test("GNFA evaluates regex transitions, epsilon, empty language, and cycles", () => {
  const model = machine(["q0", "q1"], [[0, 0, "(a|b)*a"], [0, 1, "b|ε"]]);
  const alphabet = ["a", "b"];
  assert.equal(context.automataAnalyze(model, "gnfa", alphabet).valid, true);
  for (const word of ["", "b", "ab", "aba", "aab"]) {
    assert.equal(context.automataSimulateGnfa(model, alphabet, Array.from(word)), true, word);
  }
  assert.equal(context.automataSimulateGnfa(model, alphabet, ["b", "b"]), false);
  model.edges = [{ from: 0, to: 1, symbol: "∅" }];
  assert.equal(context.automataSimulateGnfa(model, [], []), false);
  model.edges = [{ from: 0, to: 1, symbol: "\\*" }];
  assert.equal(context.automataSimulateGnfa(model, ["*"], ["*"]), true);
  model.edges = [{ from: 0, to: 1, symbol: "a|" }];
  assert.match(context.automataAnalyze(model, "gnfa", alphabet).errors.join(" "), /operand/);
  model.edges = [{ from: 0, to: 1, symbol: "c" }];
  assert.match(context.automataAnalyze(model, "gnfa", alphabet).errors.join(" "), /outside the selected alphabet/);
});

test("GNFA regex matching agrees with ordinary regexes on short words", () => {
  const expressions = ["(a|b)*abb", "a*b*", "(a|bb)*", "a(b|a)*b"];
  const words = [""];
  for (let length = 1; length <= 5; length++) {
    for (let mask = 0; mask < 2 ** length; mask++) {
      words.push(Array.from({ length }, (_, bit) => mask & (1 << bit) ? "b" : "a").join(""));
    }
  }
  for (const expression of expressions) {
    const model = machine(["q0", "q1"], [[0, 1, expression]]);
    const expected = new RegExp(`^(?:${expression})$`);
    for (const word of words) {
      assert.equal(context.automataSimulateGnfa(model, ["a", "b"], Array.from(word)), expected.test(word), expression + ": " + word);
    }
  }
});

test("two-way automata use endmarkers and terminate on repeated configurations", () => {
  const model = machine(["start", "end", "scan"], [
    [0, 2, "⊢/R"], [2, 2, "a/R"], [2, 1, "⊣/L"],
  ]);
  assert.equal(context.automataAnalyze(model, "2dfa", ["a"]).valid, true);
  assert.equal(context.automataSimulateTwoWay(model, [], "2dfa"), true);
  assert.equal(context.automataSimulateTwoWay(model, ["a", "a"], "2dfa"), true);
  model.edges = [{ from: 0, to: 0, symbol: "⊢/S" }];
  assert.equal(context.automataSimulateTwoWay(model, [], "2dfa"), false);
  model.edges.push({ from: 0, to: 1, symbol: "⊢/L" });
  assert.equal(context.automataSimulateTwoWay(model, [], "2nfa"), false);
  model.edges[1].symbol = "⊢/R";
  assert.equal(context.automataSimulateTwoWay(model, [], "2nfa"), true);
  assert.match(context.automataAnalyze(model, "2dfa", []).errors.join(" "), /only one transition/);
  assert.match(context.automataAnalyze(model, "2nfa", ["⊢"]).errors.join(" "), /reserved/);
});

test("two-way automata can reverse at the right endmarker", () => {
  const model = machine(["start", "accept", "scan", "last"], [
    [0, 2, "⊢/R"], [2, 2, "a/R"], [2, 2, "b/R"],
    [2, 3, "⊣/L"], [3, 1, "a/S"],
  ]);
  assert.equal(context.automataAnalyze(model, "2dfa", ["a", "b"]).valid, true);
  assert.equal(context.automataSimulateTwoWay(model, ["b", "a"], "2dfa"), true);
  assert.equal(context.automataSimulateTwoWay(model, ["a", "b"], "2dfa"), false);
  assert.equal(context.automataSimulateTwoWay(model, [], "2dfa"), false);
});

test("alternating states distinguish existential and universal branching", () => {
  const model = machine(["start", "yes", "no"], [[0, 1, "a"], [0, 2, "a"]], [0], [1]);
  model.nodes.forEach((node) => { node.output = "exists"; });
  assert.equal(context.automataAnalyze(model, "afa", ["a"]).valid, true);
  assert.equal(context.automataSimulateAlternating(model, ["a"]), true);
  model.nodes[0].output = "forall";
  assert.equal(context.automataSimulateAlternating(model, ["a"]), false);
  model.accepts.push(2);
  assert.equal(context.automataSimulateAlternating(model, ["a"]), true);
  assert.equal(context.automataSimulateAlternating(model, ["a", "a"]), false);
  assert.equal(context.automataSimulateAlternating(model, []), false);
  model.nodes[0].output = "";
  assert.match(context.automataAnalyze(model, "afa", ["a"]).errors.join(" "), /name\/exists/);
});
