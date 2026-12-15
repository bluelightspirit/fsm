"""Right-linear CFG -> epsilon-NFA / DFA / Mealy FST / Moore FST.

Each machine for (a|b)*abb is written as a right-linear CFG straight from its
transition table, then that grammar is converted back into finite machines.
This only works for the regular (right-linear) subset of CFGs: a general CFG can
describe a nonregular language, so no CFG -> DFA algorithm exists for all CFGs
(Pyformlang's general route is CFG -> PDA).
"""

from __future__ import annotations

import itertools
import json
from pathlib import Path

from pyformlang.cfg import CFG, Production, Variable, Terminal
from pyformlang.finite_automaton import (
    DeterministicFiniteAutomaton,
    Epsilon,
    EpsilonNFA,
    State,
)
from pyformlang.fst import FST

from build_mealy_moore import CASE, mealy_fst as source_mealy, moore_fst as source_moore
from test_reverse_regex import epsilon_nfa as original, machines


HERE = Path(__file__).resolve().parent
words = CASE["accepted"] + CASE["rejected"]
expected = {word: word in CASE["accepted"] for word in words}
ALPHABET = sorted(CASE["alphabet"])


def machine_to_right_linear_cfg(machine) -> CFG:
    """One variable per state. q -> a r per edge, q -> r per epsilon edge, f -> epsilon per final."""
    states = sorted(machine.states, key=lambda s: str(s.value))
    names = {state: Variable(f"Q{i}") for i, state in enumerate(states)}
    start = Variable("S")
    productions = [Production(start, [names[s]]) for s in machine.start_states]
    for source, edges in machine.to_dict().items():
        for symbol, targets in edges.items():
            if not isinstance(targets, (set, frozenset)):
                targets = [targets]
            for target in targets:
                body = [names[target]] if isinstance(symbol, Epsilon) else [Terminal(str(symbol.value)), names[target]]
                productions.append(Production(names[source], body))
    productions += [Production(names[s], []) for s in machine.final_states]
    return CFG(
        variables=set(names.values()) | {start},
        terminals={Terminal(a) for a in ALPHABET},
        start_symbol=start,
        productions=set(productions),
    )


def assert_right_linear(grammar: CFG) -> None:
    for production in grammar.productions:
        body = production.body
        ok = (
            len(body) == 0
            or (len(body) == 1 and isinstance(body[0], (Variable, Terminal)))
            or (len(body) == 2 and isinstance(body[0], Terminal) and isinstance(body[1], Variable))
        )
        if not ok:
            raise AssertionError(f"Not right-linear: {production}")


def cfg_to_enfa(grammar: CFG) -> EpsilonNFA:
    """A -> aB: a-edge; A -> B: epsilon edge; A -> a: a-edge to accept; A -> eps: A final."""
    accept = State("ACCEPT")
    nfa = EpsilonNFA()
    nfa.add_start_state(State(str(grammar.start_symbol.value)))
    nfa.add_final_state(accept)
    for production in grammar.productions:
        head = State(str(production.head.value))
        body = production.body
        if not body:
            nfa.add_final_state(head)
        elif len(body) == 1 and isinstance(body[0], Variable):
            nfa.add_transition(head, Epsilon(), State(str(body[0].value)))
        elif len(body) == 1:
            nfa.add_transition(head, str(body[0].value), accept)
        else:
            nfa.add_transition(head, str(body[0].value), State(str(body[1].value)))
    return nfa


def complete_dfa(dfa: DeterministicFiniteAutomaton) -> DeterministicFiniteAutomaton:
    """Return a total DFA (adds a sink only if some transition is missing)."""
    total = DeterministicFiniteAutomaton()
    sink = State("sink")
    needs_sink = False
    for state in dfa.states:
        for symbol in ALPHABET:
            targets = dfa(state, symbol)
            if targets:
                total.add_transition(state, symbol, next(iter(targets)))
            else:
                total.add_transition(state, symbol, sink)
                needs_sink = True
    if needs_sink:
        for symbol in ALPHABET:
            total.add_transition(sink, symbol, sink)
    total.add_start_state(next(iter(dfa.start_states)) if hasattr(dfa, "start_states") else dfa.start_state)
    for state in dfa.final_states:
        total.add_final_state(state)
    return total


def dfa_to_fsts(dfa: DeterministicFiniteAutomaton):
    """Acceptor-style Mealy (output per consumed symbol) and Moore (initial epsilon edge)."""
    ids = {state: i for i, state in enumerate(sorted(dfa.states, key=lambda s: str(s.value)))}
    finals = {ids[s] for s in dfa.final_states}
    out = lambda i: "accept" if i in finals else "reject"
    start = ids[dfa.start_state if hasattr(dfa, "start_state") else next(iter(dfa.start_states))]
    mealy, moore = FST(), FST()
    mealy.add_start_state(start)
    initial = ("moore-initial",)
    moore.add_start_state(initial)
    moore.add_transition(initial, "epsilon", start, [out(start)])
    for i in ids.values():
        mealy.add_final_state(i)
        moore.add_final_state(i)
    for state, i in ids.items():
        for symbol in ALPHABET:
            target = ids[next(iter(dfa(state, symbol)))]
            mealy.add_transition(i, symbol, target, [out(target)])
            moore.add_transition(i, symbol, target, [out(target)])
    return mealy, moore


