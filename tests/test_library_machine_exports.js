"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { pathToFileURL } = require("node:url");

const context = {};
for (const file of ["src/main/automata.js", "src/main/import_ui.js", "src/export_as/library_machines.js"]) {
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), context, { filename: file });
}

const dfa = {
  nodes: [{}, {}], starts: [0], accepts: [1],
  edges: [
    { from: 0, to: 1, symbol: "a" }, { from: 1, to: 0, symbol: "a" },
  ],
};

test("library source snapshots round-trip without evaluating source", () => {
  const snapshot = JSON.stringify({ nodes: [{ text: "q₀\u2028\u2029" }], links: [], automataAlphabet: "a" });
  let restored;
  Object.assign(context, {
    nodes: [], links: [], flushHistory() {}, deserializeState: (data) => { restored = data; },
    refreshAutomataPanel() {}, saveBackup() {}, draw() {}, commitHistory() {}, showToast() {},
  });
  for (const exporter of [new context.ExportAsXState(), new context.ExportAsPynini(), new context.ExportAsAutomataLib()]) {
    const source = exporter.convert(dfa, "dfa", ["a"], snapshot);
    assert.deepEqual(JSON.parse(context.extractFsmData(source)), JSON.parse(snapshot));
    assert.equal(context.importDiagramFromText(source + "\nTHIS MUST NOT EXECUTE"), true);
    assert.deepEqual(JSON.parse(JSON.stringify(restored)), JSON.parse(snapshot));
  }
});

test("unsupported native machine types and symbols are rejected", () => {
  assert.throws(() => new context.ExportAsXState().convert(dfa, "nfa", ["a"]), /DFA only/);
  assert.throws(() => new context.ExportAsXState().convert(dfa, "mealy", ["a"]), /DFA only/);
  for (const symbol of ["*", "foo.*", "xstate.done"]) {
    assert.throws(() => new context.ExportAsXState().convert(dfa, "dfa", [symbol]), /reserved/);
  }
  assert.throws(() => new context.ExportAsAutomataLib().convert(dfa, "moore", ["a"]), /DFA and NFA only/);
  assert.throws(() => new context.ExportAsAutomataLib().convert(dfa, "dfa", ["ab"]), /one Unicode character/);
});

let xstate;
try { xstate = require.resolve("xstate"); } catch (error) {
  if (error.code !== "MODULE_NOT_FOUND") throw error;
}

test("XState v5 preserves accepting states and outgoing transitions", { skip: !xstate && "optional xstate package unavailable" }, async () => {
  const source = new context.ExportAsXState().convert(dfa, "dfa", ["a"], JSON.stringify({ nodes: [{ text: "\u2028" }], links: [] }));
  const resolved = source.replace("'xstate'", JSON.stringify(pathToFileURL(xstate).href));
  const { machine } = await import("data:text/javascript;base64," + Buffer.from(resolved).toString("base64"));
  const { createActor } = require(xstate);
  const actor = createActor(machine).start();
  assert.equal(actor.getSnapshot().hasTag("accepting"), false);
  actor.send({ type: "a" });
  assert.equal(actor.getSnapshot().hasTag("accepting"), true);
  actor.send({ type: "a" });
  assert.equal(actor.getSnapshot().hasTag("accepting"), false);
  actor.stop();
});

test("XState handles literal special-property and Unicode event names", { skip: !xstate && "optional xstate package unavailable" }, async () => {
  const symbols = ["__proto__", "constructor", "α", "a.b"];
  const model = {
    nodes: [{}, {}], starts: [0], accepts: [1],
    edges: symbols.map((symbol) => ({ from: 0, to: 1, symbol })),
  };
  const source = new context.ExportAsXState().convert(model, "dfa", symbols);
  const resolved = source.replace("'xstate'", JSON.stringify(pathToFileURL(xstate).href));
  const { machine } = await import("data:text/javascript;base64," + Buffer.from(resolved).toString("base64"));
  const { createActor } = require(xstate);
  for (const symbol of symbols) {
    const actor = createActor(machine).start();
    actor.send({ type: symbol });
    assert.equal(actor.getSnapshot().hasTag("accepting"), true, symbol);
    actor.stop();
  }
});
