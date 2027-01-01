"""Compare equivalent regexes across the editor's actual backend paths."""
import runpy
import unittest
from importlib.util import find_spec
from pathlib import Path
from unittest.mock import patch

from automata_integration import _minimize_complete_dfa, regex_to_automaton


HARNESS = runpy.run_path(str(
    Path(__file__).parent / "pynini-pyfoma-pyformlang-lean4-automata_lib" / "regex_matrix_harness.py"
))


class RegexMatrix(unittest.TestCase):
    def test_production_minimized_dfa_languages_and_minimality(self):
        for case in HARNESS["project_cases"]():
            for syntax in HARNESS["PROJECT_SYNTAXES"]:
                with self.subTest(case=case.name, syntax=syntax):
                    original = HARNESS["compile_project_case"](case, syntax, "dfa")
                    minimized = HARNESS["compile_project_case"](case, syntax, "dfa_minimized")
                    states = [node["id"] for node in minimized["nodes"]]
                    self.assertEqual(minimized["type"], "dfa")
                    self.assertIsNone(HARNESS["distinguishing_word"](original, minimized))
                    self.assertEqual(minimized["alphabet"], original["alphabet"])
                    self.assertEqual(len(minimized["starts"]), 1)
                    self.assertCountEqual(
                        [(e["from"], e["symbol"]) for e in minimized["edges"]],
                        [(state, symbol) for state in states for symbol in minimized["alphabet"]],
                    )
                    reachable = set(minimized["starts"])
                    while True:
                        expanded = reachable | {e["to"] for e in minimized["edges"] if e["from"] in reachable}
                        if expanded == reachable:
                            break
                        reachable = expanded
                    self.assertEqual(reachable, set(states))
                    for index, state in enumerate(states):
                        for other in states[index + 1:]:
                            self.assertIsNotNone(HARNESS["distinguishing_word"](
                                {**minimized, "starts": [state]}, {**minimized, "starts": [other]}))

    def test_minimized_dfa_budget_and_output_limits(self):
        pattern = "[a-z][a-z][a-z]"
        minimized = regex_to_automaton({"regex": pattern, "syntax": "python", "mode": "dfa_minimized"})
        self.assertEqual((len(minimized["nodes"]), len(minimized["edges"])), (5, 130))
        with patch("automata_integration.MAX_INTERMEDIATE_DFA_TRANSITIONS", 100):
            with self.assertRaisesRegex(ValueError, "Intermediate DFA limit exceeded"):
                regex_to_automaton({"regex": pattern, "syntax": "python", "mode": "dfa_minimized"})
        with patch("automata_integration.MAX_INTERMEDIATE_DFA_STATES", 1):
            with self.assertRaisesRegex(ValueError, "Intermediate DFA limit exceeded"):
                regex_to_automaton({"regex": "a", "syntax": "theory", "mode": "dfa_minimized"})
        with patch("automata_integration.MAX_STATES", 1):
            with self.assertRaisesRegex(ValueError, "limit is 1"):
                regex_to_automaton({"regex": "a", "syntax": "theory", "mode": "dfa_minimized"})
        with patch("automata_integration.MAX_TRANSITIONS", 1):
            with self.assertRaisesRegex(ValueError, "1-transition limit"):
                regex_to_automaton({"regex": "a", "syntax": "theory", "mode": "dfa_minimized"})

    def test_minimizer_preserves_atomic_tokens_and_empty_alphabet(self):
        for symbol in ("ab", "epsilon", "$"):
            machine = {"states": 3, "starts": [0], "accepts": [1], "alphabet": [symbol],
                       "edges": [{"from": 0, "to": 1, "symbol": symbol},
                                 {"from": 1, "to": 2, "symbol": symbol},
                                 {"from": 2, "to": 2, "symbol": symbol}]}
            result = _minimize_complete_dfa(machine)
            self.assertEqual(result["alphabet"], [symbol])
            self.assertIsNone(HARNESS["distinguishing_word"](machine, result))
        for accepts in ([], [0]):
            machine = {"states": 1, "starts": [0], "accepts": accepts, "alphabet": [], "edges": []}
            result = _minimize_complete_dfa(machine)
            self.assertEqual(result["alphabet"], [])
            self.assertEqual(result["edges"], [])
            self.assertIsNone(HARNESS["distinguishing_word"](machine, result))
        machine = {"states": 2, "starts": [0], "accepts": [], "alphabet": ["a"],
                   "edges": [{"from": 0, "to": 1, "symbol": "a"}, {"from": 1, "to": 1, "symbol": "a"}]}
        result = _minimize_complete_dfa(machine)
        self.assertEqual(result["states"], 1)
        self.assertEqual(result["edges"], [{"from": 0, "to": 0, "symbol": "a"}])
        self.assertIsNone(HARNESS["distinguishing_word"](machine, result))

    def test_project_dialects_and_output_modes(self):
        for case in HARNESS["project_cases"]():
            for syntax in HARNESS["PROJECT_SYNTAXES"]:
                for mode in ("nfa", "dfa"):
                    with self.subTest(case=case.name, syntax=syntax, mode=mode):
                        machine = HARNESS["compile_project_case"](case, syntax, mode)
                        for word in case.accept:
                            self.assertTrue(HARNESS["project_accepts"](machine, word), word)
                        for word in case.reject:
                            self.assertFalse(HARNESS["project_accepts"](machine, word), word)

    def test_syntax_differences_are_not_treated_as_equivalence(self):
        def build(pattern, syntax):
            return regex_to_automaton({"regex": pattern, "syntax": syntax, "mode": "nfa"})

        self.assertEqual(build("ab", "python")["alphabet"], ["a", "b"])
        self.assertEqual(build("ab", "pyformlang")["alphabet"], ["ab"])
        for syntax, accepted, rejected in (("python", "5", "d"), ("pyfoma", "d", "5")):
            machine = build(r"\d", syntax)
            self.assertTrue(HARNESS["project_accepts"](machine, accepted))
            self.assertFalse(HARNESS["project_accepts"](machine, rejected))
        with self.assertRaises(ValueError):
            build("(?=a)a", "python")
        with self.assertRaisesRegex(ValueError, "explicit finite alphabet"):
            build(".", "pyfoma")

    def test_real_conversion_limits(self):
        def build(pattern, syntax="theory", mode="nfa"):
            return regex_to_automaton({"regex": pattern, "syntax": syntax, "mode": mode})

        self.assertEqual(len(build("a" * 256 + " " * 256)["nodes"]), 512)
        with self.assertRaisesRegex(ValueError, "limit is 512"):
            build("a" * 257)
        with self.assertRaisesRegex(ValueError, "limited to 512 characters"):
            build("a" * 513)
        self.assertLessEqual(len(build("[a-z]", "python", "dfa")["edges"]), 2048)
        with self.assertRaisesRegex(ValueError, "2048-transition limit"):
            build("[a-z][a-z][a-z]", "python", "dfa")

    def test_installed_optional_backends_on_supported_cases(self):
        for backend, package in (("pynini", "pynini"), ("automata_lib", "automata")):
            if not find_spec(package):
                continue
            adapter = HARNESS["BACKENDS"][backend]()
            for case in HARNESS["project_cases"]():
                if not case.pattern:
                    continue
                with self.subTest(backend=backend, case=case.name):
                    self.assertEqual(HARNESS["run_case"](adapter, case), "PASS")

    def test_graph_size_experiment_preserves_languages_and_completeness(self):
        for name, python_pattern, pyfoma_pattern in HARNESS["SIZE_CASES"]:
            previous = None
            for syntax, pattern in (("python", python_pattern), ("pyfoma", pyfoma_pattern)):
                with self.subTest(case=name, syntax=syntax):
                    nfa, dfa = (
                        regex_to_automaton({"regex": pattern, "syntax": syntax, "mode": mode})
                        for mode in ("nfa", "dfa")
                    )
                    minimized = HARNESS["minimized_complete_dfa"](dfa)
                    for left, right in ((nfa, dfa), (dfa, minimized)):
                        self.assertIsNone(HARNESS["distinguishing_word"](left, right))
                    if previous is not None:
                        self.assertIsNone(HARNESS["distinguishing_word"](previous, nfa))
                    previous = nfa
                    self.assertLessEqual(len(minimized["nodes"]), len(dfa["nodes"]))
                    self.assertEqual(len(minimized["edges"]), len(minimized["nodes"]) * len(dfa["alphabet"]))
                    self.assertEqual(minimized["alphabet"], dfa["alphabet"])

    def test_epsilon_elimination_preserves_generated_languages(self):
        machines = (
            HARNESS["compile_project_case"](case, syntax, "nfa")
            for case in HARNESS["project_cases"]()
            for syntax in HARNESS["PROJECT_SYNTAXES"]
        )
        for machine in machines:
            with self.subTest(syntax=machine["syntax"], nodes=len(machine["nodes"])):
                converted = HARNESS["epsilon_free_nfa"](machine)
                self.assertIsNone(HARNESS["distinguishing_word"](machine, converted))
                self.assertEqual(converted["starts"], machine["starts"])
                self.assertEqual(converted["alphabet"], machine["alphabet"])
                self.assertTrue(all(edge["symbol"] != "ε" for edge in converted["edges"]))

    def test_epsilon_elimination_handles_cycles_empty_word_and_atomic_symbols(self):
        original = {
            "nodes": list(range(6)), "starts": [0], "accepts": [2, 4], "alphabet": ["ab"],
            "edges": [
                {"from": 0, "to": 1, "symbol": "ε"},
                {"from": 1, "to": 0, "symbol": "ε"},
                {"from": 1, "to": 2, "symbol": "ε"},
                {"from": 2, "to": 3, "symbol": "ab"},
                {"from": 3, "to": 4, "symbol": "ε"},
            ],
        }
        converted = HARNESS["epsilon_free_nfa"](original)
        self.assertIsNone(HARNESS["distinguishing_word"](original, converted))
        self.assertEqual(converted["nodes"], original["nodes"])
        self.assertEqual(converted["starts"], [0])
        self.assertIn(0, converted["accepts"])
        self.assertIn({"from": 0, "to": 3, "symbol": "ab"}, converted["edges"])
        self.assertTrue(all(edge["symbol"] != "ε" for edge in converted["edges"]))

    def test_epsilon_elimination_can_exceed_the_output_transition_limit(self):
        original = regex_to_automaton({"regex": "[a-z][a-z]", "syntax": "python", "mode": "nfa"})
        converted = HARNESS["epsilon_free_nfa"](original)
        self.assertLessEqual(len(original["edges"]), 2048)
        self.assertGreater(len(converted["edges"]), 2048)
        self.assertIsNone(HARNESS["distinguishing_word"](original, converted))

    def test_size_comparison_detects_counterexamples_and_keeps_empty_dfa_complete(self):
        empty = {
            "nodes": [0], "starts": [0], "accepts": [], "alphabet": ["a"],
            "edges": [{"from": 0, "to": 0, "symbol": "a"}],
        }
        epsilon = {**empty, "accepts": [0]}
        minimized = HARNESS["minimized_complete_dfa"](empty)
        self.assertEqual(len(minimized["nodes"]), 1)
        self.assertEqual(minimized["edges"], empty["edges"])
        self.assertIsNone(HARNESS["distinguishing_word"](empty, minimized))
        self.assertEqual(HARNESS["distinguishing_word"](empty, epsilon), ())

        one_a = {**empty, "nodes": [0, 1], "accepts": [1],
                 "edges": [{"from": 0, "to": 1, "symbol": "a"}]}
        self.assertEqual(HARNESS["distinguishing_word"](empty, one_a), ("a",))

    def test_minimized_dfas_are_complete_and_have_no_equivalent_states(self):
        for case in HARNESS["project_cases"]():
            for syntax in HARNESS["PROJECT_SYNTAXES"]:
                with self.subTest(case=case.name, syntax=syntax):
                    dfa = HARNESS["compile_project_case"](case, syntax, "dfa")
                    minimized = HARNESS["minimized_complete_dfa"](dfa)
                    self.assertIsNone(HARNESS["distinguishing_word"](dfa, minimized))
                    self.assertEqual(minimized["alphabet"], dfa["alphabet"])
                    pairs = [(edge["from"], edge["symbol"]) for edge in minimized["edges"]]
                    self.assertCountEqual(
                        pairs, [(state, symbol) for state in minimized["nodes"]
                                for symbol in minimized["alphabet"]]
                    )
                    reachable = set(minimized["starts"])
                    while True:
                        expanded = reachable | {edge["to"] for edge in minimized["edges"]
                                                if edge["from"] in reachable}
                        if expanded == reachable:
                            break
                        reachable = expanded
                    self.assertEqual(reachable, set(minimized["nodes"]))
                    for i, state in enumerate(minimized["nodes"]):
                        for other in minimized["nodes"][i + 1:]:
                            left = {**minimized, "starts": [state]}
                            right = {**minimized, "starts": [other]}
                            self.assertIsNotNone(HARNESS["distinguishing_word"](left, right))

    def test_minimization_preserves_atomic_tokens_and_empty_alphabet(self):
        for symbol in ("ab", "epsilon", "$"):
            machine = {
                "nodes": [0, 1, 2], "starts": [0], "accepts": [1], "alphabet": [symbol],
                "edges": [
                    {"from": 0, "to": 1, "symbol": symbol},
                    {"from": 1, "to": 2, "symbol": symbol},
                    {"from": 2, "to": 2, "symbol": symbol},
                ],
            }
            with self.subTest(symbol=symbol):
                minimized = HARNESS["minimized_complete_dfa"](machine)
                self.assertEqual(minimized["alphabet"], [symbol])
                self.assertIsNone(HARNESS["distinguishing_word"](machine, minimized))
        for accepting in (False, True):
            machine = {
                "nodes": [0], "starts": [0], "accepts": [0] if accepting else [],
                "alphabet": [], "edges": [],
            }
            with self.subTest(empty_alphabet_accepting=accepting):
                minimized = HARNESS["minimized_complete_dfa"](machine)
                self.assertEqual(minimized["alphabet"], [])
                self.assertEqual(minimized["edges"], [])
                self.assertIsNone(HARNESS["distinguishing_word"](machine, minimized))

    def test_minimization_can_reduce_an_over_limit_intermediate(self):
        pattern = "[a-z][a-z][a-z]"
        with self.assertRaisesRegex(ValueError, "2048-transition limit"):
            regex_to_automaton({"regex": pattern, "syntax": "python", "mode": "dfa"})
        intermediate = HARNESS["uncapped_python_dfa"](pattern)
        minimized = HARNESS["minimized_complete_dfa"](intermediate)
        foma = regex_to_automaton({"regex": pattern, "syntax": "pyfoma", "mode": "dfa"})
        self.assertGreater(len(intermediate["edges"]), 2048)
        self.assertLessEqual(len(minimized["edges"]), 2048)
        self.assertIsNone(HARNESS["distinguishing_word"](intermediate, minimized))
        self.assertIsNone(HARNESS["distinguishing_word"](intermediate, foma))


if __name__ == "__main__":
    unittest.main()
