
"""Minimal tiered regex test harness for comparing finite-automata backends
and bridging their DFAs into Lean 4 via PyPantograph.

Note: all lean_pantograph_* adapters share a single Server(imports=["Init"]) instance.
"""

from __future__ import annotations

import re
import string
import sys
from collections import deque
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

sys.path.insert(
    0,
    str(Path(__file__).resolve().parents[2] / "src" / "python"),
)


@dataclass(frozen=True)
class RegexCase:
    tier: int
    name: str
    pattern: str
    accept: tuple[str, ...]
    reject: tuple[str, ...]
    note: str = ""


CASES: tuple[RegexCase, ...] = (
    # Tier 0: Formal-theory edge cases
    RegexCase(0, "empty_string", "", ("",), ("a",), "Epsilon / empty string"),
    RegexCase(0, "nested_star", "(a*)*", ("", "a", "aaa"), ("b",), "Nullable Kleene star"),
    # Tier 1: Core Type-3 (from LMU regex notes)
    RegexCase(1, "alt_gray_grey", "gray|grey", ("gray", "grey"), ("groy", "a gray")),
    RegexCase(1, "group_alt", "gr(a|e)y", ("gray", "grey"), ("gr", "graey")),
    RegexCase(1, "kleene_star", "go*gle", ("ggle", "gogle", "google"), ("goolge",)),
    RegexCase(
        1,
        "nested_opt",
        "rege(x(es)?|xps?)",
        ("regex", "regexes", "regexp", "regexps"),
        ("reg", "regexs"),
    ),
    # Tier 2: Convenience Type-3
    RegexCase(2, "plus_quant", "go+gle", ("gogle", "google"), ("ggle",)),
    RegexCase(2, "group_plus", "g(oog)+le", ("google", "googoogle"), ("ggle", "gogole")),
    RegexCase(2, "exact_repeat", "z{3}", ("zzz",), ("zz", "zzzz")),
    RegexCase(2, "range_repeat", "z{3,6}", ("zzz", "zzzzzz"), ("zz", "zzzzzzz")),
    RegexCase(2, "char_class", "gr[ae]y", ("gray", "grey"), ("gry",)),
    RegexCase(2, "char_range", "[b-chm-pP]at|ot", ("bat", "cat", "Pat", "ot"), ("aat", "zat")),
    # Tier 3: Escaping & Shorthands
    RegexCase(3, "escaped_star", r"[Bb]rainf\*\*k", ("Brainf**k", "brainf**k"), ("brainfxxk",)),
    RegexCase(3, "digit_zip", r"\d{5}(-\d{4})?", ("22192", "22192-1234"), ("2219", "abcde")),
    RegexCase(3, "neg_class", r"[^i*&2@]", ("a", "Z"), ("i", "*", "@")),
    # Tier 4: Non-regular / Anchored (expected reject in pure automata engines)
    RegexCase(4, "anchors", r"^dog$", ("dog",), ("doggy", "adog")),
    RegexCase(4, "lookahead", r"Hillary(?=\s+Clinton)", ("Hillary",), ("Hillary Makasa",)),
    RegexCase(4, "backref", r"<(\w+)>[^<]*</\1>", ("<b>hi</b>",), ("<b>hi</i>",)),
)

# Equivalent expressions for the project's four input dialects. The examples
# and expected words above remain the source of the comparison cases.
PROJECT_PATTERNS = {
    "alt_gray_grey": ("gray|grey", "gray|grey", "g.r.a.y+g.r.e.y", "gray+grey"),
    "group_alt": ("gr(a|e)y", "gr(a|e)y", "g.r.(a+e).y", "gr(a+e)y"),
    "kleene_star": ("go*gle", "go*gle", "g.o*.g.l.e", "go*gle"),
    "plus_quant": ("go+gle", "go+gle", "g.o.o*.g.l.e", "goo*gle"),
    "range_repeat": ("z{3,6}", "z{3,6}", "z.z.z.(epsilon+z).(epsilon+z).(epsilon+z)",
                     "zzz(ε+z)(ε+z)(ε+z)"),
    "char_class": ("gr[ae]y", "gr[ae]y", "g.r.(a+e).y", "gr(a+e)y"),
    "empty_string": ("$", "''", "$", "ε"),
}
PROJECT_SYNTAXES = ("python", "pyfoma", "pyformlang", "theory")


