from __future__ import annotations

import json
from pathlib import Path

from pyformlang.finite_automaton import Epsilon
from pyformlang.regular_expression import PythonRegex


HERE = Path(__file__).resolve().parent
CASE = json.loads((HERE / "test_case.json").read_text(encoding="utf-8"))
REGEX = CASE["regex"]
automaton = PythonRegex(REGEX).to_epsilon_nfa()
states = sorted(automaton.states, key=lambda state: (type(state.value).__name__, repr(state.value)))
state_ids = {state: i for i, state in enumerate(states)}
alphabet = sorted(automaton.symbols, key=lambda symbol: str(symbol.value))
symbol_ids = {symbol: i for i, symbol in enumerate(alphabet)}
starts = sorted(state_ids[state] for state in automaton.start_states)
finals = sorted(state_ids[state] for state in automaton.final_states)
rows = []
for state in states:
    for symbol in alphabet:
        for target in automaton(state, symbol):
            rows.append((state_ids[state], symbol_ids[symbol], state_ids[target]))
    for target in automaton(state, Epsilon()):
        rows.append((state_ids[state], None, state_ids[target]))

n, k = len(states), len(alphabet)


def fin(value: int, size_name: str) -> str:
    return f"(⟨{value}, by decide⟩ : {size_name})"


def id_list(values: list[int], size_name: str) -> str:
    return "[" + ", ".join(fin(value, size_name) for value in values) + "]"


transition_terms = []
for source, symbol, target in sorted(set(rows), key=lambda row: (row[0], -1 if row[1] is None else row[1], row[2])):
    encoded_symbol = "none" if symbol is None else f"some {fin(symbol, 'Symbol')}"
    transition_terms.append(f"({fin(source, 'State')}, {encoded_symbol}, {fin(target, 'State')})")

source = f'''/- Generated from Pyformlang PythonRegex({REGEX!r}) for a CSLib adapter experiment. -/
import Cslib.Computability.Automata.EpsilonNA.ToNA
import Cslib.Computability.Automata.NA.ToDA

open Cslib.Automata
open Cslib.Automata.Acceptor

namespace PyformlangCslibPoc

abbrev State := Fin {n}
abbrev Symbol := Fin {k}

def transitions : List (State × Option Symbol × State) :=
  [{", ".join(transition_terms)}]

def source : εNA.FinAcc State Symbol where
  toNA := {{
    toLTS := {{ Tr := fun state symbol target => (state, symbol, target) ∈ transitions }}
    start := {{ state | state ∈ {id_list(starts, 'State')} }}
  }}
  accept := {{ state | state ∈ {id_list(finals, 'State')} }}

def withoutEpsilon : NA.FinAcc State Symbol := source.toNAFinAcc

def subsetDFA : DA.FinAcc (Set State) Symbol := withoutEpsilon.toDAFinAcc

theorem pyformlang_epsilon_nfa_to_cslib_dfa_preserves_language :
    Acceptor.language subsetDFA = Acceptor.language source := by
  calc
    Acceptor.language subsetDFA = Acceptor.language withoutEpsilon :=
      NA.FinAcc.toDAFinAcc_language_eq
    _ = Acceptor.language source :=
      εNA.FinAcc.toNAFinAcc_language_eq

end PyformlangCslibPoc
'''
(HERE / "Poc.lean").write_text(source, encoding="utf-8")
print(f"Wrote Poc.lean for {REGEX}: {n} states, {k} symbols, {len(rows)} transitions")
