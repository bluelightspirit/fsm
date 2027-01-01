"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const values = new Map();
const context = {
  localStorage: {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  },
};
for (const file of ["../src/main/workspace.js", "../src/main/examples.js"]) {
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
  assert.ok(example.data.nodes.every((node) => node.labelMode === "lean4"));
});

test("regex output preference can use a preset, NFA, or DFA", () => {
  const example = { mode: "dfa" };

  assert.equal(context.fsmRegexExampleOutputMode(example, "suggested"), "dfa");
  assert.equal(context.fsmRegexExampleOutputMode(example, "nfa"), "nfa");
  assert.equal(context.fsmRegexExampleOutputMode(example, "dfa"), "dfa");
});

test("regex example catalog stays within backend conversion limits", () => {
  assert.ok(context.FSM_REGEX_EXAMPLES.length >= 20);
  for (const example of context.FSM_REGEX_EXAMPLES) {
    assert.ok(example.states > 0 && example.states <= 512, example.name);
    assert.ok(example.transitions >= 0 && example.transitions <= 2048, example.name);
    assert.equal(typeof example.regex, "string");
  }
});