def project_accepts(machine: dict, word: str) -> bool:
    """Evaluate the editor's exact token labels, including epsilon closure."""
    epsilon, moves = {}, {}
    for edge in machine["edges"]:
        if edge["symbol"] == "ε":
            epsilon.setdefault(edge["from"], set()).add(edge["to"])
        else:
            moves.setdefault((edge["from"], edge["symbol"]), set()).add(edge["to"])

    def close(states):
        reached, pending = set(states), list(states)
        while pending:
            for target in epsilon.get(pending.pop(), ()):
                if target not in reached:
                    reached.add(target)
                    pending.append(target)
        return reached

    current = close(machine["starts"])
    for char in word:
        current = close({target for state in current for target in moves.get((state, char), ())})
    return bool(current.intersection(machine["accepts"]))


def project_cases():
    return (case for case in CASES if case.name in PROJECT_PATTERNS)


def compile_project_case(case: RegexCase, syntax: str, mode: str):
    from automata_integration import regex_to_automaton

    pattern = PROJECT_PATTERNS[case.name][PROJECT_SYNTAXES.index(syntax)]
    return regex_to_automaton({"regex": pattern, "syntax": syntax, "mode": mode})


def project_matrix():
    """Print sizes and checked sample mismatches; exit unsuccessfully on discrepancies."""
    failures = 0
    print("case\tsyntax\tmode\tstates\ttransitions\tresult")
    for case in project_cases():
        for syntax in PROJECT_SYNTAXES:
            for mode in ("nfa", "dfa"):
                machine = compile_project_case(case, syntax, mode)
                mismatches = [repr(word) for word in case.accept if not project_accepts(machine, word)]
                mismatches += [repr(word) for word in case.reject if project_accepts(machine, word)]
                failures += bool(mismatches)
                result = "MISMATCH " + ", ".join(mismatches) if mismatches else "PASS"
                print(f"{case.name}\t{syntax}\t{mode}\t{len(machine['nodes'])}\t{len(machine['edges'])}\t{result}")
    return failures


SIZE_CASES = (
    ("epsilon", "$", "''"),
    ("duplicate union", "a|a", "a|a"),
    ("ends in abb", "(a|b)*abb", "(a|b)*abb"),
    ("sixth from end", "[ab]*a[ab]{5}", "[ab]*a[ab]{5}"),
    ("lowercase letter", "[a-z]", "[a-z]"),
    ("optional suffix", "(ab|a)*b?", "(ab|a)*b?"),
    ("bounded repeat", "z{3,6}", "z{3,6}"),
    ("all binary strings", "(a|b)*", "(a|b)*"),
    ("alternatives", "gray|grey", "gray|grey"),
    ("factored", "gr(a|e)y", "gr(a|e)y"),
)


def distinguishing_word(left: dict, right: dict):
    """Return a token tuple witnessing a difference, or None for equivalence."""
    def transitions(machine):
        epsilon, moves = {}, {}
        for edge in machine["edges"]:
            table, key = (epsilon, edge["from"]) if edge["symbol"] == "ε" else (
                moves, (edge["from"], edge["symbol"])
            )
            table.setdefault(key, set()).add(edge["to"])

        def close(states):
            reached, pending = set(states), list(states)
            while pending:
                for target in epsilon.get(pending.pop(), ()):
                    if target not in reached:
                        reached.add(target)
                        pending.append(target)
            return frozenset(reached)

        def advance(states, symbol):
            return close({target for state in states for target in moves.get((state, symbol), ())})

        return close(machine["starts"]), advance

    left_start, left_move = transitions(left)
    right_start, right_move = transitions(right)
    alphabet = sorted(set(left["alphabet"]) | set(right["alphabet"]))
    queue = deque([(left_start, right_start, ())])
    seen = {(left_start, right_start)}
    while queue:
        left_states, right_states, word = queue.popleft()
        if bool(left_states.intersection(left["accepts"])) != bool(right_states.intersection(right["accepts"])):
            return word
        for symbol in alphabet:
            pair = (left_move(left_states, symbol), right_move(right_states, symbol))
            if pair not in seen:
                seen.add(pair)
                queue.append((*pair, word + (symbol,)))
    return None


