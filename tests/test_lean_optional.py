"""Lean checks. SLOW (each starts a Lean session) and needs PyPantograph + a Lean toolchain,
so they only run when you opt in:   FSM_TEST_LEAN=1 python3 -m unittest tests.test_lean_optional -v

Includes NEGATIVE controls: a deliberately wrong claim must be reported as a failure.
check_compile does not raise when a theorem fails; it returns the error in its messages,
and an early version of these checks ignored that and reported success for everything."""
import os
import json
import runpy
import unittest
from importlib.util import find_spec
from pathlib import Path

RUN = os.environ.get("FSM_TEST_LEAN") == "1" and find_spec("pantograph") is not None


@unittest.skipUnless(RUN, "set FSM_TEST_LEAN=1 and install requirements-lean.txt to run the Lean checks")
class LeanChecks(unittest.TestCase):
    def test_regex_matrix_membership_in_lean(self):
        from classic_regex import parse_classic_regex
        from lean_integration import _compile_errors, _lean_string, _start_pantograph
        from lean_regex_check import _REGEX_NFA_LEAN_SOURCE, _SUBSET_LEAN_SOURCE, _ast_to_lean_term

        matrix = runpy.run_path(str(
            Path(__file__).parent / "pynini-pyfoma-pyformlang-lean4-automata_lib" / "regex_matrix_harness.py"
        ))
        base = _REGEX_NFA_LEAN_SOURCE + _SUBSET_LEAN_SOURCE + matrix["_DFA_EVAL_LEAN"]
        with _start_pantograph(["Init"]) as server:
            for case in matrix["project_cases"]():
                pattern = matrix["PROJECT_PATTERNS"][case.name][3]
                src = base + "\ndef dfa : RegexNFA.DFA := RegexNFA.subsetConstruct (RegexNFA.compileRegex " \
                    + _ast_to_lean_term(parse_classic_regex(pattern)) + ")\n"
                for index, (word, expected) in enumerate(
                    [(word, "true") for word in case.accept] + [(word, "false") for word in case.reject]
                ):
                    src += f"theorem word{index} : acceptsWord dfa {_lean_string(word)} = {expected} := by decide\n"
                with self.subTest(case=case.name):
                    self.assertEqual(_compile_errors(server.check_compile(src)), [])
            source = base + "\ndef dfa : RegexNFA.DFA := RegexNFA.subsetConstruct (RegexNFA.compileRegex RegexNFA.Regex.eps)\n"
            self.assertTrue(matrix["_lean_accepts"](server, _compile_errors, source, ""))
            self.assertFalse(matrix["_lean_accepts"](server, _compile_errors, source, "a"))
            with self.assertRaisesRegex(RuntimeError, "could not decide either result"):
                matrix["_lean_accepts"](server, _compile_errors, source + "\ninvalid Lean source\n", "")

    def test_structural_validation_cases(self):
        from lean_integration import _compile_errors, _lean_source, _start_pantograph

        cases = json.loads((Path(__file__).parent / "fixtures" / "validation_cases.json").read_text())
        with _start_pantograph(["Init"]) as server:
            for case in cases:
                with self.subTest(case=case["name"]):
                    outputs = case.get("outputs", ["x"])
                    edges = []
                    for source, target, label in case["edges"]:
                        symbol, _, output = label.partition("/") if case["type"] == "mealy" else (label, "", "")
                        edges.append({"from": source, "to": target, "symbol": symbol, "output": output})
                    model = {
                        "nodes": [{"output": output} for output in outputs],
                        "starts": case.get("starts", [0]),
                        "accepts": case.get("accepts", [0]),
                        "edges": edges,
                    }
                    try:
                        source = _lean_source(model, ["a"], case["type"])
                    except ValueError as exc:
                        self.assertFalse(case["valid"], str(exc))
                        continue
                    errors = _compile_errors(server.check_compile(source))
                    self.assertEqual(not errors, case["valid"], errors)

    def test_formal_regex_construction_nfa_and_dfa(self):
        from lean_regex_check import check_regex_construction_with_lean
        for mode in ("nfa", "dfa"):
            result = check_regex_construction_with_lean({"regex": "(a+b)*abb", "mode": mode})
            self.assertTrue(result["ok"], result["message"])

    def test_wrong_claims_are_rejected(self):
        from pantograph import Server
        from lean_regex_check import _run_lean, build_dfa_verification_source, build_verification_source
        good_nfa, good_dfa = build_verification_source("ab*"), build_dfa_verification_source("(a+b)*abb")
        bad_nfa = good_nfa.replace("def pythonAccept : Nat := 3", "def pythonAccept : Nat := 4")
        bad_dfa = good_dfa.replace("def pythonDfaNumStates : Nat := 5", "def pythonDfaNumStates : Nat := 6")
        self.assertNotEqual(bad_nfa, good_nfa)
        self.assertNotEqual(bad_dfa, good_dfa)
        with Server(imports=["Init"], timeout=120) as server:
            self.assertTrue(_run_lean(server, good_nfa)[0])
            self.assertTrue(_run_lean(server, good_dfa)[0])
            self.assertFalse(_run_lean(server, bad_nfa)[0], "a wrong NFA claim was accepted")
            self.assertFalse(_run_lean(server, bad_dfa)[0], "a wrong DFA claim was accepted")

    def test_check_with_lean_button_reports_the_real_verdict(self):
        from automata_integration import regex_to_automaton
        from lean_integration import check_with_pypantograph
        dfa = regex_to_automaton({"regex": "(a|b)*abb", "mode": "dfa", "syntax": "python"})
        nfa = regex_to_automaton({"regex": "(a|b)*abb", "mode": "nfa", "syntax": "python"})
        proper = check_with_pypantograph({"automaton": dfa, "alphabet": dfa["alphabet"], "type": "dfa"})
        wrong = check_with_pypantograph({"automaton": nfa, "alphabet": nfa["alphabet"], "type": "dfa"})
        self.assertTrue(proper["ok"], proper["message"])
        self.assertFalse(wrong["ok"], "a nondeterministic automaton was certified as a DFA")


if __name__ == "__main__":
    unittest.main()
