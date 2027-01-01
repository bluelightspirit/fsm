"""Compare equivalent regexes across the editor's actual backend paths."""
import runpy
import unittest
from importlib.util import find_spec
from pathlib import Path

from automata_integration import regex_to_automaton


HARNESS = runpy.run_path(str(
    Path(__file__).parent / "pynini-pyfoma-pyformlang-lean4-automata_lib" / "regex_matrix_harness.py"
))


class RegexMatrix(unittest.TestCase):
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
