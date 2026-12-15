"""Build Mealy/Moore FSTs with Pyformlang and generate Lean test witnesses."""

from __future__ import annotations

import json
from pathlib import Path

from pyformlang.fst import FST
from pyformlang.regular_expression import PythonRegex


HERE = Path(__file__).resolve().parent
CASE = json.loads((HERE / "test_case.json").read_text(encoding="utf-8"))
dfa = PythonRegex(CASE["regex"]).to_epsilon_nfa().to_deterministic()
states = sorted(dfa.states, key=lambda state: str(state.value))
state_ids = {state: index for index, state in enumerate(states)}
alphabet = sorted(dfa.symbols, key=lambda symbol: str(symbol.value))
symbol_ids = {symbol: index for index, symbol in enumerate(alphabet)}
start_id = state_ids[dfa.start_state]
final_ids = sorted(state_ids[state] for state in dfa.final_states)

table: list[tuple[int, int, int]] = []
for state in states:
    for symbol in alphabet:
        targets = dfa(state, symbol)
        if len(targets) != 1:
            raise ValueError(f"Expected a total deterministic transition, got {state} / {symbol}: {targets}")
        target = next(iter(targets))
        table.append((state_ids[state], symbol_ids[symbol], state_ids[target]))


def output_name(state_id: int) -> str:
    return "accept" if state_id in final_ids else "reject"


# Pyformlang's FST is the actual Mealy/Moore oracle in this case.
mealy_fst = FST()
mealy_fst.add_start_state(start_id)
for state_id in range(len(states)):
    mealy_fst.add_final_state(state_id)
for source, symbol, target in table:
    mealy_fst.add_transition(
        source,
        str(alphabet[symbol].value),
        target,
        [output_name(target)],
    )

moore_initial = ("moore-initial",)
moore_fst = FST()
moore_fst.add_start_state(moore_initial)
moore_fst.add_transition(moore_initial, "epsilon", start_id, [output_name(start_id)])
for state_id in range(len(states)):
    moore_fst.add_final_state(state_id)
for source, symbol, target in table:
    moore_fst.add_transition(
        source,
        str(alphabet[symbol].value),
        target,
        [output_name(target)],
    )


def input_ids(word: str) -> list[int]:
    symbol_by_value = {str(symbol.value): symbol_ids[symbol] for symbol in alphabet}
    return [symbol_by_value[char] for char in word]


def lean_symbols(word: str) -> str:
    return "[" + ", ".join(
        f"(⟨{symbol_id}, by decide⟩ : Symbol)" for symbol_id in input_ids(word)
    ) + "]"


def lean_bools(values: list[str]) -> str:
    return "[" + ", ".join("true" if value == "accept" else "false" for value in values) + "]"


def lean_state(state_id: int, size: int) -> str:
    return f"(⟨{state_id}, by decide⟩ : Fin {size})"


def lean_output(name: str) -> str:
    return "true" if name == "accept" else "false"


mealy_rows = []
for (source, input_symbol), edges in mealy_fst.transitions.items():
    for target, outputs in edges:
        if len(outputs) != 1:
            raise ValueError(f"Expected one output per Mealy edge: {outputs}")
        symbol = symbol_ids[next(symbol for symbol in alphabet if str(symbol.value) == input_symbol)]
        mealy_rows.append(
            f"({lean_state(source, len(states))}, "
            f"(some {lean_state(symbol, len(alphabet))}, some {lean_output(outputs[0])}), "
            f"{lean_state(target, len(states))})"
        )

moore_rows = []
for (source, input_symbol), edges in moore_fst.transitions.items():
    for target, outputs in edges:
        if len(outputs) != 1:
            raise ValueError(f"Expected one output per Moore edge: {outputs}")
        target_state = len(states) if target == moore_initial else target
        source_state = len(states) if source == moore_initial else source
        if input_symbol == "epsilon":
            encoded_input = "none"
        else:
            symbol = symbol_ids[next(symbol for symbol in alphabet if str(symbol.value) == input_symbol)]
            encoded_input = f"some {lean_state(symbol, len(alphabet))}"
        moore_rows.append(
            f"({lean_state(source_state, len(states) + 1)}, "
            f"({encoded_input}, some {lean_output(outputs[0])}), "
            f"{lean_state(target_state, len(states) + 1)})"
        )

