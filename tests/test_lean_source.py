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

    def test_extended_regex_and_probability_preflight(self):
        gnfa = dfa(edges=[{"from": 0, "to": 0, "symbol": "(a|b)*"}])
        self.assertIn("input_symbols_valid", _lean_source(gnfa, ["a", "b"], "gnfa"))
        with self.assertRaisesRegex(ValueError, "operand"):
            _lean_source(dfa(edges=[{"from": 0, "to": 0, "symbol": "a|"}]), ["a"], "gnfa")
        with self.assertRaisesRegex(ValueError, "missing from the alphabet"):
            _lean_source(gnfa, ["a"], "gnfa")
        markov = {"nodes": [{"name": "A/1"}], "starts": [], "accepts": [],
                  "edges": [{"from": 0, "to": 0, "symbol": "1"}]}
        self.assertIn("initials_normalized", _lean_source(markov, [], "markov"))
        markov["nodes"][0]["name"] = "A/1e-999999"
        with self.assertRaisesRegex(ValueError, "128 decimal digits"):
            _lean_source(markov, [], "markov")
        repeated = {"from": 0, "to": 0, "symbol": "a" * 512}
        with self.assertRaisesRegex(ValueError, "2,048 literal"):
            _lean_source(dfa(edges=[repeated] * 5), ["a"], "gnfa")
        alphabet = [f"s{i}" for i in range(128)]
        emissions = "|".join(f"{symbol}:0" for symbol in alphabet)
        hmm = {"nodes": [{"name": f"q{i}/0/{emissions}"} for i in range(17)],
               "starts": [], "accepts": [], "edges": []}
        with self.assertRaisesRegex(ValueError, "2,048 emission"):
            _lean_source(hmm, alphabet, "hmm")

    def test_weighted_preflight_is_explicit(self):
        machine = dfa(nodes=[{"finalWeight": "-0.25"}],
                      edges=[{"from": 0, "to": 0, "symbol": "a", "weight": "1.5"}])
        source = _lean_source(machine, ["a"], "dfa", include_weights=True)
        self.assertIn("weightDenominator", source)
        self.assertIn("weightNumerators", source)
        machine["edges"][0]["weight"] = "invalid"
        with self.assertRaisesRegex(ValueError, "Invalid decimal weight"):
            _lean_source(machine, ["a"], "dfa", include_weights=True)
        for kind in ("nfa", "moore", "mealy"):
            with self.subTest(kind=kind), self.assertRaisesRegex(ValueError, "Invalid decimal weight"):
                _lean_source(machine, ["a"], kind, include_weights=True)

    def test_omega_acceptance_annotations(self):
        parity = dfa(nodes=[{"name": "q0/2"}])
        self.assertIn("priorities_valid", _lean_source(parity, ["a"], "parity"))
        for label in ("q0", "q0/-1", "q0/32", "q0/01", "q0/2.5"):
            with self.subTest(label=label), self.assertRaises(ValueError):
                _lean_source(dfa(nodes=[{"name": label}]), ["a"], "parity")
        for kind in ("rabin", "streett"):
            source = _lean_source(dfa(nodes=[{"name": "q0/E1|F2"}]), ["a"], kind)
            self.assertIn("memberships_valid", source)
            self.assertIn("[(0, 1, 0), (0, 2, 1)]", source)
            for label in ("q0", "q0/", "q0/E0", "q0/F33", "q0/E1|E1", "q0/E1||F1"):
                with self.subTest(kind=kind, label=label), self.assertRaises(ValueError):
                    _lean_source(dfa(nodes=[{"name": label}]), ["a"], kind)

    def test_unambiguous_nfa_preflight_handles_epsilon_runs(self):
        machine = {"nodes": [{}, {}, {}], "starts": [0], "accepts": [2],
                   "edges": [{"from": 0, "to": 1, "symbol": "ε"},
                             {"from": 1, "to": 2, "symbol": "a"}]}
        self.assertIn("input_symbols_valid", _lean_source(machine, ["a"], "unambiguous-nfa"))
        machine["edges"].append({"from": 0, "to": 2, "symbol": "a"})
        with self.assertRaisesRegex(ValueError, "ambiguous"):
            _lean_source(machine, ["a"], "unambiguous-nfa")
        machine["edges"] = [{"from": 0, "to": 0, "symbol": "ε"},
                            {"from": 0, "to": 2, "symbol": "a"}]
        with self.assertRaisesRegex(ValueError, "ambiguous"):
            _lean_source(machine, ["a"], "unambiguous-nfa")
        machine["edges"].pop()
        self.assertIn("input_symbols_valid", _lean_source(machine, ["a"], "unambiguous-nfa"))

    def test_unambiguity_preflight_matches_small_run_enumeration(self):
        from lean_extended import _unambiguous
        possible = [(source, target, symbol) for source in range(2) for target in range(2)
                    for symbol in ("ε", "a")]
        for mask in range(256):
            edges = [{"from": source, "to": target, "symbol": symbol}
                     for i, (source, target, symbol) in enumerate(possible) if mask & (1 << i)]
            queue = [(0, "", 0)]
            counts = {}
            for state, word, depth in queue:
                if state == 1:
                    counts[word] = counts.get(word, 0) + 1
                if depth < 8:
                    queue.extend((edge["to"], word + ("" if edge["symbol"] == "ε" else "a"), depth + 1)
                                 for edge in edges if edge["from"] == state)
            self.assertEqual(_unambiguous([{}, {}], [0], [1], edges),
                             not any(count > 1 for count in counts.values()), f"edge mask {mask}")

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
