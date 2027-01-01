"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function createWorkspace() {
  const values = new Map();
  const context = {
    localStorage: {
      getItem: (key) => values.has(key) ? values.get(key) : null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: (key) => values.delete(key),
    },
  };
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "../src/main/workspace.js"), "utf8"),
    context,
    { filename: "src/main/workspace.js" },
  );
  context.Workspace.init();
  return context.Workspace;
}

function diagram(name) {
  return {
    nodes: [{ x: 100, y: 100, text: name }],
    links: [],
    automataAlphabet: "a",
  };
}

test("workspace archives merge FSM data and uniquify duplicate names", () => {
  const workspace = createWorkspace();
  const originalId = workspace.getActiveId();
  workspace.rename(originalId, "Example");
  workspace.saveActive(diagram("original"));

  const count = workspace.importAll({
    format: "fsm-workspace",
    version: 1,
    fsms: [
      { name: "Example", data: diagram("imported one") },
      { name: "Second", data: diagram("imported two") },
    ],
  });

  assert.equal(count, 2);
  assert.equal(workspace.getActiveId(), originalId);
  assert.deepEqual(
    Array.from(workspace.list(), (fsm) => fsm.name),
    ["Example", "Example (2)", "Second"],
  );
  const archive = workspace.exportAll();
  assert.equal(archive.format, "fsm-workspace");
  assert.equal(archive.fsms.length, 3);
  assert.equal(archive.fsms[1].data.nodes[0].text, "imported one");
});

test("invalid workspace archives are rejected without changing the workspace", () => {
  const workspace = createWorkspace();
  const before = Array.from(workspace.list(), (fsm) => fsm.id);

  assert.throws(() => workspace.importAll({ format: "fsm-workspace", version: 2, fsms: [] }), /supported FSM workspace/);
  assert.throws(() => workspace.importAll({
    format: "fsm-workspace",
    version: 1,
    fsms: [{ name: "Bad", data: { nodes: [{ x: 1, y: 2 }], links: [{ type: "Link", nodeA: 0, nodeB: 3 }] } }],
  }), /does not exist/);
  assert.deepEqual(Array.from(workspace.list(), (fsm) => fsm.id), before);
});

test("bulk deletion leaves a valid empty workspace when every FSM is selected", () => {
  const workspace = createWorkspace();
  workspace.createWithData("Second", diagram("second"));
  const removed = workspace.removeMany(workspace.list().map((fsm) => fsm.id));

  assert.equal(removed, 2);
  assert.equal(workspace.list().length, 1);
  assert.equal(workspace.loadActive().nodes.length, 0);
});

test("workspace replacement switches to imported FSMs while append remains the default", () => {
  const workspace = createWorkspace();
  const originalId = workspace.getActiveId();
  workspace.rename(originalId, "Existing");

  workspace.importAll({
    format: "fsm-workspace",
    version: 1,
    fsms: [{ name: "Replacement", data: diagram("replacement") }],
  }, "replace");

  assert.deepEqual(Array.from(workspace.list(), (fsm) => fsm.name), ["Replacement"]);
  assert.notEqual(workspace.getActiveId(), originalId);
  assert.equal(workspace.loadActive().nodes[0].text, "replacement");
  assert.throws(() => workspace.importAll({
    format: "fsm-workspace",
    version: 1,
    fsms: [{ name: "Bad mode", data: diagram("x") }],
  }, "overwrite"), /append or replace/);
});