def epsilon_free_nfa(machine: dict):
    """Test-only native epsilon elimination, retaining the editor's state IDs."""
    from pyformlang.finite_automaton import Epsilon, EpsilonNFA, State, Symbol

    states = [node["id"] if isinstance(node, dict) else node for node in machine["nodes"]]
    original = EpsilonNFA()
    for state in machine["starts"]:
        original.add_start_state(State(state))
    for state in machine["accepts"]:
        original.add_final_state(State(state))
    for edge in machine["edges"]:
        symbol = Epsilon() if edge["symbol"] == "ε" else Symbol(edge["symbol"])
        original.add_transition(State(edge["from"]), symbol, State(edge["to"]))
    converted = original.remove_epsilon_transitions()
    edges = [
        {"from": state, "to": target.value, "symbol": symbol}
        for state in states
        for symbol in machine["alphabet"]
        for target in sorted(converted(State(state), Symbol(symbol)), key=lambda item: item.value)
    ]
    return {
        "nodes": states,
        "starts": machine["starts"][:],
        "accepts": [state for state in states if converted.is_final_state(State(state))],
        "alphabet": machine["alphabet"][:],
        "edges": edges,
    }


def epsilon_free_report():
    from automata_integration import regex_to_automaton

    failures = 0
    print("case\tsyntax\tepsilon-NFA states/edges\tepsilon-free NFA states/edges\tequivalence")
    for name, python_pattern, pyfoma_pattern in SIZE_CASES:
        for syntax, pattern in (("python", python_pattern), ("pyfoma", pyfoma_pattern)):
            original = regex_to_automaton({"regex": pattern, "syntax": syntax, "mode": "nfa"})
            converted = epsilon_free_nfa(original)
            witness = distinguishing_word(original, converted)
            failures += witness is not None
            result = f"FAIL {witness!r}" if witness is not None else "PASS"
            print(f"{name}\t{syntax}\t{len(original['nodes'])}/{len(original['edges'])}"
                  f"\t{len(converted['nodes'])}/{len(converted['edges'])}\t{result}")
    return failures


def minimized_complete_dfa(machine: dict):
    """Prototype: minimize a generated DFA, keeping its alphabet and completeness."""
    from pyformlang.finite_automaton import DeterministicFiniteAutomaton, Symbol
    from automata_integration import _complete_dfa, _pyformlang_to_dict

    dfa = DeterministicFiniteAutomaton()
    for state in machine["starts"]:
        dfa.add_start_state(state)
    for state in machine["accepts"]:
        dfa.add_final_state(state)
    for edge in machine["edges"]:
        dfa.add_transition(edge["from"], Symbol(edge["symbol"]), edge["to"])
    result = _pyformlang_to_dict(dfa.minimize())
    result["alphabet"] = machine["alphabet"][:]
    if not result["accepts"]:
        result["edges"] = [{"from": 0, "to": 0, "symbol": sym} for sym in result["alphabet"]]
    else:
        result = _complete_dfa(result)
    result["nodes"] = list(range(result["states"]))
    return result


def uncapped_python_dfa(pattern: str):
    """Measure an intermediate DFA before the editor applies output limits."""
    from automata_integration import _build_python_nfa, _complete_dfa, _determinize_nfa

    result = _complete_dfa(_determinize_nfa(_build_python_nfa(pattern)))
    result["nodes"] = list(range(result["states"]))
    return result


