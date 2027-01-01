"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const pako = require("../www/vendor/pako/pako.min.js");

const values = new Map();
const context = {
  pako, btoa, atob,
  localStorage: {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  },
};
for (const file of ["../src/main/workspace.js", "../src/main/automata.js", "../src/main/examples.js"]) {
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, file), "utf8"),
    context,
    { filename: file },
  );
}
context.Workspace.init();

test("built-in FSM examples have valid, editable graph data", () => {
  for (const example of context.FSM_EXAMPLES) {
    assert.doesNotThrow(() => context.Workspace.createWithData(example.name, example.data));
  }
  assert.ok(context.FSM_EXAMPLES.some((example) => example.name === "Even number of 1s"));
  assert.ok(context.FSM_EXAMPLES.some((example) => example.name === "Contains 101"));
  assert.ok(context.FSM_EXAMPLES.some((example) => example.name === "ε-NFA for a or b"));
});

test("example label preference updates a copy without changing the preset", () => {
  const example = context.FSM_EXAMPLES[0];
  const data = context.fsmExampleDataWithLabelMode(example, "typst");

  assert.equal(data.labelModeDefault, "typst");
  assert.ok(data.nodes.every((node) => node.labelMode === "typst"));
  assert.ok(data.links.every((link) => link.labelMode === "typst"));
  assert.equal(data.nodes[0].text, "$q_0$");
  assert.ok(example.data.nodes.every((node) => node.labelMode === "lean4"));
});

