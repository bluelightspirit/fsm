"""Regex -> automaton conversion: language correctness, structure and error handling."""
import itertools
import re
import unittest
from unittest.mock import patch

from tests.helpers import EPSILON, accepts
from automata_integration import _complete_dfa, _determinize_nfa, regex_to_automaton
from pyfoma import FST, State


def build(regex, mode, syntax):
    return regex_to_automaton({"regex": regex, "mode": mode, "syntax": syntax})


ACCEPT_ABB = ["abb", "aabb", "babb", "aaabb", "ababb", "bababb"]
REJECT_ABB = ["", "a", "ab", "aba", "abba", "ba"]


class EndsInAbb(unittest.TestCase):
    """The regression that started the formal-regex rewrite: (a+b)*abb must accept
    exactly the strings over {a,b} that end in abb - `abb` is three symbols, not one."""

    def check(self, regex, syntax, mode):
        auto = build(regex, mode, syntax)
        for word in ACCEPT_ABB:
            self.assertTrue(accepts(auto, word), f"{syntax}/{mode} {regex!r} should accept {word!r}")
        for word in REJECT_ABB:
            self.assertFalse(accepts(auto, word), f"{syntax}/{mode} {regex!r} should reject {word!r}")
        self.assertEqual(auto["alphabet"], ["a", "b"], "abb must not become a single multi-character symbol")

    def test_formal_nfa(self):
        self.check("(a+b)*abb", "theory", "nfa")

    def test_formal_dfa(self):
        self.check("(a+b)*abb", "theory", "dfa")

    def test_formal_union_bar_also_works(self):
        self.check("(a|b)*abb", "theory", "dfa")

    def test_python_style_nfa(self):
        self.check("(a|b)*abb", "python", "nfa")

    def test_python_style_dfa(self):
        self.check("(a|b)*abb", "python", "dfa")


class FormalSyntax(unittest.TestCase):
    def test_adjacent_characters_are_separate_symbols(self):
        auto = build("ab", "nfa", "theory")
        self.assertEqual(auto["alphabet"], ["a", "b"])
        self.assertTrue(accepts(auto, "ab"))
        self.assertFalse(accepts(auto, "a"))
        self.assertFalse(accepts(auto, "ba"))

    def test_star_binds_tighter_than_concatenation(self):
        auto = build("ab*", "dfa", "theory")           # a followed by any number of b
        for word in ("a", "ab", "abbb"):
            self.assertTrue(accepts(auto, word), word)
        for word in ("", "b", "abab", "ba"):
            self.assertFalse(accepts(auto, word), word)

    def test_grouping_overrides_precedence(self):
        auto = build("(ab)*", "dfa", "theory")
        for word in ("", "ab", "abab"):
            self.assertTrue(accepts(auto, word), word)
        for word in ("a", "aba", "abb"):
            self.assertFalse(accepts(auto, word), word)

    def test_plus_is_union_not_one_or_more(self):
        auto = build("a+b", "dfa", "theory")
        self.assertTrue(accepts(auto, "a"))
        self.assertTrue(accepts(auto, "b"))
        self.assertFalse(accepts(auto, "aa"))
        self.assertFalse(accepts(auto, "ab"))

    def test_epsilon_keyword_accepts_only_the_empty_string(self):
        for mode in ("nfa", "dfa"):
            auto = build("epsilon", mode, "theory")
            self.assertTrue(accepts(auto, ""), mode)
            self.assertFalse(accepts(auto, "a"), mode)

    def test_nfa_is_epsilon_nfa(self):
        auto = build("(a+b)*abb", "nfa", "theory")
        self.assertTrue(any(e["symbol"] == EPSILON for e in auto["edges"]))


class AutomatonStructure(unittest.TestCase):
    PATTERNS = [("(a+b)*abb", "theory"), ("ab*", "theory"), ("(a|b)*abb", "python"), ("a(b|c)*", "python")]

    def test_dfa_is_deterministic_and_complete(self):
        for regex, syntax in self.PATTERNS:
            auto = build(regex, "dfa", syntax)
            self.assertEqual(len(auto["starts"]), 1, (regex, syntax))
            seen = {}
            for e in auto["edges"]:
                self.assertNotEqual(e["symbol"], EPSILON, (regex, syntax))
                key = (e["from"], e["symbol"])
                self.assertNotIn(key, seen, f"{regex!r} {syntax}: two edges on {key}")
                seen[key] = e["to"]
            for node in auto["nodes"]:
                for symbol in auto["alphabet"]:
                    self.assertIn((node["id"], symbol), seen, f"{regex!r} {syntax}: state {node['id']} lacks {symbol!r}")

    def test_node_flags_match_accept_list(self):
        auto = build("(a+b)*abb", "dfa", "theory")
        self.assertEqual(sorted(n["id"] for n in auto["nodes"] if n["accepting"]), sorted(auto["accepts"]))

    def test_character_classes_stay_small(self):
        """Pyformlang PythonRegex expands classes to their concrete symbols."""
        nfa = build(r"\d+(\.\d\d)?", "nfa", "python")
        dfa = build(r"\d+(\.\d\d)?", "dfa", "python")
        self.assertEqual(nfa["alphabet"], ["."] + list("0123456789"))
        self.assertEqual(dfa["alphabet"], ["."] + list("0123456789"))
        for good in ("7", "42", "3.14", "100.00"):
            self.assertTrue(accepts(dfa, good), good)
        for bad in ("", ".", "3.1", "3.141", "a", "3.14.15"):
            self.assertFalse(accepts(dfa, bad), bad)