def size_report():
    from automata_integration import regex_to_automaton

    failures = 0
    print("case\tsyntax\tnfa states/edges\tdfa states/edges\tminimized complete dfa states/edges\tequivalence")
    for name, python_pattern, pyfoma_pattern in SIZE_CASES:
        reference = None
        for syntax, pattern in (("python", python_pattern), ("pyfoma", pyfoma_pattern)):
            nfa, dfa = (regex_to_automaton({"regex": pattern, "syntax": syntax, "mode": mode})
                        for mode in ("nfa", "dfa"))
            minimized = minimized_complete_dfa(dfa)
            comparisons = [distinguishing_word(nfa, dfa), distinguishing_word(dfa, minimized)]
            if reference is not None:
                comparisons.append(distinguishing_word(reference, nfa))
            else:
                reference = nfa
            mismatches = [word for word in comparisons if word is not None]
            failures += bool(mismatches)
            counts = [f"{len(m['nodes'])}/{len(m['edges'])}" for m in (nfa, dfa, minimized)]
            result = f"FAIL {mismatches!r}" if mismatches else "PASS"
            print(f"{name}\t{syntax}\t" + "\t".join(counts) + "\t" + result)
    pattern = "[a-z][a-z][a-z]"
    intermediate = uncapped_python_dfa(pattern)
    minimized = minimized_complete_dfa(intermediate)
    foma = regex_to_automaton({"regex": pattern, "syntax": "pyfoma", "mode": "dfa"})
    mismatches = [word for word in (distinguishing_word(intermediate, minimized),
                                     distinguishing_word(intermediate, foma)) if word is not None]
    failures += bool(mismatches)
    result = f"FAIL {mismatches!r}" if mismatches else "PASS"
    print(f"three lowercase letters\tpython (pre-limit)\t—\t{len(intermediate['nodes'])}/{len(intermediate['edges'])}"
          f"\t{len(minimized['nodes'])}/{len(minimized['edges'])}\t{result}")
    return failures


Adapter = Callable[[str], Callable[[str], bool]]

MAX_LEAN_DFA_EDGES = 100

_DFA_EVAL_LEAN = """
def stepDfa (d : RegexNFA.DFA) (s : Nat) (c : Char) : Option Nat :=
  (d.transitions.find? (fun t => t.1 == s && t.2.1 == c)).map (fun t => t.2.2)

def runDfa (d : RegexNFA.DFA) (s : Nat) : List Char → Option Nat
  | [] => some s
  | c :: cs => match stepDfa d s c with | some s' => runDfa d s' cs | none => none

def acceptsWord (d : RegexNFA.DFA) (w : String) : Bool :=
  match runDfa d d.start w.toList with
  | some s => d.accepts.contains s
  | none => false
"""

_SHARED_LEAN: dict[str, object] = {}


def _get_lean_ctx():
    if "server" in _SHARED_LEAN:
        return _SHARED_LEAN
    from pantograph import Server

    from classic_regex import parse_classic_regex
    from lean_integration import _compile_errors
    from lean_regex_check import (
        _REGEX_NFA_LEAN_SOURCE,
        _SUBSET_LEAN_SOURCE,
        _ast_to_lean_term,
        _char_literal,
    )

    _SHARED_LEAN["server"] = Server(imports=["Init"], timeout=120)
    _SHARED_LEAN["parse_classic_regex"] = parse_classic_regex
    _SHARED_LEAN["compile_errors"] = _compile_errors
    _SHARED_LEAN["base_src"] = _REGEX_NFA_LEAN_SOURCE + _SUBSET_LEAN_SOURCE + _DFA_EVAL_LEAN
    _SHARED_LEAN["ast_to_lean"] = _ast_to_lean_term
    _SHARED_LEAN["char_lit"] = _char_literal
    return _SHARED_LEAN


def _lean_accepts(server, compile_errors, source: str, word: str) -> bool:
    from lean_integration import _lean_string

    term = f"acceptsWord dfa {_lean_string(word)}"
    errors_true = compile_errors(server.check_compile(f"{source}\ntheorem chk : {term} = true := by decide\n"))
    if not errors_true:
        return True
    errors_false = compile_errors(server.check_compile(f"{source}\ntheorem chk : {term} = false := by decide\n"))
    if not errors_false:
        return False
    raise RuntimeError(f"Lean could not decide either result: {errors_true}; {errors_false}")


