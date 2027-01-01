"""Execute generated transducer scripts with both supported Python libraries."""
import json
import subprocess
import unittest

from tests.helpers import ROOT


EXPORT_SCRIPT = r"""
const fs = require("node:fs"), vm = require("node:vm");
const c = {};
for (const path of ["src/main/automata.js", "src/export_as/pyfoma.js", "src/export_as/pyformlang.js"]) {
  vm.runInNewContext(fs.readFileSync(path, "utf8"), c);
}
const request = JSON.parse(process.argv[1]);
console.log(JSON.stringify({
  pyfoma: new c.ExportAsPyFoma().toPyFoma(request.model, request.type, request.weighted),
  pyformlang: new c.ExportAsPyformlang().toPyformlang(request.model, request.type),
}));
"""


def export(model, kind, weighted=False):
    source = subprocess.check_output(
        ["node", "-e", EXPORT_SCRIPT, json.dumps({"model": model, "type": kind, "weighted": weighted})],
        cwd=ROOT, text=True,
    )
    machines = {}
    for name, code in json.loads(source).items():
        scope = {}
        exec(compile(code, f"<generated {name}>", "exec"), scope)
        machines[name] = scope["myfst"] if "myfst" in scope else scope["machine"]
    return machines


class TransducerExports(unittest.TestCase):
    def test_weighted_nfa_minimum_matches_pyfoma(self):
        model = {
            "nodes": [{"finalWeight": "0"}, {"finalWeight": "3"}, {"finalWeight": "-1"}],
            "starts": [0], "accepts": [1, 2], "alphabet": ["a"],
            "edges": [
                {"from": 0, "to": 1, "symbol": "a", "weight": "1"},
                {"from": 0, "to": 2, "symbol": "ε", "weight": "0.5"},
                {"from": 2, "to": 2, "symbol": "a", "weight": "2"},
            ],
        }
        fst = export(model, "nfa", weighted=True)["pyfoma"]
        simulation = r"""
const fs = require("node:fs"), vm = require("node:vm"), c = {};
vm.runInNewContext(fs.readFileSync("src/main/simulation.js", "utf8"), c);
const model = JSON.parse(process.argv[1]);
console.log(JSON.stringify(c.automataMinimumWeightedCost(model, process.argv[2])));
"""
        for word in ("", "a", "aa"):
            result = json.loads(subprocess.check_output(
                ["node", "-e", simulation, json.dumps(model), word], cwd=ROOT, text=True,
            ))
            pyfoma_costs = [weight for _, weight in fst.apply(word, weights=True)]
            self.assertEqual(result["accepted"], bool(pyfoma_costs))
            if pyfoma_costs:
                self.assertAlmostEqual(float(result["costText"]), min(pyfoma_costs))

    def test_dfa_exports_preserve_acceptance_after_leaving_final_state(self):
        model = {
            "nodes": [{}, {}], "starts": [0], "accepts": [1],
            "edges": [
                {"from": 0, "to": 1, "symbol": "a"},
                {"from": 1, "to": 0, "symbol": "a"},
            ],
        }
        machines = export(model, "dfa")
        for word, accepted in (("", False), ("a", True), ("aa", False), ("aaa", True), ("b", False)):
            self.assertEqual(machines["pyformlang"].accepts(list(word)), accepted)
            self.assertEqual(bool(list(machines["pyfoma"].apply(word))), accepted)

    def test_literal_dot_is_not_a_pyfoma_wildcard(self):
        model = {
            "nodes": [{}, {}], "starts": [0], "accepts": [1],
            "edges": [{"from": 0, "to": 1, "symbol": "."}],
        }
        for kind in ("dfa", "nfa"):
            with self.subTest(kind=kind):
                machines = export(model, kind)
                self.assertTrue(machines["pyformlang"].accepts(["."]))
                self.assertFalse(machines["pyformlang"].accepts(["z"]))
                self.assertEqual(list(machines["pyfoma"].apply(".", tokenize_outputs=True)), [[r"\."]])
                self.assertEqual(list(machines["pyfoma"].apply("z")), [])

    def test_literal_dot_in_transducer_input_and_output(self):
        for kind in ("mealy", "moore"):
            with self.subTest(kind=kind):
                model = {
                    "nodes": [{"output": "."}, {"output": "."}], "starts": [0], "accepts": [],
                    "edges": [{"from": 0, "to": 1, "symbol": "./." if kind == "mealy" else "."}],
                }
                machines = export(model, kind)
                self.assertEqual(list(machines["pyformlang"].translate(["."])), [["."] * (2 if kind == "moore" else 1)])
                self.assertEqual(list(machines["pyfoma"].apply("z")), [])
                outputs = list(machines["pyfoma"].apply(".", tokenize_outputs=True))
                self.assertEqual(outputs, [[r"\."] * (2 if kind == "moore" else 1)])

    def test_epsilon_nfa_exports_preserve_language_and_zero_weights(self):
        model = {
            "nodes": [{}, {}], "starts": [0], "accepts": [1],
            "edges": [
                {"from": 0, "to": 1, "symbol": "ε"},
                {"from": 1, "to": 1, "symbol": "a"},
            ],
        }
        machines = export(model, "nfa")
        for word in ("", "a", "aa"):
            self.assertTrue(machines["pyformlang"].accepts(list(word)))
            self.assertEqual(list(machines["pyfoma"].apply(word, weights=True)), [(word, 0.0)])
        self.assertFalse(machines["pyformlang"].accepts(["b"]))
        self.assertEqual(list(machines["pyfoma"].apply("b")), [])

    def test_nfa_preserves_nondeterministic_branches(self):
        model = {
            "nodes": [{}, {}, {}], "starts": [0], "accepts": [2],
            "edges": [
                {"from": 0, "to": 1, "symbol": "a"},
                {"from": 0, "to": 2, "symbol": "a"},
                {"from": 1, "to": 2, "symbol": "b"},
            ],
        }
        machines = export(model, "nfa")
        for word, accepted in (("", False), ("a", True), ("ab", True), ("b", False), ("aa", False)):
            self.assertEqual(machines["pyformlang"].accepts(list(word)), accepted)
            self.assertEqual(bool(list(machines["pyfoma"].apply(word))), accepted)

    def test_both_libraries_export_all_mealy_and_moore_outputs(self):
        for kind in ("mealy", "moore"):
            with self.subTest(kind=kind):
                model = {
                    "nodes": [{"output": "x"}, {"output": "y"}],
                    "starts": [0], "accepts": [],
                    "edges": [
                        {"from": 0, "to": 1, "symbol": "a/x" if kind == "mealy" else "a"},
                        {"from": 1, "to": 0, "symbol": "a/y" if kind == "mealy" else "a"},
                    ],
                }
                machines = export(model, kind)
                expected = {
                    "": [] if kind == "mealy" else ["x"],
                    "a": ["x"] if kind == "mealy" else ["x", "y"],
                    "aa": ["x", "y"] if kind == "mealy" else ["x", "y", "x"],
                }
                for word, tokens in expected.items():
                    self.assertEqual(list(machines["pyformlang"].translate(list(word))), [tokens])
                    self.assertEqual(list(machines["pyfoma"].apply(word, weights=True)), [("".join(tokens), 0.0)])
                self.assertEqual(list(machines["pyformlang"].translate(["b"])), [])
                self.assertEqual(list(machines["pyfoma"].apply("b")), [])

    def test_weighted_mealy_final_weights_apply_only_to_accept_outputs(self):
        model = {
            "nodes": [{"finalWeight": "0.7"}, {"finalWeight": "1.25"}],
            "starts": [0], "accepts": [],
            "edges": [
                {"from": 0, "to": 1, "symbol": "a/accept", "weight": "2.5"},
                {"from": 1, "to": 0, "symbol": "a/reject", "weight": "3"},
            ],
        }
        fst = export(model, "mealy", weighted=True)["pyfoma"]
        self.assertEqual(list(fst.apply("", weights=True)), [("", 0.0)])
        self.assertEqual(list(fst.apply("a", weights=True)), [("accept", 3.75)])
        self.assertEqual(list(fst.apply("aa", weights=True)), [("acceptreject", 5.5)])

    def test_weighted_moore_outputs_include_initial_and_reject_states(self):
        model = {
            "nodes": [{"output": "accept", "finalWeight": "0.8"}, {"output": "reject", "finalWeight": "4"}],
            "starts": [0], "accepts": [],
            "edges": [
                {"from": 0, "to": 1, "symbol": "a", "weight": "1"},
                {"from": 1, "to": 0, "symbol": "a", "weight": "2"},
            ],
        }
        fst = export(model, "moore", weighted=True)["pyfoma"]
        self.assertEqual(list(fst.apply("", weights=True)), [("accept", 0.8)])
        self.assertEqual(list(fst.apply("a", weights=True)), [("acceptreject", 1.0)])
        self.assertEqual(list(fst.apply("aa", weights=True)), [("acceptrejectaccept", 3.8)])


if __name__ == "__main__":
    unittest.main()