class AgreesWithPythonRe(unittest.TestCase):
    """Brute-force cross-check against Python's own `re` engine (fullmatch)."""

    CASES = [("(a|b)*abb", "ab"), ("a(b|c)*", "abc"), ("colou?r", "colur"), ("(ab|a)*b?", "ab")]

    def test_python_style_matches_re(self):
        for pattern, alphabet in self.CASES:
            compiled = re.compile(pattern)
            for mode in ("nfa", "dfa"):
                auto = build(pattern, mode, "python")
                for length in range(0, 7):
                    for letters in itertools.product(alphabet, repeat=length):
                        word = "".join(letters)
                        self.assertEqual(accepts(auto, word), compiled.fullmatch(word) is not None,
                                         f"{pattern!r} {mode} disagrees with re on {word!r}")


class ErrorsAndValidation(unittest.TestCase):
    def test_malformed_regexes_raise_value_error(self):
        for regex, syntax in [("a|", "theory"), ("(a", "theory"), ("a)", "theory"), ("(a", "python"), ("*a", "python")]:
            with self.assertRaises(ValueError, msg=f"{regex!r} ({syntax})"):
                build(regex, "nfa", syntax)

    def test_bad_arguments_raise_value_error(self):
        for payload in ({"regex": "", "mode": "nfa", "syntax": "theory"},
                        {"regex": "a", "mode": "pda", "syntax": "theory"},
                        {"regex": "a", "mode": "nfa", "syntax": "perl"},
                        {"regex": "a" * 600, "mode": "nfa", "syntax": "theory"}):
            with self.assertRaises(ValueError, msg=str(payload)[:60]):
                regex_to_automaton(payload)

    def test_python_regex_rejects_unsupported_repetition_bounds(self):
        for pattern in ("a{0}", "a{0,0}", "a{0,2}", "a{2,}", "a{,2}"):
            with self.subTest(pattern=pattern), self.assertRaisesRegex(ValueError, "zero or open repetition"):
                build(pattern, "nfa", "python")
        for pattern, word in ((r"\{0\}", "{0}"), ("[{]0[}]", "{0}"), ("a{1,2}", "aa")):
            with self.subTest(pattern=pattern):
                self.assertTrue(accepts(build(pattern, "nfa", "python"), word))

    def test_subset_construction_stops_at_output_state_limit(self):
        expression = "(a+b)*a" + "(a+b)" * 9
        with self.assertRaisesRegex(ValueError, "produced 513 states; the limit is 512"):
            build(expression, "dfa", "theory")

    def test_subset_transition_limit_keeps_the_exact_boundary(self):
        nfa = {
            "states": 1, "starts": [0], "accepts": [0], "alphabet": ["a", "b"],
            "edges": [{"from": 0, "to": 0, "symbol": sym} for sym in ("a", "b")],
        }
        self.assertEqual(len(_determinize_nfa(nfa, max_states=1, max_transitions=2)["edges"]), 2)
        with self.assertRaisesRegex(ValueError, "1-transition limit"):
            _determinize_nfa(nfa, max_states=1, max_transitions=1)

    def test_completion_checks_sink_state_and_transition_limits(self):
        partial = {
            "states": 1, "starts": [0], "accepts": [0], "alphabet": ["a", "b"],
            "edges": [{"from": 0, "to": 0, "symbol": "a"}],
        }
        completed = _complete_dfa(partial, max_states=2, max_transitions=4)
        self.assertEqual(completed["states"], 2)
        self.assertEqual(len(completed["edges"]), 4)
        with self.assertRaisesRegex(ValueError, "produced 2 states; the limit is 1"):
            _complete_dfa(partial, max_states=1, max_transitions=4)
        with self.assertRaisesRegex(ValueError, "3-transition limit"):
            _complete_dfa(partial, max_states=2, max_transitions=3)
        with self.assertRaisesRegex(ValueError, "3-transition limit"):
            _complete_dfa(completed, max_states=2, max_transitions=3)
        self.assertEqual(len(partial["edges"]), 1)

    def test_backend_memory_errors_are_not_reported_as_parse_errors(self):
        for target, syntax in (
            ("pyformlang.regular_expression.PythonRegex", "python"),
            ("pyformlang.regular_expression.Regex", "pyformlang"),
            ("pyfoma.FST.re", "pyfoma"),
        ):
            with self.subTest(syntax=syntax), patch(target, side_effect=MemoryError):
                with self.assertRaises(MemoryError):
                    build("a", "nfa", syntax)


