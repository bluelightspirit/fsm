"""Shared construction: finite machine -> right-linear CFG.

Used by `test_cfg_back_to_machines.py` (language checks in Pyformlang) and by
`generate_cfg_lean.py` (which dumps the very same CFG object into Lean).
"""

from __future__ import annotations

from pyformlang.cfg import CFG, Production, Terminal, Variable
from pyformlang.finite_automaton import Epsilon


def state_key(state):
    """Same ordering as generate_poc.py, so state ids agree with Poc.lean."""
    return (type(state.value).__name__, repr(state.value))


def ordered_states(machine):
    return sorted(machine.states, key=state_key)


def machine_edges(machine):
    """All (source, symbol-or-None, target) edges of a Pyformlang machine; None is epsilon."""
    for source, edges in machine.to_dict().items():
        for symbol, targets in edges.items():
            if not isinstance(targets, (set, frozenset)):
                targets = [targets]
            for target in targets:
                yield source, (None if isinstance(symbol, Epsilon) else symbol), target


def machine_to_right_linear_cfg(machine, alphabet) -> tuple[CFG, dict]:
    """One variable per state: q -> a r per edge, q -> r per epsilon edge, f -> epsilon per final.
    A fresh start symbol `S` has `S -> q` for each start state.
    Returns the grammar and the state -> Variable map."""
    states = ordered_states(machine)
    names = {state: Variable(f"Q{i}") for i, state in enumerate(states)}
    start = Variable("S")
    productions = [Production(start, [names[s]]) for s in machine.start_states]
    for source, symbol, target in machine_edges(machine):
        body = [names[target]] if symbol is None else [Terminal(str(symbol.value)), names[target]]
        productions.append(Production(names[source], body))
    productions += [Production(names[s], []) for s in machine.final_states]
    grammar = CFG(
        variables=set(names.values()) | {start},
        terminals={Terminal(a) for a in alphabet},
        start_symbol=start,
        productions=set(productions),
    )
    return grammar, names
