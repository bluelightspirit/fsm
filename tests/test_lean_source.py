"""Input validation and response handling for the Lean bridge. No Lean needed."""
import unittest
from types import SimpleNamespace as NS
from unittest.mock import patch

from lean_integration import _compile_errors, _lean_source
from lean_regex_check import _python_dfa, build_dfa_verification_source, check_regex_construction_with_lean


def dfa(**changes):
    base = {"nodes": [{}], "starts": [0], "accepts": [0],
            "edges": [{"from": 0, "to": 0, "symbol": "a"}]}
    return {**base, **changes}


class Validation(unittest.TestCase):
    def rejects(self, automaton, alphabet=("a",), kind="dfa"):
        with self.assertRaises(ValueError):
            _lean_source(automaton, list(alphabet), kind)

    def test_malformed_input_is_rejected(self):
        self.rejects(dfa(), kind="pda")
        self.rejects(dfa(nodes=["q0"]))
        for bad in (5, -1, "0", True):
            self.rejects(dfa(starts=[bad]))
            self.rejects(dfa(accepts=[bad]))
            self.rejects(dfa(edges=[{"from": bad, "to": 0, "symbol": "a"}]))
        for edge in ("x", {"from": 0, "to": 0}, {"from": 0, "to": 0, "symbol": "z"}):
            self.rejects(dfa(edges=[edge]))
        for alphabet in (["a", "a"], ["a", ""], ["a", "ε"], ["a", 1]):
            self.rejects(dfa(), alphabet)

    def test_identical_arrows_are_one_transition(self):
        edge = {"from": 0, "to": 0, "symbol": "a"}
        self.assertIn("[(0, 0, 0)]", _lean_source(dfa(edges=[edge, edge]), ["a"], "dfa"))

    def test_output_labels_are_escaped(self):
        source = _lean_source(dfa(nodes=[{"output": 'x" \\ y'}]), ["a"], "moore")
        self.assertIn(r'["x\" \\ y"]', source)

    def test_varepsilon_matches_the_editor_epsilon_alias(self):
        source = _lean_source(dfa(edges=[{"from": 0, "to": 0, "symbol": r"\varepsilon"}]), ["a"], "nfa")
        self.assertIn("def transitions : List (Nat × Nat × Nat) := [(0, 1, 0)]", source)

    def test_deterministic_pair_limit_applies_to_output_machines(self):
        machine = dfa(nodes=[{}] * 17, edges=[])
        alphabet = [f"s{i}" for i in range(128)]
        for kind in ("dfa", "moore", "mealy"):
            with self.subTest(kind=kind), self.assertRaisesRegex(ValueError, "2,048 state/symbol pairs"):
                _lean_source(machine, alphabet, kind)

    def test_dfa_verification_source_builds(self):
        self.assertIn("pythonDfaNumStates : Nat := 5", build_dfa_verification_source("(a+b)*abb"))

    def test_regex_check_stops_subset_construction_at_lean_state_limit(self):
        prefix = "(a+b)*a"
        self.assertEqual(_python_dfa(prefix + "(a+b)" * 5)["states"], 65)
        with patch("lean_regex_check.find_spec", return_value=object()), \
             patch("lean_integration._start_pantograph") as start:
            result = check_regex_construction_with_lean({
                "regex": prefix + "(a+b)" * 7, "mode": "dfa",
            })
        self.assertFalse(result["ok"])
        self.assertIn("produced 129 states; the limit is 128", result["message"])
        start.assert_not_called()


class Responses(unittest.TestCase):
    def test_only_well_formed_error_free_responses_pass(self):
        for bad in (None, [], 7, [NS()], [NS(messages=None)], [NS(messages=["boom"])],
                    [NS(messages=[NS(severity=NS(name="ERROR"))])]):
            self.assertTrue(_compile_errors(bad), repr(bad))
        warning = NS(severity=NS(name="WARNING"))
        self.assertEqual(_compile_errors([NS(messages=[warning])]), [])


if __name__ == "__main__":
    unittest.main()