def _verify_dfa_in_lean(
    start: int,
    accepts: list[int],
    edges: list[tuple[int, str, int]],
    n_states: int,
) -> Callable[[str], bool]:
    if len(edges) > MAX_LEAN_DFA_EDGES:
        raise NotImplementedError(f"DFA too large for Lean decide ({len(edges)} edges)")

    ctx = _get_lean_ctx()
    server = ctx["server"]
    compile_errors = ctx["compile_errors"]
    char_lit = ctx["char_lit"]
    edge_lit = ", ".join(f"({u}, {char_lit(c)}, {v})" for u, c, v in edges)
    acc_lit = ", ".join(str(a) for a in sorted(set(accepts)))
    src = (
        f"{ctx['base_src']}\n"
        f"def dfa : RegexNFA.DFA := {{ start := {start}, accepts := [{acc_lit}], transitions := [{edge_lit}], numStates := {n_states} }}\n"
    )

    def accepts_word(s: str) -> bool:
        return _lean_accepts(server, compile_errors, src, s)

    return accepts_word


def _build_pynini_map():
    import pynini

    def lit(s: str) -> pynini.Fst:
        return pynini.accep(pynini.escape(s), token_type="utf8")

    def opt(fst: pynini.Fst) -> pynini.Fst:
        return pynini.union(lit(""), fst)

    def plus(fst: pynini.Fst) -> pynini.Fst:
        return fst.closure(1, 0)

    def char_class(chars: str) -> pynini.Fst:
        return pynini.union(*(lit(c) for c in chars))

    neg_excluded = set("i*&2@")
    neg_alpha = "".join(c for c in string.printable if c not in neg_excluded)

    return lit, {
        "": lit(""),
        "(a*)*": lit("a").closure().closure(),
        "gray|grey": pynini.union(lit("gray"), lit("grey")),
        "gr(a|e)y": lit("gr") + pynini.union(lit("a"), lit("e")) + lit("y"),
        "go*gle": lit("g") + lit("o").closure() + lit("gle"),
        "rege(x(es)?|xps?)": lit("rege")
        + pynini.union(lit("x") + opt(lit("es")), lit("xp") + opt(lit("s"))),
        "go+gle": lit("g") + plus(lit("o")) + lit("gle"),
        "g(oog)+le": lit("g") + plus(lit("oog")) + lit("le"),
        "z{3}": lit("z").closure(3, 3),
        "z{3,6}": lit("z").closure(3, 6),
        "gr[ae]y": lit("gr") + char_class("ae") + lit("y"),
        "[b-chm-pP]at|ot": pynini.union(char_class("bchmnopP") + lit("at"), lit("ot")),
        r"[Bb]rainf\*\*k": char_class("Bb") + lit("rainf**k"),
        r"\d{5}(-\d{4})?": (
            char_class("0123456789").closure(5, 5)
            + opt(lit("-") + char_class("0123456789").closure(4, 4))
        ),
        r"[^i*&2@]": char_class(neg_alpha),
    }


def make_python_re_adapter() -> Adapter:
    def compile_fn(pattern: str) -> Callable[[str], bool]:
        compiled = re.compile(pattern)
        return lambda s: compiled.fullmatch(s) is not None

    return compile_fn


def make_pyformlang_adapter() -> Adapter:
    from pyformlang.regular_expression import PythonRegex

    def compile_fn(pattern: str) -> Callable[[str], bool]:
        regex = PythonRegex(pattern)
        return lambda s: regex.accepts(s)

    return compile_fn


def make_pyfoma_adapter(normalize: bool = False) -> Adapter:
    from pyfoma import FST

    def compile_fn(pattern: str) -> Callable[[str], bool]:
        if normalize:
            if pattern == "":
                pattern = "''"
            pattern = pattern.replace(r"\d", "[0-9]")
        fst = FST.re(pattern)
        return lambda s: next(fst.generate(s), None) is not None

    return compile_fn


