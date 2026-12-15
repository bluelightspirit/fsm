"""Convert each Pyformlang machine for (a|b)*abb back into a regex."""

from __future__ import annotations

import json
from pathlib import Path

from pyformlang.finite_automaton import DeterministicFiniteAutomaton, Epsilon, EpsilonNFA, State
from pyformlang.regular_expression import PythonRegex

from build_mealy_moore import (
    CASE,
    dfa as regex_dfa,
    final_ids,
    mealy_fst,
    moore_fst,
    output_name,
    start_id,
    states,
    table,
)


HERE = Path(__file__).resolve().parent
regex = PythonRegex(CASE["regex"])
epsilon_nfa = regex.to_epsilon_nfa()
nfa = epsilon_nfa.remove_epsilon_transitions()
dfa = regex_dfa


def mealy_input_acceptor() -> DeterministicFiniteAutomaton:
    """Remember the last Mealy output; the empty word begins as reject."""
    machine = DeterministicFiniteAutomaton()
    start_state = (start_id, False)
    machine.add_start_state(State(start_state))
    alphabet = sorted(dfa.symbols, key=lambda x: str(x.value))
    for source, symbol_id, target in table:
        # table stores alphabet IDs, while the Pyformlang FST uses raw symbols.
        raw_symbol = str(alphabet[symbol_id].value)
        for previous_output in (False, True):
            source_state = State((source, previous_output))
            output = output_name(target) == "accept"
            target_state = State((target, output))
            machine.add_transition(source_state, raw_symbol, target_state)
            if output:
                machine.add_final_state(target_state)
    return machine


def moore_input_acceptor() -> EpsilonNFA:
    """Use the Moore FST's epsilon input edge for its initial state output."""
    machine = EpsilonNFA()
    initial_fst_state = ("moore-initial",)
    machine.add_start_state(initial_fst_state)
    machine.add_transition(initial_fst_state, Epsilon(), start_id)
    for state in range(len(states)):
        if state in final_ids:
            machine.add_final_state(state)
    for (source, input_symbol), edges in moore_fst.transitions.items():
        if input_symbol == "epsilon":
            continue
        for target, outputs in edges:
            # Confirm that the Moore FST edge really outputs the destination
            # state's output before treating it as an input-acceptor edge.
            if outputs != [output_name(target)]:
                raise AssertionError(f"Unexpected Moore output on {source} / {input_symbol}: {outputs}")
            machine.add_transition(source, input_symbol, target)
    return machine


machines = {
    "epsilon-NFA": epsilon_nfa,
    "NFA (epsilon removed)": nfa,
    "DFA": dfa,
    "Mealy FST input language": mealy_input_acceptor(),
    "Moore FST input language": moore_input_acceptor(),
}

def run_conversions() -> dict:
    results = []
    for name, machine in machines.items():
        try:
            converted_regex = machine.to_regex()
        except Exception as error:
            raise RuntimeError(f"Pyformlang to_regex failed for {name}") from error
        converted_automaton = converted_regex.to_epsilon_nfa()
        equivalent = converted_automaton.is_equivalent_to(epsilon_nfa)
        if not equivalent:
            raise AssertionError(f"Regex from {name} is not equivalent to {CASE['regex']}")
        sample_checks = []
        for word in CASE["accepted"] + CASE["rejected"]:
            expected = word in CASE["accepted"]
            accepted = converted_automaton.accepts(list(word))
            sample_checks.append({"word": word, "expected": expected, "actual": accepted})
            if accepted != expected:
                raise AssertionError(f"Regex from {name} disagrees for {word!r}")
        results.append({
            "machine": name,
            "regex": str(converted_regex),
            "equivalent_to_original": equivalent,
            "sample_checks": sample_checks,
        })

    report = {
        "source_regex": CASE["regex"],
        "conversions": results,
        "mealy_acceptor_construction": "State is (original DFA state, last output is accept); empty word starts in reject.",
        "moore_acceptor_construction": "An epsilon-input edge emits the initial Moore output; accepting target states output accept.",
    }
    (HERE / "reverse_regex_results.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"Converted {len(machines)} machine forms back to equivalent regexes")
    for item in results:
        print(f"{item['machine']}: {item['regex']}")
    return report


if __name__ == "__main__":
    run_conversions()
