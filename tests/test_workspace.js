"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const pako = require("../www/vendor/pako/pako.min.js");

function createWorkspace(options = {}) {
  const values = options.values || new Map();
  const context = {
    console: { error() {} },
    pako, btoa, atob,
    localStorage: {
      getItem: (key) => values.has(key) ? values.get(key) : null,
      setItem: (key, value) => {
        if (options.fail && options.fail(key)) throw options.error;
        if (options.limit != null) {
          const used = Array.from(values, ([k, v]) => k.length + v.length).reduce((a, b) => a + b, 0);
          const old = values.has(key) ? key.length + values.get(key).length : 0;
          if (used - old + key.length + String(value).length > options.limit) {
            throw Object.assign(new Error("quota"), { name: "QuotaExceededError" });
          }
        }
        values.set(key, String(value));
      },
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

test("example creation reports storage errors without changing the existing workspace", () => {
  for (const [name, message] of [
    ["QuotaExceededError", /storage is full.*Reduce storage use/],
    ["SecurityError", /storage is blocked/],
    ["UnknownError", /browser console/],
  ]) {
    for (const failingKey of ["fsm_data_", "fsm_workspace"]) {
      const options = {};
      const workspace = createWorkspace(options);
      const originalId = workspace.getActiveId();
      workspace.saveActive(diagram("existing"));
      options.error = Object.assign(new Error("storage failure"), { name });
      options.fail = (key) => key.startsWith(failingKey);

      assert.throws(() => workspace.createWithData("Example", diagram("example")), message);
      assert.deepEqual(Array.from(workspace.list(), (fsm) => fsm.id), [originalId]);
      assert.equal(workspace.getActiveId(), originalId);
      assert.equal(workspace.loadActive().nodes[0].text, "existing");
      assert.equal(workspace.exportAll().fsms.length, 1);
    }
  }
});

test("compressed workspace imports and exports preserve complete Unicode diagrams", () => {
  const values = new Map();
  const workspace = createWorkspace({ values });
  const data = diagram("q₀ ε 😀");
  data.extra = { text: "literal fsm-deflate-v1: {\\\"name\\\"}" };
  data.nodes = Array.from({ length: 60 }, (_, i) => ({ ...data.nodes[0], x: i }));
  const id = workspace.createWithData("Example", data);

  assert.match(values.get("fsm_data_" + id), /^fsm-deflate-v1:/);
  assert.ok(values.get("fsm_data_" + id).length < JSON.stringify(data).length);
  workspace.switchTo(id);
  assert.equal(JSON.stringify(workspace.loadActive()), JSON.stringify(data));
  assert.equal(JSON.stringify(workspace.exportAll().fsms[1].data), JSON.stringify(data));
});

test("storage reduction preserves existing diagrams and reports invalid data", () => {
  const values = new Map();
  const workspace = createWorkspace({ values });
  const first = workspace.getActiveId();
  const data = diagram("q₀");
  data.nodes = Array.from({ length: 60 }, (_, i) => ({ ...data.nodes[0], x: i }));
  const raw = JSON.stringify(data);
  values.set("fsm_data_" + first, raw);

  const result = workspace.compact();
  assert.equal(result.count, 1);
  assert.ok(result.saved > 0);
  assert.equal(JSON.stringify(workspace.loadActive()), raw);
  assert.equal(workspace.compact().count, 0);

  values.set("fsm_data_" + first, '{"nodes":');
  assert.throws(() => workspace.compact(), /JSON/);
  assert.equal(values.get("fsm_data_" + first), '{"nodes":');
  assert.throws(() => workspace.loadActive(), /invalid/);
});

test("corrupt compressed snapshots cannot be replaced with an empty FSM", () => {
  const values = new Map();
  const workspace = createWorkspace({ values });
  const key = "fsm_data_" + workspace.getActiveId();
  values.set(key, "fsm-deflate-v1:not-valid");
  assert.throws(() => workspace.loadActive(), /could not be decompressed/);
  assert.equal(values.get(key), "fsm-deflate-v1:not-valid");
});

test("full legacy workspace can be reduced without losing diagrams, then accept an example", () => {
  const values = new Map(), options = { values };
  const workspace = createWorkspace(options);
  const data = diagram("q₀ 😀");
  data.nodes = Array.from({ length: 100 }, (_, i) => ({ ...data.nodes[0], x: i }));
  const second = workspace.createWithData("Second", data);
  const first = workspace.getActiveId();
  values.set("fsm_data_" + first, JSON.stringify(data));
  values.set("fsm_data_" + second, JSON.stringify(data));
  const before = JSON.stringify(workspace.exportAll());
  options.limit = Array.from(values, ([k, v]) => k.length + v.length).reduce((a, b) => a + b, 0) + 10;

  assert.throws(() => workspace.createWithData("Example", data), /storage is full/);
  assert.equal(JSON.stringify(workspace.exportAll()), before);
  assert.equal(workspace.compact().count, 2);
  assert.equal(JSON.stringify(workspace.exportAll()), before);
  workspace.createWithData("Example", data);
  assert.equal(workspace.list().length, 3);
});

test("failed quota-limited workspace import removes partial imports", () => {
  const values = new Map(), options = { values };
  const workspace = createWorkspace(options);
  const data = diagram("q₀");
  data.nodes = Array.from({ length: 100 }, (_, i) => ({ ...data.nodes[0], x: i }));
  const before = JSON.stringify(workspace.exportAll());
  let writes = 0;
  options.error = Object.assign(new Error("quota"), { name: "QuotaExceededError" });
  options.fail = (key) => key.startsWith("fsm_data_") && ++writes === 2;

  assert.throws(() => workspace.importAll({
    format: "fsm-workspace", version: 1,
    fsms: [{ name: "One", data }, { name: "Two", data }],
  }), /storage is full/);
  assert.equal(writes, 2);
  assert.equal(JSON.stringify(workspace.exportAll()), before);
  assert.equal(Array.from(values.keys()).filter((key) => key.startsWith("fsm_data_")).length, 1);
});

test("failed active save and new FSM creation do not report success", () => {
  const options = {};
  const workspace = createWorkspace(options);
  workspace.saveActive(diagram("saved"));
  const before = JSON.stringify(workspace.exportAll());
  options.error = Object.assign(new Error("quota"), { name: "QuotaExceededError" });
  options.fail = (key) => key.startsWith("fsm_data_");

  assert.equal(workspace.saveActive(diagram("unsaved")), false);
  assert.throws(() => workspace.create(), /storage is full/);
  assert.equal(JSON.stringify(workspace.exportAll()), before);
});

test("autosave reports compression failures and prevents switching away", () => {
  const messages = [];
  const context = {
    console: { error() {} },
    localStorage: {},
    Workspace: {
      getActiveId: () => "active",
      saveActive: () => { throw new Error("Storage compression is unavailable."); },
    },
    showToast: (message) => messages.push(message),
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src/main/save.js"), "utf8"), context);
  context.serializeState = () => ({ nodes: [], links: [] });
  assert.equal(context.saveBackup(true), false);
  assert.match(messages[0], /compression is unavailable/);
});

test("storage reduction preserves earlier work if a later record is invalid", () => {
  const values = new Map();
  const workspace = createWorkspace({ values });
  const data = diagram("q₀");
  data.nodes = Array.from({ length: 60 }, (_, i) => ({ ...data.nodes[0], x: i }));
  const first = workspace.getActiveId();
  const second = workspace.createWithData("Second", data);
  values.set("fsm_data_" + first, JSON.stringify(data));
  values.set("fsm_data_" + second, '{"nodes":');
  assert.throws(() => workspace.compact(), /JSON/);
  assert.match(values.get("fsm_data_" + first), /^fsm-deflate-v1:/);
  assert.equal(JSON.stringify(workspace.loadActive()), JSON.stringify(data));
  assert.equal(values.get("fsm_data_" + second), '{"nodes":');
});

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