def make_automata_lib_adapter() -> Adapter:
    from automata.fa.nfa import NFA

    def compile_fn(pattern: str) -> Callable[[str], bool]:
        nfa = NFA.from_regex(pattern)
        return lambda s: nfa.accepts_input(s)

    return compile_fn


def make_pynini_adapter() -> Adapter:
    import pynini

    lit, compiled = _build_pynini_map()

    def compile_fn(pattern: str) -> Callable[[str], bool]:
        if pattern not in compiled:
            raise NotImplementedError("No Pynini FST mapping for this pattern")
        fst = compiled[pattern]
        def accepts(s: str) -> bool:
            composed = lit(s) @ fst
            composed.connect()
            return composed.start() != pynini.NO_STATE_ID

        return accepts

    return compile_fn


def make_lean_pantograph_adapter() -> Adapter:
    ctx = _get_lean_ctx()
    server = ctx["server"]
    compile_errors = ctx["compile_errors"]
    parse_classic_regex = ctx["parse_classic_regex"]
    ast_to_lean = ctx["ast_to_lean"]
    base_src = ctx["base_src"]

    def compile_fn(pattern: str) -> Callable[[str], bool]:
        ast = parse_classic_regex(pattern)
        lean_term = ast_to_lean(ast)
        src = (
            f"{base_src}\n"
            f"def dfa : RegexNFA.DFA := RegexNFA.subsetConstruct (RegexNFA.compileRegex {lean_term})\n"
        )

        def accepts(s: str) -> bool:
            return _lean_accepts(server, compile_errors, src, s)

        return accepts

    return compile_fn


def make_lean_pantograph_pynini_adapter() -> Adapter:
    import pynini

    _get_lean_ctx()
    _, compiled = _build_pynini_map()

    def compile_fn(pattern: str) -> Callable[[str], bool]:
        if pattern not in compiled:
            raise NotImplementedError("No Pynini FST mapping for this pattern")
        fst = pynini.determinize(compiled[pattern].copy().rmepsilon()).minimize()
        states = list(fst.states())
        idx = {s: i for i, s in enumerate(states)}
        start = idx[fst.start()]
        zero_w = pynini.Weight.zero(fst.weight_type())
        accepts = [idx[s] for s in states if fst.final(s) != zero_w]
        edges: list[tuple[int, str, int]] = []
        for s in states:
            for arc in fst.arcs(s):
                if 0x20 <= arc.ilabel <= 0x7E:
                    edges.append((idx[s], chr(arc.ilabel), idx[arc.nextstate]))
        return _verify_dfa_in_lean(start, accepts, edges, len(states))

    return compile_fn


def make_lean_pantograph_pyfoma_adapter() -> Adapter:
    from pyfoma import FST

    _get_lean_ctx()

    def compile_fn(pattern: str) -> Callable[[str], bool]:
        if pattern == "":
            pattern = "''"
        pattern = pattern.replace(r"\d", "[0-9]")
        fst = FST.re(pattern).determinize().minimize()
        states = list(fst.states)
        idx = {s: i for i, s in enumerate(states)}
        start = idx[fst.initialstate]
        accepts = [idx[s] for s in fst.finalstates if s in idx]
        edges: list[tuple[int, str, int]] = []
        for s in states:
            for label, dsts in s.transitions.items():
                sym = label[0] if isinstance(label, tuple) else label
                if isinstance(sym, str) and len(sym) == 1:
                    for tr in dsts:
                        dst = tr.targetstate
                        if dst in idx:
                            edges.append((idx[s], sym, idx[dst]))
        return _verify_dfa_in_lean(start, accepts, edges, len(states))

    return compile_fn


