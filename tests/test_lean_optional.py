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

    def test_extended_machine_invariants_and_negative_controls(self):
        from lean_integration import _compile_errors, _lean_source, _start_pantograph

        base = {"nodes": [{"name": "q0", "output": "exists"}, {"name": "q1", "output": "forall"}],
                "starts": [0], "accepts": [1]}
        variants = [
            ("gnfa", "(a|b)*", ["a", "b"]),
            ("2dfa", "a/R", ["a"]), ("2nfa", "⊢/R", ["a"]),
            ("afa", "a", ["a"]), ("nfst", "a/x", ["a"]), ("nmealy", "a/x", ["a"]),
            ("nmoore", "a", ["a"]), ("buchi", "a", ["a"]),
        ]
        with _start_pantograph(["Init"]) as server:
            for kind, label, alphabet in variants:
                model = {**base, "edges": [{"from": 0, "to": 1, "symbol": label}]}
                with self.subTest(kind=kind):
                    source = _lean_source(model, alphabet, kind)
                    self.assertEqual(_compile_errors(server.check_compile(source)), [])
                    wrong = source.replace("def accepting : List Nat := [1]", "def accepting : List Nat := [99]")
                    self.assertNotEqual(source, wrong)
                    self.assertTrue(_compile_errors(server.check_compile(wrong)))
            invalid = [
                ("2dfa", {**base, "edges": [{"from": 0, "to": 1, "symbol": "a/R"}] * 2}, ["a"]),
                ("2nfa", {**base, "edges": [{"from": 0, "to": 1, "symbol": "a/X"}]}, ["a"]),
                ("afa", {**base, "nodes": [{"output": "unknown"}, {"output": "forall"}],
                         "edges": [{"from": 0, "to": 1, "symbol": "a"}]}, ["a"]),
                ("nfst", {**base, "edges": [{"from": 0, "to": 1, "symbol": "a/"}]}, ["a"]),
                ("buchi", {**base, "edges": [{"from": 0, "to": 1, "symbol": "ε"}]}, ["a"]),
            ]
            for kind, model, alphabet in invalid:
                with self.subTest(invalid=kind):
                    self.assertTrue(_compile_errors(server.check_compile(_lean_source(model, alphabet, kind))))

    def test_exact_probability_and_weight_checks(self):
        from lean_integration import _compile_errors, _lean_source, _start_pantograph

        markov = {"nodes": [{"name": "A/1"}], "starts": [], "accepts": [],
                  "edges": [{"from": 0, "to": 0, "symbol": "0.999999999"}]}
        hmm = {"nodes": [{"name": "A/1/x:0.5|y:0.5"}], "starts": [], "accepts": [],
               "edges": [{"from": 0, "to": 0, "symbol": "1"}]}
        weighted = {"nodes": [{"finalWeight": "-0.25"}], "starts": [0], "accepts": [0],
                    "edges": [{"from": 0, "to": 0, "symbol": "a", "weight": "1.5"}]}
        with _start_pantograph(["Init"]) as server:
            for kind, model, alphabet in [("markov", markov, []), ("hmm", hmm, ["x", "y"])]:
                with self.subTest(kind=kind):
                    self.assertEqual(_compile_errors(server.check_compile(_lean_source(model, alphabet, kind))), [])
            markov["edges"][0]["symbol"] = "0.999999998999999999"
            self.assertTrue(_compile_errors(server.check_compile(_lean_source(markov, [], "markov"))))
            hmm["nodes"][0]["name"] = "A/1/x:0.5|y:0.4"
            self.assertTrue(_compile_errors(server.check_compile(_lean_source(hmm, ["x", "y"], "hmm"))))
            hmm["nodes"][0]["name"] = "A/1/x:0.5|x:0.5"
            self.assertTrue(_compile_errors(server.check_compile(_lean_source(hmm, ["x", "y"], "hmm"))))
            source = _lean_source(weighted, ["a"], "dfa", include_weights=True)
            self.assertEqual(_compile_errors(server.check_compile(source)), [])
            moore = {**weighted, "nodes": [{"output": "accept", "finalWeight": "-0.25"}]}
            mealy = {**weighted, "edges": [{"from": 0, "to": 0, "symbol": "a",
                                             "output": "accept", "weight": "1.5"}]}
            for kind, model in (("moore", moore), ("mealy", mealy)):
                self.assertEqual(_compile_errors(server.check_compile(
                    _lean_source(model, ["a"], kind, include_weights=True))), [], kind)
            bad = source.replace("def weightDenominator : Nat := 1000000000", "def weightDenominator : Nat := 0")
            self.assertNotEqual(source, bad)
            self.assertTrue(_compile_errors(server.check_compile(bad)))

    def test_omega_acceptance_structural_proofs(self):
        from lean_integration import _compile_errors, _lean_source, _start_pantograph

        with _start_pantograph(["Init"]) as server:
            for kind, name in (("cobuchi", "q0"), ("parity", "q0/2"),
                               ("rabin", "q0/E1|F2"), ("streett", "q0/E1|F2")):
                model = {"nodes": [{"name": name}], "starts": [0], "accepts": [0],
                         "edges": [{"from": 0, "to": 0, "symbol": "a"}]}
                with self.subTest(kind=kind):
                    source = _lean_source(model, ["a"], kind)
                    self.assertEqual(_compile_errors(server.check_compile(source)), [])
                    bad = (source.replace("def priorities : List Nat := [2]", "def priorities : List Nat := [32]")
                           if kind == "parity" else
                           source.replace("(0, 1, 0)", "(9, 1, 0)") if kind in {"rabin", "streett"} else
                           source.replace("def accepting : List Nat := [0]", "def accepting : List Nat := [9]"))
                    self.assertNotEqual(source, bad)
                    self.assertTrue(_compile_errors(server.check_compile(bad)))

    def test_restricted_machine_proofs_and_unambiguity_preflight(self):
        from lean_integration import _compile_errors, _lean_source, _start_pantograph

        model = {"nodes": [{}, {}, {}], "starts": [0], "accepts": [2],
                 "edges": [{"from": 0, "to": 1, "symbol": "a"},
                           {"from": 1, "to": 2, "symbol": "a"}]}
        with _start_pantograph(["Init"]) as server:
            for kind in ("partial-dfa", "unambiguous-nfa", "acyclic-dfa", "reversible-dfa"):
                with self.subTest(kind=kind):
                    source = _lean_source(model, ["a", "b"], kind)
                    self.assertEqual(_compile_errors(server.check_compile(source)), [])
            nondeterministic = {**model, "edges": model["edges"] + [{"from": 0, "to": 2, "symbol": "a"}]}
            self.assertTrue(_compile_errors(server.check_compile(_lean_source(nondeterministic, ["a"], "partial-dfa"))))
            cyclic = {**model, "edges": model["edges"] + [{"from": 2, "to": 2, "symbol": "a"}]}
            self.assertTrue(_compile_errors(server.check_compile(_lean_source(cyclic, ["a"], "acyclic-dfa"))))
            irreversible = {**model, "edges": [{"from": 0, "to": 2, "symbol": "a"},
                                                {"from": 1, "to": 2, "symbol": "a"}]}
            self.assertTrue(_compile_errors(server.check_compile(_lean_source(irreversible, ["a"], "reversible-dfa"))))
            ambiguous = {**model, "edges": [{"from": 0, "to": 0, "symbol": "ε"},
                                            {"from": 0, "to": 2, "symbol": "a"}]}
            with self.assertRaisesRegex(ValueError, "ambiguous"):
                _lean_source(ambiguous, ["a"], "unambiguous-nfa")


if __name__ == "__main__":
    unittest.main()
