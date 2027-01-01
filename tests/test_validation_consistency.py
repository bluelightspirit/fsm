"""Compare the editor's acceptor cases with Pyformlang and PyFoma."""
import json
from pathlib import Path
import unittest

from pyfoma import FST, State as FomaState
from pyformlang.cfg import CFG, Variable
from pyformlang.finite_automaton import Epsilon, EpsilonNFA
from pyformlang.fst import FST as FormlangFST


CASES = json.loads((Path(__file__).parent / "fixtures" / "validation_cases.json").read_text())


class LibraryConsistency(unittest.TestCase):
    def test_acceptor_cases(self):
        for case in CASES:
            if "accept" not in case:
                continue
            with self.subTest(case=case["name"]):
                pfl = EpsilonNFA()
                foma = FST()
                states = [FomaState() for _ in case.get("outputs", ["x"])]
                foma.initialstate = states[0]
                foma.states = set(states)
                foma.finalstates = {states[i] for i in case.get("accepts", [0])}
                foma.alphabet = {"a"}
                pfl.add_start_state(0)
                for state in case.get("accepts", [0]):
                    pfl.add_final_state(state)
                for source, target, symbol in case["edges"]:
                    epsilon = symbol == r"\varepsilon"
                    pfl.add_transition(source, Epsilon() if epsilon else symbol, target)
                    states[source].add_transition(states[target], ("" if epsilon else symbol,))
                for word, expected in [(word, True) for word in case["accept"]] + [(word, False) for word in case["reject"]]:
                    self.assertEqual(pfl.accepts(list(word)), expected, (case["name"], word))
                    self.assertEqual(bool(list(foma.apply(word))), expected, (case["name"], word))

    def test_regular_grammar_library_agreement(self):
        cfg = CFG.from_text("S -> a S | epsilon", start_symbol=Variable("S"))
        fst = FST.rlg({"S": [("a", "S"), ("", "#")]}, "S")
        for word, expected in (("", True), ("a", True), ("aa", True), ("b", False)):
            self.assertEqual(cfg.contains(list(word)), expected, word)
            self.assertEqual(bool(list(fst.apply(word))), expected, word)
        with self.assertRaises(ValueError):
            CFG.from_text("S - a")
        with self.assertRaises(KeyError):
            FST.rlg({"S": [("a", "missing")]}, "S")

    def test_simple_transducer_relations(self):
        for kind in ("mealy", "moore"):
            with self.subTest(kind=kind):
                pfl = FormlangFST()
                pfl.add_start_state("root" if kind == "moore" else 0)
                pfl.add_final_state(0)
                pfl.add_transition(0, "a", 0, ["x"])

                foma, root, state = FST(), FomaState(), FomaState()
                foma.initialstate = root if kind == "moore" else state
                foma.states, foma.finalstates, foma.alphabet = {root, state}, {state}, {"a", "x"}
                state.add_transition(state, ("a", "x"))
                if kind == "moore":
                    pfl.add_transition("root", "epsilon", 0, ["x"])
                    root.add_transition(state, ("", "x"))
                for word in ("", "a", "aa"):
                    expected = "x" * (len(word) + (kind == "moore"))
                    self.assertEqual(list(pfl.translate(list(word))), [list(expected)])
                    self.assertEqual(list(foma.apply(word)), [expected])


if __name__ == "__main__":
    unittest.main()
