"""Exercise generated right-linear grammars with their actual Python backends."""
import json
import os
import subprocess
import unittest
from importlib.util import find_spec

from pyformlang.regular_expression import PythonRegex
from pyfoma import FST
from tests.helpers import ROOT
from automata_integration import regex_to_automaton


EXPORT_SCRIPT = r"""
const fs = require("node:fs"), vm = require("node:vm");
const c = {};
vm.runInNewContext(fs.readFileSync("src/main/automata.js", "utf8"), c);
const request = JSON.parse(process.argv[1]);
const output = {textContent: "", hidden: true};
c.automataBuildModel = () => request.model;
c.automataSelectedType = () => request.type;
c.automataAlphabet = () => request.alphabet;
c.refreshAutomataPanel = () => {};
c.document = {getElementById: (id) => id === "automata-grammar" ? output : null};
const result = {};
for (const format of ["plain", "pyformlang", "pyfoma", "lean4"]) {
  c.automataShowRegularGrammar(format);
  result[format] = {text: output.textContent, status: c.automataStatusMessage};
}
const grammar = c.automataBuildType3Grammar(request.model, request.type);
result.grammar = grammar;
result.nfa = c.automataType3GrammarToNfa(grammar);
result.dfa = c.automataType3GrammarToDfa(grammar);
c.automataBuildModel = () => result.nfa;
c.automataSelectedType = () => "nfa";
for (const syntax of ["python", "pyfoma", "theory", "lean4"]) {
  c.automataShowRegex(syntax);
  result["regex_" + syntax] = {text: output.textContent, status: c.automataStatusMessage};
}
console.log(JSON.stringify(result));
"""


def graph(outputs, edges, accepting, kind="nfa"):
    return {
        "type": kind,
        "nodes": [{"id": i, "name": f"q{i}", "output": value, "accepting": i in accepting}
                  for i, value in enumerate(outputs)],
        "starts": [0], "accepts": accepting,
        "edges": [{"from": start, "to": end, "symbol": symbol} for start, end, symbol in edges],
    }


def exports(machine, alphabet):
    return json.loads(subprocess.check_output(
        ["node", "-e", EXPORT_SCRIPT, json.dumps({"model": machine, "type": machine["type"], "alphabet": alphabet})],
        cwd=ROOT, text=True,
    ))


def accepts(machine, word):
    def close(states):
        reached, todo = set(states), list(states)
        while todo:
            current = todo.pop()
            for edge in machine["edges"]:
                if edge["from"] == current and edge["symbol"] == "ε" and edge["to"] not in reached:
                    reached.add(edge["to"])
                    todo.append(edge["to"])
        return reached

    states = close(machine["starts"])
    for symbol in word:
        states = close({edge["to"] for edge in machine["edges"]
                        if edge["from"] in states and edge["symbol"] == symbol})
    return bool(states.intersection(machine["accepts"]))


def execute(source):
    scope = {}
    exec(compile(source, "<generated grammar>", "exec"), scope)
    return scope