class AgreesBetweenRegexBackends(unittest.TestCase):
    CASES = [("(a|b)*abb", "ab"), ("a(b|c)*", "abc")]

    def test_pyfoma_and_pyformlang_style_accept_the_same_words(self):
        for pattern, alphabet in self.CASES:
            for mode in ("nfa", "dfa"):
                pyformlang_auto = build(pattern, mode, "python")
                pyfoma_auto = build(pattern, mode, "pyfoma")
                for length in range(0, 6):
                    for letters in itertools.product(alphabet, repeat=length):
                        word = "".join(letters)
                        self.assertEqual(
                            accepts(pyformlang_auto, word),
                            accepts(pyfoma_auto, word),
                            f"{pattern!r} {mode} backends disagree on {word!r}",
                        )


class PyFomaRegex(unittest.TestCase):
    @staticmethod
    def output_accepts(automaton, word):
        state = automaton["starts"][0]
        if automaton["type"] == "moore":
            outputs = {node["id"]: node["name"].rsplit("/", 1)[1].strip() for node in automaton["nodes"]}
            for symbol in word:
                edge = next(edge for edge in automaton["edges"] if edge["from"] == state and edge["symbol"] == symbol)
                state = edge["to"]
            return outputs[state] == "accept"

        output = "reject"
        for symbol in word:
            edge = next(edge for edge in automaton["edges"] if edge["from"] == state and edge["symbol"].split("/", 1)[0] == symbol)
            state = edge["to"]
            output = edge["symbol"].split("/", 1)[1]
        return output == "accept"

    def test_pyfoma_supports_all_output_modes_for_abb_language(self):
        for mode in ("nfa", "dfa", "moore", "mealy"):
            auto = build("(a|b)*abb", mode, "pyfoma")
            for word in ACCEPT_ABB:
                accepted = self.output_accepts(auto, word) if mode in ("moore", "mealy") else accepts(auto, word)
                self.assertTrue(accepted, f"{mode} should accept {word!r}")
            for word in REJECT_ABB:
                accepted = self.output_accepts(auto, word) if mode in ("moore", "mealy") else accepts(auto, word)
                self.assertFalse(accepted, f"{mode} should reject {word!r}")
            self.assertEqual(auto["alphabet"], ["a", "b"])
            self.assertEqual(auto["type"], mode)

    def test_pyfoma_rejects_transducer_regex_arcs(self):
        with self.assertRaisesRegex(ValueError, "single-tape acceptor"):
            build("a:b", "mealy", "pyfoma")

    def test_pyfoma_wildcard_requires_an_explicit_alphabet(self):
        with self.assertRaisesRegex(ValueError, "explicit finite alphabet"):
            build(".", "mealy", "pyfoma")

    def test_pyfoma_rejects_slash_delimiters_with_hint(self):
        with self.assertRaisesRegex(ValueError, "surrounding /.../ slashes"):
            build("/a(b|c)*/", "dfa", "pyfoma")

    def test_bounded_repetition_uses_native_python_regex(self):
        auto = build("[ab]*a[ab]{5}", "dfa", "python")
        self.assertEqual(auto["alphabet"], ["a", "b"])
        self.assertTrue(accepts(auto, "abbbbb"))
        self.assertTrue(accepts(auto, "baaaaaa"))
        self.assertFalse(accepts(auto, "bbbbbb"))
        self.assertFalse(accepts(auto, "abbbb"))

    def test_pyfoma_rejects_weights_not_representable_in_output_models(self):
        weighted_arc = FST()
        target = State()
        weighted_arc.initialstate.add_transition(target, ("a",), 1.0)
        weighted_arc.states.add(target)
        weighted_arc.finalstates.add(target)
        with patch("pyfoma.FST.re", return_value=weighted_arc):
            with self.assertRaisesRegex(ValueError, "non-zero transition weights"):
                build("a", "dfa", "pyfoma")

        weighted_final = FST()
        weighted_final.initialstate.finalweight = 1.0
        weighted_final.finalstates.add(weighted_final.initialstate)
        with patch("pyfoma.FST.re", return_value=weighted_final):
            with self.assertRaisesRegex(ValueError, "non-zero final weights"):
                build("a", "nfa", "pyfoma")


class PyformlangTextbookRegex(unittest.TestCase):
    def test_native_textbook_regex_uses_explicit_concatenation(self):
        auto = build("(a+b)*.a.b.b", "dfa", "pyformlang")
        self.assertEqual(auto["alphabet"], ["a", "b"])
        for word in ACCEPT_ABB:
            self.assertTrue(accepts(auto, word), word)
        for word in REJECT_ABB:
            self.assertFalse(accepts(auto, word), word)

    def test_native_textbook_regex_supports_all_machine_outputs(self):
        for mode in ("nfa", "dfa", "moore", "mealy"):
            auto = build("a.b", mode, "pyformlang")
            self.assertEqual(auto["type"], mode)
            self.assertEqual(auto["alphabet"], ["a", "b"])
            if mode == "nfa":
                self.assertTrue(accepts(auto, "ab"))


if __name__ == "__main__":
    unittest.main()
