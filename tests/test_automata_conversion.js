"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const c = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src/main/automata.js"), "utf8"), c);

function model(type) {
  const nfa = type === "nfa";
  const outputs = nfa ? ["accept", "accept", "reject"] : ["accept", "reject"];
  const edges = nfa
    ? [{ from: 0, to: 1, symbol: "ε" }, { from: 1, to: 2, symbol: "a" }, { from: 2, to: 1, symbol: "a" }]
    : [{ from: 0, to: 1, symbol: type === "mealy" ? "a/reject" : "a" },
      { from: 1, to: 0, symbol: type === "mealy" ? "a/accept" : "a" }];
  const accepts = nfa ? [1] : type === "dfa" ? [0] : [];
  return {
    nodes: outputs.map((output, id) => ({ id, name: "q" + id, output, accepting: accepts.includes(id) })),
    starts: [0], accepts, edges,
  };
}

function convert(source, target, original) {
  c.automataBuildModel = () => original;
  c.automataSelectedType = () => source;
  c.automataAlphabet = () => ["a"];
  c.document = { getElementById: () => ({ value: target }) };
  c.automataCreateWorkspace = (_, generated) => { c.generated = generated; };
  c.refreshAutomataPanel = () => {};
  c.generated = null;
  c.automataConvertMachine();
  return c.generated;
}

function run(machine, type, word) {
  const outgoing = (states, symbol) => machine.edges
    .filter((edge) => states.includes(edge.from) && c.automataTransitionParts(edge.symbol, type).symbol === symbol);
  function closure(states) {
    let result = [...states];
    for (let i = 0; i < result.length; i++) {
      for (const edge of outgoing([result[i]], "ε")) if (!result.includes(edge.to)) result.push(edge.to);
    }
    return result;
  }
  let states = type === "nfa" ? closure(machine.starts) : [...machine.starts];
  const output = type === "moore" ? [c.automataMooreParts(machine.nodes[states[0]].name).output] : [];
  for (const symbol of word) {
    const edges = outgoing(states, symbol);
    if (type === "mealy") output.push(c.automataTransitionParts(edges[0].symbol, type).output);
    states = edges.map((edge) => edge.to);
    if (type === "nfa") states = closure(states);
    if (type === "moore") output.push(c.automataMooreParts(machine.nodes[states[0]].name).output);
  }
  return { accepted: states.some((state) => machine.accepts.includes(state)), output };
}

test("all machine conversions preserve their documented input and output semantics", () => {
  for (const source of ["dfa", "nfa", "moore", "mealy"]) {
    for (const target of ["dfa", "nfa", "moore", "mealy"]) {
      const generated = convert(source, target, model(source));
      assert.ok(generated, `${source} → ${target}: ${c.automataStatusMessage}`);
      for (const word of ["", "a", "aa", "aaa"]) {
        const actual = run(generated, target, word);
        const expectedOutputs = [...word].map((_, index) => index % 2 === 0 ? "reject" : "accept");
        if (target === "dfa" || target === "nfa") {
          const expected = word.length === 0 && source === "mealy" ? false : word.length % 2 === 0;
          assert.equal(actual.accepted, expected, `${source} → ${target}, ${JSON.stringify(word)}`);
        } else if (target === "mealy") {
          assert.deepEqual(actual.output, expectedOutputs, `${source} → ${target}, ${JSON.stringify(word)}`);
        } else {
          const initial = source === "mealy" ? "∅" : "accept";
          assert.deepEqual(actual.output, [initial, ...expectedOutputs], `${source} → ${target}, ${JSON.stringify(word)}`);
        }
      }
      if (target === "mealy" && source !== "mealy") {
        assert.match(c.automataStatusMessage, /initial|empty word/i);
      }
    }
  }
});

test("machine conversion refuses to discard nonzero or invalid weights", () => {
  const source = model("dfa");
  source.edges[0].weight = "1.5";
  assert.equal(convert("dfa", "nfa", source), null);
  assert.match(c.automataStatusMessage, /cannot preserve non-zero weights/i);
  source.edges[0].weight = "bad";
  assert.equal(convert("dfa", "nfa", source), null);
  assert.match(c.automataStatusMessage, /finite numeric weights/i);
});