class GrammarExports(unittest.TestCase):
    def test_round_trip_acceptors_grammars_and_regexes(self):
        cases = [
            ("epsilon branch and loop", graph(["", ""], [(0, 1, "ε"), (1, 1, "a")], [1]), ["a"],
             [([], True), (["a"], True), (["a", "a"], True), (["b"], False)]),
            ("epsilon only", graph([""], [], [0]), [],
             [([], True), (["a"], False)]),
            ("empty language", graph([""], [(0, 0, "a")], []), ["a"],
             [([], False), (["a"], False)]),
            ("regex punctuation", graph(["", ""], [(0, 1, "|")], [1]), ["|"],
             [([], False), (["|"], True), (["a"], False)]),
            ("literal dot", graph(["", ""], [(0, 1, ".")], [1]), ["."],
             [([], False), (["."], True), (["a"], False)]),
        ]
        from tests.helpers import accepts as accepts_text
        for name, machine, alphabet, samples in cases:
            with self.subTest(case=name):
                result = exports(machine, alphabet)
                cfg = execute(result["pyformlang"]["text"])["cfg"]
                fst = execute(result["pyfoma"]["text"])["fst"]
                if name == "empty language":
                    for syntax in ("python", "pyfoma", "theory"):
                        self.assertIn("not a compatible input regex", result["regex_" + syntax]["status"])
                        self.assertIn("notation only", result["regex_" + syntax]["text"])
                    self.assertTrue(result["regex_lean4"]["text"].endswith("Regex.empty"))
                else:
                    expressions = {
                        syntax: result["regex_" + syntax]["text"].split(": ", 1)[1]
                        for syntax in ("python", "pyfoma", "theory")
                    }
                    python_regex = PythonRegex(expressions["python"]).to_epsilon_nfa()
                    foma_regex = FST.re(expressions["pyfoma"])
                    generated = {syntax: regex_to_automaton({"regex": expression, "mode": "nfa", "syntax": syntax})
                                 for syntax, expression in expressions.items()}
                for word, expected in samples:
                    self.assertEqual(accepts(machine, word), expected, (name, word))
                    self.assertEqual(accepts(result["nfa"], word), expected, (name, word))
                    self.assertEqual(accepts(result["dfa"], word), expected, (name, word))
                    self.assertEqual(cfg.contains(word), expected, (name, word))
                    self.assertEqual(bool(list(fst.apply(word))), expected, (name, word))
                    if name != "empty language":
                        self.assertEqual(python_regex.accepts(word), expected, (name, word))
                        self.assertEqual(bool(list(foma_regex.apply(word))), expected, (name, word))
                        for automaton in generated.values():
                            self.assertEqual(accepts_text(automaton, "".join(word)), expected, (name, word))

    def test_terminals_are_atomic_across_cfg_and_fst_exports(self):
        for symbol in ("A", "Q0", "Q1", "QQ0", "a b", "a|b", "a->b", "a/b", ".", "'", "\\", '"', "\\'"):
            with self.subTest(symbol=symbol):
                result = exports(graph(["", ""], [(0, 1, symbol)], [1]), [symbol])
                cfg = execute(result["pyformlang"]["text"])["cfg"]
                fst = execute(result["pyfoma"]["text"])["fst"]
                for word, expected in (([], False), ([symbol], True), (["other"], False)):
                    self.assertEqual(cfg.contains(word), expected, word)
                    self.assertEqual(bool(list(fst.apply(word))), expected, word)

    def test_pyfoma_rejects_reserved_literal_dot_encoding(self):
        result = exports(graph(["", ""], [(0, 1, "\\.")], [1]), ["\\."])
        self.assertIn("cannot represent backslash-dot", result["pyfoma"]["status"])
        self.assertTrue(execute(result["pyformlang"]["text"])["cfg"].contains(["\\."]))

    def test_mealy_grammar_preserves_input_output_pairs_as_terminals(self):
        machine = graph([""], [(0, 0, "a/x")], [], "mealy")
        result = exports(machine, ["a"])
        cfg = execute(result["pyformlang"]["text"])["cfg"]
        fst = execute(result["pyfoma"]["text"])["fst"]
        for word, expected in (([], True), (["a/x"], True), (["a"], False)):
            self.assertEqual(cfg.contains(word), expected)
            self.assertEqual(bool(list(fst.apply(word))), expected)

    @unittest.skipUnless(os.environ.get("FSM_TEST_LEAN") == "1" and find_spec("pantograph"),
                         "set FSM_TEST_LEAN=1 and install requirements-lean.txt")
    def test_lean_grammar_sources_compile(self):
        from lean_integration import _compile_errors, _start_pantograph
        with _start_pantograph(["Init"]) as server:
            for machine in (graph([""], [], []), graph([""], [], [0]),
                            graph(["", ""], [(0, 1, "a|b")], [1])):
                result = exports(machine, ["a|b"])
                self.assertEqual(_compile_errors(server.check_compile(result["lean4"]["text"])), [])


if __name__ == "__main__":
    unittest.main()