test("examples and generated machines preserve semantics in all label modes", () => {
  class Node {
    constructor(x, y) { this.x = x; this.y = y; }
  }
  class Link {
    constructor(nodeA, nodeB) { this.nodeA = nodeA; this.nodeB = nodeB; }
  }
  class SelfLink {
    constructor(node) { this.node = node; }
  }
  class StartLink {
    constructor(node) { this.node = node; }
  }
  const storage = new Map(), fields = {
    "automata-type": { value: "" }, "automata-alphabet": { value: "" },
    "pyfoma-include-weights": { checked: false },
  };
  const c = {
    Node, Link, SelfLink, StartLink, nodes: [], links: [], pako, btoa, atob,
    localStorage: {
      getItem: (key) => storage.has(key) ? storage.get(key) : null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
    },
    document: { getElementById: (id) => fields[id] || null },
    normalizeLabelMode: (mode) => mode,
    greekLetterNames: ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta",
      "Iota", "Kappa", "Lambda", "Mu", "Nu", "Xi", "Omicron", "Pi", "Rho",
      "Sigma", "Tau", "Upsilon", "Phi", "Chi", "Psi", "Omega"],
    applyStyle() {}, setPageSize() {}, setPageCount() {}, setPageMargins() {},
    setConstrainToMargins() {}, PAGE_MARGIN_PRESETS: { apa: {} }, constrainToMargins: false,
  };
  for (const file of ["workspace.js", "examples.js", "label.js", "label_catalog.js", "automata.js",
    "extended_machines.js", "finite_variants.js", "omega.js", "simulation.js", "save.js"]) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src/main", file), "utf8"), c);
  }
  c.Workspace.init();

  function run(model, type, input) {
    let state = model.starts[0];
    const outputs = type === "moore" ? [model.nodes[state].output] : [];
    for (const symbol of input) {
      const edges = model.edges.filter((edge) => edge.from === state &&
        c.automataTransitionParts(edge.symbol, type).symbol === symbol);
      assert.equal(edges.length, 1, `${type}: state ${state}, input ${symbol}`);
      if (type === "mealy") outputs.push(c.automataTransitionParts(edges[0].symbol, type).output);
      state = edges[0].to;
      if (type === "moore") outputs.push(model.nodes[state].output);
    }
    return outputs;
  }

  for (const [type, traces] of [
    ["moore", [["", ["even"]], ["101", ["even", "odd", "odd", "even"]], ["000", ["even", "even", "even", "even"]]]],
    ["mealy", [["", []], ["0011", ["0", "0", "1", "0"]], ["0101", ["0", "1", "0", "1"]]]],
  ]) {
    const example = c.FSM_EXAMPLES.find((item) => item.data.automataType === type);
    assert.ok(example, `missing ${type} example`);
    for (const labelMode of ["lean4", "latex", "typst"]) {
      const data = c.fsmExampleDataWithLabelMode(example, labelMode);
      const id = c.Workspace.createWithData(example.name, data);
      c.Workspace.switchTo(id);
      c.deserializeState(c.Workspace.loadActive());
      const model = c.automataBuildModel();
      const report = c.automataAnalyze(model, type, c.automataAlphabet(model));
      assert.equal(fields["automata-type"].value, type);
      assert.equal(report.valid, true, report.errors.join("; "));
      for (const [input, expected] of traces) assert.deepEqual(run(model, type, input), expected);

      const edited = c.Workspace.loadActive();
      edited.nodes[0].text = "edited";
      c.Workspace.saveActive(edited);
      assert.equal(c.Workspace.loadActive().nodes[0].text, "edited");
      assert.notEqual(example.data.nodes[0].text, "edited");
    }
  }

  for (const labelMode of ["latex", "typst", "lean4"]) {
    for (const name of ["ε-NFA for a or b", "Greek-symbol labels"]) {
      const example = c.FSM_EXAMPLES.find((item) => item.name === name);
      const data = c.fsmExampleDataWithLabelMode(example, labelMode);
      const id = c.Workspace.createWithData(example.name, data);
      c.Workspace.switchTo(id);
      c.deserializeState(c.Workspace.loadActive());
      const model = c.automataBuildModel();
      const report = c.automataAnalyze(model, data.automataType, c.automataAlphabet(model));
      assert.equal(report.valid, true, `${name} (${labelMode}): ${report.errors.join("; ")}`);
      if (name === "Greek-symbol labels") {
        assert.deepEqual(Array.from(model.edges, (edge) => edge.symbol), ["α", "β"]);
        assert.equal(data.links[1].text, labelMode === "latex" ? String.raw`$\alpha,\beta$`
          : labelMode === "typst" ? "$alpha,beta$" : "α, β");
      } else {
        assert.equal(data.links[1].text, labelMode === "latex" ? String.raw`$\varepsilon$`
          : labelMode === "typst" ? "$epsilon$" : "ε");
      }
    }
  }

  for (const type of ["partial-dfa", "unambiguous-nfa", "acyclic-dfa", "reversible-dfa", "gnfa", "2dfa", "2nfa", "afa", "nfst", "nmealy", "nmoore", "markov", "hmm", "buchi", "cobuchi", "parity", "rabin", "streett"]) {
    const example = c.FSM_EXAMPLES.find((item) => item.data.automataType === type);
    assert.ok(example, `missing ${type} example`);
    const data = c.fsmExampleDataWithLabelMode(example, "latex");
    assert.equal(data.labelModeDefault, "lean4", `${type} uses Unicode labels`);
    const id = c.Workspace.createWithData(example.name, data);
    c.Workspace.switchTo(id);
    c.deserializeState(c.Workspace.loadActive());
    const model = c.automataBuildModel(), alphabet = c.automataAlphabet(model);
    const report = c.automataAnalyze(model, type, alphabet);
    assert.equal(report.valid, true, `${type}: ${report.errors.join("; ")}`);
    if (["partial-dfa", "unambiguous-nfa", "acyclic-dfa", "reversible-dfa"].includes(type)) {
      model.alphabet = alphabet;
      const word = type === "partial-dfa" ? "ab" : type === "unambiguous-nfa" ? "b" : type === "acyclic-dfa" ? "ab" : "aa";
      assert.equal(c.automataSimulateNfa(model, word).accepted, true, type);
      assert.equal(c.automataSimulateNfa(model, "").accepted, false, type);
    }
    if (type === "gnfa") assert.equal(c.automataSimulateGnfa(model, alphabet, ["b", "b", "a"]), true);
    if (type === "2dfa" || type === "2nfa") assert.equal(c.automataSimulateTwoWay(model, ["b", "a"], type), true);
    if (type === "afa") assert.equal(c.automataSimulateAlternating(model, ["a", "b"]), true);
    if (["nfst", "nmealy", "nmoore"].includes(type)) {
      assert.equal(c.automataSimulateNfst(model, ["a"], 100, type).outputs.length, 2);
    }
    if (type === "buchi") assert.equal(c.automataBuchiAcceptsLasso(model, [], ["a", "b"]), true);
    if (["cobuchi", "parity", "rabin", "streett"].includes(type)) {
      assert.equal(c.automataOmegaAcceptsLasso(model, [], ["a"], type), true, `${type}: aω`);
      assert.equal(c.automataOmegaAcceptsLasso(model, [], type === "streett" ? ["b"] : ["a", "b"], type), false, `${type}: rejected loop`);
    }
    if (type === "markov" || type === "hmm") {
      const machine = c.automataParseProbabilisticModel(model, type);
      const tokens = type === "markov" ? ["A", "B", "A"] : ["x", "y"];
      const expected = type === "markov" ? 0.12 : 0.2156;
      assert.ok(Math.abs(c.automataProbabilitySequence(machine, type, tokens) - expected) < 1e-12);
    }
  }
  const weightedExample = c.FSM_EXAMPLES.find((item) => item.name === "Weighted NFA: cheapest path");
  const weightedId = c.Workspace.createWithData(weightedExample.name, weightedExample.data);
  c.Workspace.switchTo(weightedId);
  c.deserializeState(c.Workspace.loadActive());
  assert.equal(fields["pyfoma-include-weights"].checked, true);
  assert.equal(c.automataDisplayTransitionLabel(c.links[1]), "a/2");
  assert.equal(c.automataDisplayStateLabel(c.nodes[1]), "q₁/1.5");
  const weighted = c.automataBuildModel();
  weighted.alphabet = c.automataAlphabet(weighted);
  assert.equal(c.automataMinimumWeightedCost(weighted, "a").costText, "3.5");

  Object.assign(c, {
    pageWidthPx: () => 800, pageHeightPx: () => 600, MAX_PAGES: 10,
    nodeRadius: 30, styleStateFontSize: 16, pageMargins: { left: 0, right: 0, top: 0, bottom: 0 },
    PX_PER_INCH: 96, flushHistory() {}, saveBackup: () => true,
    getStyle: () => ({}), pageSizeKey: "letter", pagesLayOutHorizontally: () => false,
    pageMarginsForExport: () => ({}), History: { reset() {} }, snapshotJSON: () => "{}",
    draw() {}, refreshAutomataPanel() {}, autoCurveBidirectionalLink() {},
  });
  const generated = {
    type: "dfa", nodes: [{ name: "q0" }, { name: "q1", accepting: true }], starts: [0],
    edges: ["a", "b", "o"].flatMap((symbol) => [
      { from: 0, to: symbol === "o" ? 0 : 1, symbol },
      { from: 1, to: 1, symbol },
    ]),
  };
  for (const mode of ["latex", "typst", "lean4"]) {
    c.automataCreateWorkspace("Generated", generated, ["a", "b", "o"], mode);
    const data = c.Workspace.loadActive();
    const label = data.links.find((link) => link.type === "Link").text;
    assert.equal(label, mode === "latex" ? String.raw`$\Sigma \setminus \{o\}$`
      : mode === "typst" ? "$Sigma without {o}$" : "Σ ∖ {o}");
    const model = c.automataBuildModel();
    const report = c.automataAnalyze(model, "dfa", c.automataAlphabet(model));
    assert.equal(report.valid, true, `${mode}: ${report.errors.join("; ")}`);
    assert.deepEqual(
      Array.from(model.edges, (edge) => `${edge.from}/${edge.symbol}/${edge.to}`).sort(),
      generated.edges.map((edge) => `${edge.from}/${edge.symbol}/${edge.to}`).sort(),
    );
  }
  c.automataCreateWorkspace("Mode switch", generated, ["a", "b", "o"], "latex");
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src/main/names.js"), "utf8"), c);
  c.commitHistory = () => {};
  const originalLabels = c.links.map((link) => link.text);
  c.setAllLabelModes("typst");
  let switchedModel = c.automataBuildModel();
  let switchedReport = c.automataAnalyze(switchedModel, "dfa", c.automataAlphabet(switchedModel));
  assert.equal(switchedReport.valid, false);
  assert.match(switchedReport.errors.join(" "), /selected input mode.*LaTeX/s);
  assert.deepEqual(Array.from(c.links, (link) => link.text), Array.from(originalLabels));
  c.setAllLabelModes("lean4");
  switchedModel = c.automataBuildModel();
  switchedReport = c.automataAnalyze(switchedModel, "dfa", c.automataAlphabet(switchedModel));
  assert.equal(switchedReport.valid, false);
  assert.match(switchedReport.errors.join(" "), /Unicode mode/);
  c.setAllLabelModes("latex");
  switchedModel = c.automataBuildModel();
  assert.equal(c.automataAnalyze(switchedModel, "dfa", c.automataAlphabet(switchedModel)).valid, true);
  c.nodes[0].text = "$q_{12}$";
  c.setObjectLabelMode(c.nodes[0], "typst");
  switchedModel = c.automataBuildModel();
  switchedReport = c.automataAnalyze(switchedModel, "dfa", c.automataAlphabet(switchedModel));
  assert.match(switchedReport.errors.join(" "), /State 1:.*LaTeX subscript/);
  c.setObjectLabelMode(c.nodes[0], "latex");
  assert.equal(c.automataAnalyze(c.automataBuildModel(), "dfa", c.automataAlphabet(c.automataBuildModel())).valid, true);
  const latexArrow = c.links.find((link) => link.text.includes("setminus"));
  c.setObjectLabelMode(latexArrow, "typst");
  switchedModel = c.automataBuildModel();
  assert.match(c.automataAnalyze(switchedModel, "dfa", c.automataAlphabet(switchedModel)).errors.join(" "), /Arrow .*LaTeX/);
  c.setObjectLabelMode(latexArrow, "latex");
  assert.equal(c.automataAnalyze(c.automataBuildModel(), "dfa", c.automataAlphabet(c.automataBuildModel())).valid, true);
  c.automataCreateWorkspace("Typst switch", generated, ["a", "b", "o"], "typst");
  c.setAllLabelModes("latex");
  switchedModel = c.automataBuildModel();
  switchedReport = c.automataAnalyze(switchedModel, "dfa", c.automataAlphabet(switchedModel));
  assert.equal(switchedReport.valid, false);
  assert.match(switchedReport.errors.join(" "), /Typst math/);
  c.setAllLabelModes("typst");
  switchedModel = c.automataBuildModel();
  assert.equal(c.automataAnalyze(switchedModel, "dfa", c.automataAlphabet(switchedModel)).valid, true);
  const atomic = {
    type: "dfa", nodes: [{ name: "q0" }, { name: "q1" }], starts: [0],
    edges: ["alpha", "beta", "x"].flatMap((symbol) => [
      { from: 0, to: symbol === "alpha" ? 0 : 1, symbol },
      { from: 1, to: 1, symbol },
    ]),
  };
  c.automataCreateWorkspace("Atomic symbols", atomic, ["alpha", "beta", "x"], "typst");
  assert.equal(c.Workspace.loadActive().links.find((link) => link.type === "Link").text,
    '$Sigma without {"alpha"}$');
  const atomicModel = c.automataBuildModel();
  assert.equal(c.automataAnalyze(atomicModel, "dfa", c.automataAlphabet(atomicModel)).valid, true);
  assert.deepEqual(
    Array.from(atomicModel.edges, (edge) => `${edge.from}/${edge.symbol}/${edge.to}`).sort(),
    atomic.edges.map((edge) => `${edge.from}/${edge.symbol}/${edge.to}`).sort(),
  );
  const mealy = {
    type: "mealy", nodes: [{ name: "q0" }], starts: [0],
    edges: [{ from: 0, to: 0, symbol: "α/accept" }, { from: 0, to: 0, symbol: "β/reject" }],
  };
  for (const mode of ["latex", "typst", "lean4"]) {
    c.automataCreateWorkspace("Greek Mealy", mealy, ["α", "β"], mode);
    const data = c.Workspace.loadActive();
    assert.equal(data.links[1].text, mode === "latex" ? String.raw`$\alpha/accept,\beta/reject$`
      : mode === "typst" ? "$alpha/accept,beta/reject$" : "α/accept,β/reject");
    const model = c.automataBuildModel();
    assert.equal(c.automataAnalyze(model, "mealy", c.automataAlphabet(model)).valid, true);
    assert.deepEqual(Array.from(model.edges, (edge) => edge.symbol), ["α/accept", "β/reject"]);
  }
  for (const mode of ["latex", "typst"]) {
    for (const symbol of ["#", "$", "%", "&", "_", "alpha"]) {
      const text = c.automataGeneratedTransitionLabel(symbol, mode, "dfa");
      const tokens = c.automataTransitionLabelTokens({ text, labelMode: mode });
      assert.deepEqual(Array.from(c.automataExpandSymbolToken(tokens[0], [symbol])), [symbol], `${mode}: ${text}`);
      const displayed = Array.from(c.labelSegments(text, mode), (part) => part.t).join("");
      assert.equal(displayed, symbol, `${mode}: ${text}`);
    }
  }
});

test("regex output preference can use a preset, NFA, or DFA", () => {
  const example = { mode: "dfa" };

  assert.equal(context.fsmRegexExampleOutputMode(example, "suggested"), "dfa");
  assert.equal(context.fsmRegexExampleOutputMode(example, "nfa"), "nfa");
  assert.equal(context.fsmRegexExampleOutputMode(example, "dfa"), "dfa");
  assert.equal(context.fsmRegexExampleOutputMode(example, "dfa_minimized"), "dfa_minimized");
  assert.equal(context.fsmRegexExampleOutputMode({}, "dfa_minimized"), "dfa_minimized");
});

test("regex example catalog stays within backend conversion limits", () => {
  assert.ok(context.FSM_REGEX_EXAMPLES.length >= 20);
  for (const example of context.FSM_REGEX_EXAMPLES) {
    assert.ok(example.states > 0 && example.states <= 512, example.name);
    assert.ok(example.transitions >= 0 && example.transitions <= 2048, example.name);
    assert.equal(typeof example.regex, "string");
  }
});
