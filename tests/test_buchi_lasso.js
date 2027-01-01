"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const context = {};
for (const file of ["src/main/automata.js", "src/main/omega.js"]) {
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), context, { filename: file });
}
const machine = (edges, accepts = [1], starts = [0]) => ({
  nodes: [{}, {}], starts, accepts,
  edges: edges.map(([from, symbol, to]) => ({ from, symbol, to })),
});

test("Büchi lasso requires an accepting state on a reachable cycle", () => {
  assert.equal(context.automataBuchiAcceptsLasso(machine([[0, "a", 1], [1, "b", 0]]), [], ["a", "b"]), true);
  assert.equal(context.automataBuchiAcceptsLasso(machine([[0, "a", 1], [1, "a", 0]]), [], ["a"]), true);
  assert.equal(context.automataBuchiAcceptsLasso(machine([[0, "a", 1], [1, "a", 0]]), [], ["b"]), false);
  assert.equal(context.automataBuchiAcceptsLasso(machine([[0, "a", 1], [1, "a", 0]], [1]), ["a"], ["b"]), false);
  assert.equal(context.automataBuchiAcceptsLasso(machine([[0, "a", 1], [1, "a", 0]], []), [], ["a"]), false);
});

test("a transient accepting state is not enough, but nondeterministic accepting runs count", () => {
  const transient = machine([[0, "a", 1], [1, "a", 0], [0, "b", 0]]);
  assert.equal(context.automataBuchiAcceptsLasso(transient, ["a", "a"], ["b"]), false);
  const branching = machine([[0, "a", 0], [0, "a", 1], [1, "a", 1]]);
  assert.equal(context.automataBuchiAcceptsLasso(branching, [], ["a"]), true);
});

test("invalid lassos and epsilon transitions fail explicitly", () => {
  assert.throws(() => context.automataBuchiAcceptsLasso(machine([]), [], []), /nonempty repeating loop/);
  assert.throws(() => context.automataBuchiAcceptsLasso(machine([[0, "ε", 1]]), [], ["a"]), /non-epsilon/);
  assert.throws(() => context.automataBuchiAcceptsLasso(machine([[0, "a", 2]]), [], ["a"]), /valid endpoints/);
  assert.throws(() => context.automataBuchiAcceptsLasso(machine([]), [], Array(50001).fill("a")), /too large/);
});

test("co-Büchi can avoid bad states in a subcycle of a reachable SCC", () => {
  const m = machine([[0, "a", 0], [0, "a", 1], [1, "a", 0]], [0]);
  assert.equal(context.automataOmegaAcceptsLasso(m, [], ["a"], "cobuchi"), true);
  m.edges = m.edges.filter((edge) => edge.from !== edge.to);
  assert.equal(context.automataOmegaAcceptsLasso(m, [], ["a"], "cobuchi"), false);
  assert.equal(context.automataOmegaAcceptsLasso(m, [], ["b"], "cobuchi"), false);
});

test("minimum-even parity may choose an accepting subcycle", () => {
  const m = machine([[0, "a", 0], [0, "a", 1], [1, "a", 0]]);
  m.nodes = [{ name: "q0/2" }, { name: "q1/1" }];
  assert.equal(context.automataOmegaAcceptsLasso(m, [], ["a"], "parity"), true);
  m.edges = m.edges.filter((edge) => edge.from !== edge.to);
  assert.equal(context.automataOmegaAcceptsLasso(m, [], ["a"], "parity"), false);
  m.nodes[1].name = "q1/0";
  assert.equal(context.automataOmegaAcceptsLasso(m, [], ["a"], "parity"), true);
});