def make_lean_pantograph_pyformlang_adapter() -> Adapter:
    from pyformlang.regular_expression import PythonRegex

    _get_lean_ctx()

    def compile_fn(pattern: str) -> Callable[[str], bool]:
        dfa = PythonRegex(pattern).to_epsilon_nfa().to_deterministic()
        states = list(dfa.states)
        idx = {s: i for i, s in enumerate(states)}
        start = idx[dfa.start_state]
        accepts = [idx[s] for s in dfa.final_states]
        edges: list[tuple[int, str, int]] = []
        for src, trans in dfa.to_dict().items():
            for sym, dst in trans.items():
                ch = str(sym)
                if len(ch) == 1:
                    edges.append((idx[src], ch, idx[dst]))
        return _verify_dfa_in_lean(start, accepts, edges, len(states))

    return compile_fn


def make_lean_pantograph_automata_lib_adapter() -> Adapter:
    from automata.fa.dfa import DFA
    from automata.fa.nfa import NFA

    _get_lean_ctx()

    def compile_fn(pattern: str) -> Callable[[str], bool]:
        dfa = DFA.from_nfa(NFA.from_regex(pattern)).minify()
        states = list(dfa.states)
        idx = {s: i for i, s in enumerate(states)}
        start = idx[dfa.initial_state]
        accepts = [idx[s] for s in dfa.final_states]
        edges: list[tuple[int, str, int]] = []
        for src, trans in dfa.transitions.items():
            for sym, dst in trans.items():
                if len(sym) == 1:
                    edges.append((idx[src], sym, idx[dst]))
        return _verify_dfa_in_lean(start, accepts, edges, len(states))

    return compile_fn


def make_lean_pantograph_python_re_adapter() -> Adapter:
    def compile_fn(pattern: str) -> Callable[[str], bool]:
        raise NotImplementedError("Backtracking VM; no general DFA conversion")

    return compile_fn


BACKENDS: dict[str, Callable[[], Adapter]] = {
    "python_re": make_python_re_adapter,
    "pyformlang": make_pyformlang_adapter,
    "pyfoma": lambda: make_pyfoma_adapter(normalize=False),
    "pyfoma_norm": lambda: make_pyfoma_adapter(normalize=True),
    "automata_lib": make_automata_lib_adapter,
    "pynini": make_pynini_adapter,
    "lean_pantograph": make_lean_pantograph_adapter,
    "lean_pantograph_pynini": make_lean_pantograph_pynini_adapter,
    "lean_pantograph_pyfoma": make_lean_pantograph_pyfoma_adapter,
    "lean_pantograph_pyformlang": make_lean_pantograph_pyformlang_adapter,
    "lean_pantograph_automata_lib": make_lean_pantograph_automata_lib_adapter,
    "lean_pantograph_python_re": make_lean_pantograph_python_re_adapter,
}


def run_case(adapter: Adapter, case: RegexCase) -> str:
    try:
        accepts = adapter(case.pattern)
    except NotImplementedError as exc:
        return f"TODO ({exc})"
    except Exception as exc:
        return f"PARSE_ERR ({type(exc).__name__})"

    try:
        missed = [s for s in case.accept if not accepts(s)]
        false_pos = [s for s in case.reject if accepts(s)]
    except Exception as exc:
        return f"MATCH_ERR ({type(exc).__name__})"

    if not missed and not false_pos:
        return "PASS"
    return f"MISMATCH (miss={missed}, fp={false_pos})"


def main() -> None:
    active: dict[str, Adapter] = {}
    for name, factory in BACKENDS.items():
        try:
            active[name] = factory()
        except ImportError:
            print(f"[SKIP] {name}: package not installed")
        except Exception as exc:
            print(f"[SKIP] {name}: {exc}")

    if not active:
        print("No backends available. Install at least one package to run checks.")
        return

    header = ["Tier", "Case"] + list(active.keys())
    print("\t".join(header))
    for case in CASES:
        row = [str(case.tier), case.name] + [run_case(fn, case) for fn in active.values()]
        print("\t".join(row))


if __name__ == "__main__":
    if sys.argv[1:] == ["--project-matrix"]:
        raise SystemExit(bool(project_matrix()))
    if sys.argv[1:] == ["--size-report"]:
        raise SystemExit(bool(size_report()))
    if sys.argv[1:] == ["--epsilon-free-report"]:
        raise SystemExit(bool(epsilon_free_report()))
    main()
