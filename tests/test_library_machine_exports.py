"""Execute generated Pynini and automata-lib machines when their libraries are installed."""
import importlib.util
import json
import subprocess
import unittest

from tests.helpers import ROOT


EXPORT = r"""
const fs = require("node:fs"), vm = require("node:vm");
const c = {};
for (const f of ["src/main/automata.js", "src/export_as/library_machines.js"])
  vm.runInNewContext(fs.readFileSync(f, "utf8"), c);
const q = JSON.parse(process.argv[1]);
const exporter = q.backend === "pynini" ? new c.ExportAsPynini() : new c.ExportAsAutomataLib();
console.log(exporter.convert(q.model, q.type, q.alphabet));
"""


def export(backend, model, kind, alphabet):
    source = subprocess.check_output(
        ["node", "-e", EXPORT, json.dumps({"backend": backend, "model": model, "type": kind, "alphabet": alphabet})],
        cwd=ROOT, text=True,
    )
    scope = {}
    exec(compile(source, f"<generated {backend}>", "exec"), scope)
    return scope["machine"]


def paths(machine, inputs):
    """Read native symbol-table arcs; return output-token sequences for accepted paths."""
    input_table, output_table = machine.input_symbols(), machine.output_symbols()
    result, stack, visited = set(), [(machine.start(), 0, ())], set()
    while stack:
        state, index, output = stack.pop()
        key = (state, index, output)
        if key in visited:
            continue
        visited.add(key)
        if index == len(inputs) and float(machine.final(state)) != float("inf"):
            result.add(output)
        for arc in machine.arcs(state):
            if arc.ilabel == 0:
                next_index = index
            elif index < len(inputs) and input_table.find(arc.ilabel) == inputs[index]:
                next_index = index + 1
            else:
                continue
            next_output = output if arc.olabel == 0 else output + (output_table.find(arc.olabel),)
            stack.append((arc.nextstate, next_index, next_output))
    return result


@unittest.skipUnless(importlib.util.find_spec("automata"), "optional automata-lib is not installed")
class AutomataLibExports(unittest.TestCase):
    def test_dfa_and_epsilon_nfa_acceptance(self):
        for kind in ("dfa", "nfa"):
            edges = [{"from": 0, "to": 1, "symbol": "a"}, {"from": 1, "to": 1, "symbol": "a"}]
            if kind == "nfa":
                edges.append({"from": 0, "to": 1, "symbol": "ε"})
            model = {"nodes": [{}, {}], "starts": [0], "accepts": [1], "edges": edges}
            machine = export("automata", model, kind, ["a"])
            self.assertEqual(machine.accepts_input(""), kind == "nfa")
            self.assertTrue(machine.accepts_input("aa"))


@unittest.skipUnless(importlib.util.find_spec("pynini"), "optional Pynini is not installed")
class PyniniExports(unittest.TestCase):
    def test_dfa_preserves_nonaccepting_and_accepting_paths(self):
        model = {
            "nodes": [{}, {}], "starts": [0], "accepts": [1],
            "edges": [{"from": 0, "to": 1, "symbol": "<eps>"}, {"from": 1, "to": 0, "symbol": "<eps>"}],
        }
        machine = export("pynini", model, "dfa", ["<eps>"])
        self.assertEqual(paths(machine, []), set())
        self.assertEqual(paths(machine, ["<eps>"]), {("<eps>",)})
        self.assertEqual(paths(machine, ["<eps>", "<eps>"]), set())

    def test_nfa_preserves_epsilon_and_atomic_multichar_symbols(self):
        import pynini

        model = {
            "nodes": [{}, {}], "starts": [0], "accepts": [1],
            "edges": [{"from": 0, "to": 1, "symbol": "ε"}, {"from": 1, "to": 1, "symbol": "ab"}],
        }
        machine = export("pynini", model, "nfa", ["ab"])
        self.assertEqual(paths(machine, []), {()})
        self.assertEqual(paths(machine, ["ab", "ab"]), {("ab", "ab")})
        self.assertEqual(paths(machine, ["a", "b"]), set())
        query = pynini.Fst()
        start, end = query.add_state(), query.add_state()
        query.set_start(start)
        query.set_final(end)
        symbol_id = machine.input_symbols().find("ab")
        query.add_arc(start, pynini.Arc(symbol_id, symbol_id, pynini.Weight.one("tropical"), end))
        query.set_output_symbols(machine.input_symbols())
        composed = pynini.compose(query, machine)
        composed.connect()
        self.assertNotEqual(composed.start(), pynini.NO_STATE_ID)

    def test_moore_and_mealy_preserve_output_paths(self):
        for kind in ("moore", "mealy"):
            with self.subTest(kind=kind):
                model = {
                    "nodes": [{"output": "x"}, {"output": "y"}], "starts": [0], "accepts": [],
                    "edges": [
                        {"from": 0, "to": 1, "symbol": "a/x" if kind == "mealy" else "a"},
                        {"from": 1, "to": 0, "symbol": "a/y" if kind == "mealy" else "a"},
                    ],
                }
                machine = export("pynini", model, kind, ["a"])
                self.assertEqual(paths(machine, []), {("x",)} if kind == "moore" else {()})
                self.assertEqual(paths(machine, ["a", "a"]), {("x", "y", "x")} if kind == "moore" else {("x", "y")})
                self.assertEqual(paths(machine, ["b"]), set())