test("arbitrary transducer outputs are preserved, but only accept marks an accepting state", () => {
  for (const source of ["mealy", "moore"]) {
    const original = model(source);
    original.nodes[0].output = "x";
    original.nodes[1].output = "y";
    if (source === "mealy") {
      original.edges[0].symbol = "a/y";
      original.edges[1].symbol = "a/x";
    }
    const acceptor = convert(source, "dfa", original);
    for (const word of ["", "a", "aa"]) assert.equal(run(acceptor, "dfa", word).accepted, false);
    const target = source === "mealy" ? "moore" : "mealy";
    const converted = convert(source, target, original);
    const result = run(converted, target, "aa").output;
    assert.deepEqual(result, target === "moore" ? ["∅", "y", "x"] : ["y", "x"]);
  }
});

test("generated machines are stored completely before switching, and failed saves abort", () => {
  let canSave = false, stored = null, switched = false;
  const fields = { "automata-type": {}, "automata-alphabet": {} };
  const ctx = {
    pageWidthPx: () => 800, pageHeightPx: () => 600, MAX_PAGES: 10,
    nodeRadius: 30, styleStateFontSize: 16, pageMargins: { left: 0, right: 0, top: 0, bottom: 0 },
    PX_PER_INCH: 96, flushHistory() {}, saveBackup: () => canSave,
    getStyle: () => ({}), pageSizeKey: "letter", pagesLayOutHorizontally: () => false,
    pageMarginsForExport: () => ({}), constrainToMargins: false,
    Workspace: {
      createWithData: (name, data) => { stored = { name, data }; return "new"; },
      switchTo: () => { switched = true; },
    },
    deserializeState() {}, History: { reset() {} }, snapshotJSON: () => "{}", draw() {},
    document: { getElementById: (id) => fields[id] }, refreshAutomataPanel() {},
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src/main/automata.js"), "utf8"), ctx);
  const generated = { type: "dfa", nodes: [{ name: "q0" }], starts: [0], edges: [] };
  assert.throws(() => ctx.automataCreateWorkspace("Generated", generated, ["a"]), /could not be saved/);
  assert.equal(stored, null);
  assert.equal(switched, false);
  canSave = true;
  ctx.automataCreateWorkspace("Generated", generated, ["a"]);
  assert.equal(stored.data.nodes.length, 1);
  assert.equal(stored.data.links.length, 1);
  assert.equal(stored.data.automataType, "dfa");
  assert.equal(stored.data.automataAlphabet, "a");
  assert.equal(switched, true);
});

test("regex Lean verification is unavailable for minimized DFA and during a check", () => {
  const fields = {
    "automata-regex-lean": {}, "automata-regex-syntax": { value: "theory" },
    "automata-regex-mode": { value: "dfa_minimized" },
  };
  const ctx = { document: { getElementById: (id) => fields[id] } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src/main/automata.js"), "utf8"), ctx);
  ctx.syncRegexLeanButton();
  assert.equal(fields["automata-regex-lean"].disabled, true);
  assert.match(fields["automata-regex-lean"].title, /does not verify minimization/);
  fields["automata-regex-mode"].value = "dfa";
  ctx.regexLeanChecking = true;
  ctx.syncRegexLeanButton();
  assert.equal(fields["automata-regex-lean"].disabled, true);
  ctx.regexLeanChecking = false;
  ctx.syncRegexLeanButton();
  assert.equal(fields["automata-regex-lean"].disabled, false);
});

test("generated LaTeX alphabet shorthands expand to the original transition symbols", () => {
  const alphabet = ["a", "b", "o", "x", "y"];
  for (const symbols of [["a", "b", "x"], alphabet]) {
    const formatted = c.automataFormatSymbolSet(symbols, alphabet);
    const latex = c.automataGeneratedTransitionLabel(formatted, "latex", "dfa");
    assert.equal(latex, symbols.length === alphabet.length
      ? String.raw`$\Sigma$` : String.raw`$\Sigma \setminus \{o,y\}$`);
    const tokens = c.automataSplitLabel(latex);
    assert.equal(tokens.length, 1);
    assert.deepEqual(Array.from(c.automataExpandSymbolToken(tokens[0], alphabet)), symbols);
    assert.equal(c.automataGeneratedTransitionLabel(formatted, "typst", "dfa"), symbols.length === alphabet.length
      ? "$Sigma$" : "$Sigma without {o,y}$");
    assert.equal(c.automataGeneratedTransitionLabel(formatted, "lean4", "dfa"), formatted);
  }
  assert.deepEqual(Array.from(c.automataExpandSymbolToken("Σ ∖ {o,y}", alphabet)), ["a", "b", "x"]);
  assert.equal(c.automataGeneratedTransitionLabel("a/accept", "latex", "mealy"), "a/accept");
});