test("Rabin and Streett use E/F pairs, including smaller accepting subcycles", () => {
  const m = machine([[0, "a", 0], [0, "a", 1], [1, "a", 0]]);
  m.nodes = [{ name: "q0/F1" }, { name: "q1/E1" }];
  assert.equal(context.automataOmegaAcceptsLasso(m, [], ["a"], "rabin"), true);
  assert.equal(context.automataOmegaAcceptsLasso(m, [], ["a"], "streett"), true);
  m.nodes[0].name = "q0/-";
  assert.equal(context.automataOmegaAcceptsLasso(m, [], ["a"], "rabin"), false);
  assert.equal(context.automataOmegaAcceptsLasso(m, [], ["a"], "streett"), true);
  m.edges = m.edges.filter((edge) => edge.from !== edge.to);
  assert.equal(context.automataOmegaAcceptsLasso(m, [], ["a"], "streett"), false);
  m.nodes[1].name = "q1/-";
  assert.equal(context.automataOmegaAcceptsLasso(m, [], ["a"], "rabin"), false);
  assert.equal(context.automataOmegaAcceptsLasso(m, [], ["a"], "streett"), true);
});

test("omega acceptance annotations reject invalid values", () => {
  const m = machine([[0, "a", 0]]);
  for (const label of ["q0", "q0/-1", "q0/32", "q0/01", "q0/2.5"]) {
    m.nodes = [{ name: label }, { name: "q1/0" }];
    assert.throws(() => context.automataParseOmegaAcceptance(m, "parity"), /priority|priorities/i);
  }
  for (const label of ["q0", "q0/", "q0/E0", "q0/F33", "q0/E1|E1", "q0/E1||F1"]) {
    m.nodes = [{ name: label }, { name: "q1/-" }];
    assert.throws(() => context.automataParseOmegaAcceptance(m, "rabin"), /memberships/i);
  }
});

test("omega lasso decisions match an exhaustive recurrent-set oracle on small nondeterministic graphs", () => {
  let seed = 41;
  function random() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed; }
  for (let trial = 0; trial < 80; trial++) {
    const edges = [];
    for (let from = 0; from < 3; from++) {
      for (let to = 0; to < 3; to++) if (random() % 3 === 0) edges.push({ from, to, symbol: "a" });
    }
    const priorities = Array.from({ length: 3 }, () => random() % 4);
    const membership = Array.from({ length: 3 }, () => random() % 16);
    const accepting = Array.from({ length: 3 }, (_, i) => i).filter(() => random() % 2 === 0);
    const reachable = new Set([0]);
    for (let i = 0; i < 3; i++) edges.forEach(({ from, to }) => { if (reachable.has(from)) reachable.add(to); });
    const recurrent = [];
    for (let mask = 1; mask < 8; mask++) {
      const states = [0, 1, 2].filter((i) => mask & (1 << i));
      if (!states.every((i) => reachable.has(i))) continue;
      const paths = states.map((from) => {
        const found = new Set();
        let queue = [from];
        for (let i = 0; i < queue.length; i++) {
          edges.filter((e) => e.from === queue[i] && states.includes(e.to)).forEach((e) => {
            if (!found.has(e.to)) { found.add(e.to); queue.push(e.to); }
          });
        }
        return found;
      });
      if (paths.every((found) => states.every((i) => found.has(i)))) recurrent.push(states);
    }
    const has = (states, bit) => states.some((s) => membership[s] & bit);
    const expected = {
      buchi: (s) => s.some((i) => accepting.includes(i)),
      cobuchi: (s) => s.every((i) => accepting.includes(i)),
      parity: (s) => Math.min(...s.map((i) => priorities[i])) % 2 === 0,
      rabin: (s) => (!has(s, 1) && has(s, 2)) || (!has(s, 4) && has(s, 8)),
      streett: (s) => (!has(s, 1) || has(s, 2)) && (!has(s, 4) || has(s, 8)),
    };
    for (const type of Object.keys(expected)) {
      const nodes = [0, 1, 2].map((i) => {
        if (type === "parity") return { name: `q${i}/${priorities[i]}` };
        if (type !== "rabin" && type !== "streett") return { name: `q${i}` };
        const names = ["E1", "F1", "E2", "F2"].filter((_, bit) => membership[i] & (1 << bit));
        return { name: `q${i}/${names.join("|") || "-"}` };
      });
      const model = { nodes, starts: [0], accepts: accepting, edges };
      assert.equal(context.automataOmegaAcceptsLasso(model, [], ["a"], type),
        recurrent.some(expected[type]), `trial ${trial}, ${type}`);
    }
  }
});