def traces(fst: FST, word: str) -> list[tuple[str, ...]]:
    return sorted({tuple(t) for t in fst.translate(list(word))})


def write_grammar_listing(sections: list[str]) -> None:
    (HERE / "cfg_right_linear_grammars.md").write_text("\n".join(sections) + "\n", encoding="utf-8")


conversions = []
sections = [
    "# Right-linear CFGs built from each `(a|b)*abb` machine",
    "",
    "Each grammar is built directly from the machine's transition table, then parsed back into finite machines.",
]
exhaustive_words = ["".join(p) for n in range(0, 7) for p in itertools.product(ALPHABET, repeat=n)]

for name, machine in machines.items():
    grammar = machine_to_right_linear_cfg(machine)
    assert_right_linear(grammar)

    rebuilt_enfa = cfg_to_enfa(grammar)
    rebuilt_dfa = complete_dfa(rebuilt_enfa.to_deterministic())
    rebuilt_nfa = rebuilt_enfa.remove_epsilon_transitions()
    mealy, moore = dfa_to_fsts(rebuilt_dfa)

    equivalent_enfa = rebuilt_enfa.is_equivalent_to(original)
    equivalent_nfa = rebuilt_nfa.is_equivalent_to(original)
    equivalent_dfa = rebuilt_dfa.is_equivalent_to(original)
    if not (equivalent_enfa and equivalent_nfa and equivalent_dfa):
        raise AssertionError(f"CFG -> machine language mismatch for {name}")

    # Bounded exhaustive check (all words up to length 6) beyond the listed samples.
    for word in exhaustive_words:
        truth = original.accepts(list(word))
        if grammar.contains(list(word)) != truth:
            raise AssertionError(f"{name}: CFG disagrees with source on {word!r}")

    sample_results = []
    for word in words:
        mealy_trace = traces(mealy, word)
        moore_trace = traces(moore, word)
        if mealy_trace != traces(source_mealy, word) or moore_trace != traces(source_moore, word):
            raise AssertionError(f"{name}: rebuilt FST trace differs from source on {word!r}")
        # Final output of each trace must agree with acceptance.
        if (mealy_trace[0][-1:] == ("accept",)) != expected[word] and word:
            raise AssertionError(f"{name}: Mealy final output disagrees on {word!r}")
        if (moore_trace[0][-1] == "accept") != expected[word]:
            raise AssertionError(f"{name}: Moore final output disagrees on {word!r}")
        result = {
            "word": word,
            "expected_acceptance": expected[word],
            "cfg": grammar.contains(list(word)),
            "nfa": rebuilt_enfa.accepts(list(word)),
            "dfa": rebuilt_dfa.accepts(list(word)),
            "mealy_trace": list(mealy_trace[0]),
            "moore_trace": list(moore_trace[0]),
        }
        if not (result["cfg"] == result["nfa"] == result["dfa"] == expected[word]):
            raise AssertionError(f"{name}: acceptance mismatch {result}")
        sample_results.append(result)

    conversions.append({
        "source_machine": name,
        "right_linear_cfg_productions": len(grammar.productions),
        "reconstructed_enfa_states": len(rebuilt_enfa.states),
        "reconstructed_dfa_states": len(rebuilt_dfa.states),
        "reconstructed_mealy_fst_transitions": mealy.get_number_transitions(),
        "reconstructed_moore_fst_transitions": moore.get_number_transitions(),
        "equivalent_nfa": equivalent_nfa,
        "equivalent_dfa": equivalent_dfa,
        "bounded_exhaustive_words_checked": len(exhaustive_words),
        "sample_results": sample_results,
    })
    sections.extend([
        "", f"## {name}", "",
        f"Productions: {len(grammar.productions)}", "",
        "```text", "\n".join(sorted(grammar.to_text().splitlines())), "```",
    ])

report = {
    "source_regex": CASE["regex"],
    "sample_count_per_case": len(words),
    "conversions": conversions,
    "method": "machine -> right-linear CFG -> epsilon-NFA -> DFA -> acceptor-style Mealy/Moore FST",
    "scope_note": "This CFG -> finite-machine conversion is for right-linear grammars built from these regular-language machines. It is not an algorithm for converting arbitrary CFGs to finite automata.",
}
(HERE / "cfg_back_to_machines_results.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
write_grammar_listing(sections)
print(f"Converted {len(conversions)} right-linear CFGs back to epsilon-NFA, DFA, Mealy FST, and Moore FST")
for item in conversions:
    print(
        f"{item['source_machine']}: {item['right_linear_cfg_productions']} productions; "
        f"NFA {item['reconstructed_enfa_states']} states; DFA {item['reconstructed_dfa_states']} states; "
        f"all {len(item['sample_results'])} cases + {item['bounded_exhaustive_words_checked']} bounded words passed"
    )