all_words = CASE["accepted"] + CASE["rejected"]
results = []
examples = []
for word in all_words:
    mealy_outputs = sorted({tuple(trace) for trace in mealy_fst.translate(list(word))})
    moore_outputs = sorted({tuple(trace) for trace in moore_fst.translate(list(word))})
    current = dfa.start_state
    expected_mealy = []
    for char in word:
        symbol = next(symbol for symbol in alphabet if str(symbol.value) == char)
        current = next(iter(dfa(current, symbol)))
        expected_mealy.append(output_name(state_ids[current]))
    expected_moore = [output_name(start_id), *expected_mealy]
    if mealy_outputs != [tuple(expected_mealy)]:
        raise AssertionError(f"Mealy FST trace mismatch for {word!r}: {mealy_outputs} != {expected_mealy}")
    if moore_outputs != [tuple(expected_moore)]:
        raise AssertionError(f"Moore FST trace mismatch for {word!r}: {moore_outputs} != {expected_moore}")

    results.append({
        "input": word,
        "mealy_output": list(mealy_outputs[0]),
        "moore_output": list(moore_outputs[0]),
    })
    examples.extend([
        f"example : mealyTrace start {lean_symbols(word)} = {lean_bools(list(mealy_outputs[0]))} := by decide",
        f"example : mooreTrace start {lean_symbols(word)} = {lean_bools(list(moore_outputs[0]))} := by decide",
    ])

step_clauses = "\n".join(
    f"  | {source}, {symbol} => (⟨{target}, by decide⟩ : State)"
    for source, symbol, target in table
)
output_clauses = "\n".join(
    f"  | {state_id} => {str(state_id in final_ids).lower()}"
    for state_id in range(len(states))
) + "\n  | _ => false"
lean_source = f'''/- Generated from the DFA and Pyformlang FSTs for {CASE["regex"]!r}. -/
import Cslib.Computability.Automata.NA.EpsilonTransducer

open Cslib.Automata

namespace PyformlangTransducerPoc

abbrev State := Fin {len(states)}
abbrev Symbol := Fin {len(alphabet)}
abbrev MooreState := Fin {len(states) + 1}

def start : State := (⟨{start_id}, by decide⟩ : State)
def mooreStart : MooreState := (⟨{len(states)}, by decide⟩ : MooreState)

def mealyRows : List (State × (Option Symbol × Option Bool) × State) :=
  [{", ".join(mealy_rows)}]

def mooreRows : List (MooreState × (Option Symbol × Option Bool) × MooreState) :=
  [{", ".join(moore_rows)}]

def mealyTransducer : NA.εTransducer State (Option Symbol) (Option Bool) where
  toNA := {{
    toLTS := {{ Tr := fun state label target => (state, label, target) ∈ mealyRows }}
    start := {{ state | state = start }}
  }}
  accept := Set.univ

def mooreTransducer : NA.εTransducer MooreState (Option Symbol) (Option Bool) where
  toNA := {{
    toLTS := {{ Tr := fun state label target => (state, label, target) ∈ mooreRows }}
    start := {{ state | state = mooreStart }}
  }}
  accept := Set.univ

def step (state : State) (symbol : Symbol) : State :=
  match state.val, symbol.val with
{step_clauses}
  | _, _ => state

def stateOutput (state : State) : Bool :=
  match state.val with
{output_clauses}

def runState (state : State) (input : List Symbol) : State :=
  input.foldl step state

def mealyTrace : State → List Symbol → List Bool
  | _, [] => []
  | state, symbol :: rest =>
      stateOutput (step state symbol) :: mealyTrace (step state symbol) rest

def mooreTrace : State → List Symbol → List Bool
  | state, [] => [stateOutput state]
  | state, symbol :: rest =>
      stateOutput state :: mooreTrace (step state symbol) rest

theorem mealy_last_output_is_dfa_output (state : State) (input : List Symbol)
    (nonempty : input ≠ []) :
    (mealyTrace state input).getLast? = some (stateOutput (runState state input)) := by
  induction input generalizing state with
  | nil => contradiction
  | cons symbol rest ih =>
      cases rest with
      | nil => simp [mealyTrace, runState]
      | cons next rest =>
          have tail := ih (step state symbol) (by simp)
          simpa [mealyTrace, runState] using tail

theorem moore_last_output_is_dfa_output (state : State) (input : List Symbol) :
    (mooreTrace state input).getLast? = some (stateOutput (runState state input)) := by
  induction input generalizing state with
  | nil => simp [mooreTrace, runState]
  | cons symbol rest ih =>
      cases rest with
      | nil => simp [mooreTrace, runState]
      | cons next rest =>
          have tail := ih (step state symbol)
          simpa [mooreTrace, runState] using tail

{chr(10).join(examples)}

end PyformlangTransducerPoc
'''
(HERE / "TransducerPoc.lean").write_text(lean_source, encoding="utf-8")
summary = {
    "regex": CASE["regex"],
    "state_count": len(states),
    "alphabet": [str(symbol.value) for symbol in alphabet],
    "transition_count": len(table),
    "mealy_fst_transition_count": mealy_fst.get_number_transitions(),
    "moore_fst_transition_count": moore_fst.get_number_transitions(),
    "mealy_fst_states": len(mealy_fst.states),
    "moore_fst_states_including_epsilon_start": len(moore_fst.states),
    "cases": results,
}
(HERE / "transducer_test_results.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
print(
    f"Built Pyformlang Mealy/Moore FSTs for {CASE['regex']}: "
    f"{len(states)} DFA states, {len(table)} input transitions, "
    f"{len(results)} trace cases; wrote TransducerPoc.lean"
)
