"""Export the right-linear CFGs built in Python (cfg_machines.py) to Lean.

For each of the five machines this writes the machine's transition table and the exact production
list of the Pyformlang CFG object, plus theorems that Lean checks by `decide`:
  * every Python production is a production of the grammar read off the table, and vice versa,
  * hence (CfgToCslib.listGrammar_generates_iff) the Python grammar's language is the language of
    the CSLib epsilon-NFA with that table, and of CSLib's subset-construction DFA.
For the epsilon-NFA the table is `PyformlangCslibPoc.transitions` itself, so the statement is about
`PyformlangCslibPoc.source` and `PyformlangCslibPoc.subsetDFA` from Poc.lean.
"""

from __future__ import annotations

import json
from pathlib import Path

from pyformlang.cfg import Terminal, Variable

from cfg_machines import machine_edges, machine_to_right_linear_cfg, ordered_states
from test_reverse_regex import machines

HERE = Path(__file__).resolve().parent
CASE = json.loads((HERE / "test_case.json").read_text(encoding="utf-8"))
ALPHABET = sorted(CASE["alphabet"])
SYMBOL_IDS = {a: i for i, a in enumerate(ALPHABET)}


def fin(value: int, ty: str) -> str:
    return f"(⟨{value}, by decide⟩ : {ty})"


def lean_list(items: list[str], indent: str = "  ") -> str:
    return "[\n" + ",\n".join(indent + "  " + item for item in items) + "\n" + indent + "]"


def machine_block(index: int, name: str, machine) -> str:
    grammar, names = machine_to_right_linear_cfg(machine, ALPHABET)
    states = ordered_states(machine)
    ids = {state: i for i, state in enumerate(states)}
    var_ids = {names[state].value: ids[state] for state in states}

    def nt(variable: Variable) -> str:
        if variable.value == str(grammar.start_symbol.value):
            return "none"
        return f"(some {fin(var_ids[variable.value], 'State')})"

    rules = []
    for production in grammar.productions:
        body = production.body
        head = nt(production.head)
        if not body:
            rules.append(f"Rule.fin {head}")
        elif len(body) == 1 and isinstance(body[0], Variable):
            rules.append(f"Rule.unit {head} {nt(body[0])}")
        elif len(body) == 2 and isinstance(body[0], Terminal) and isinstance(body[1], Variable):
            symbol = fin(SYMBOL_IDS[str(body[0].value)], "Symbol")
            rules.append(f"Rule.step {head} {symbol} {nt(body[1])}")
        else:
            raise ValueError(f"Not right-linear: {production}")
    rules.sort()

    starts = sorted(ids[s] for s in machine.start_states)
    finals = sorted(ids[s] for s in machine.final_states)
    rows = sorted(
        {
            (ids[source], -1 if symbol is None else SYMBOL_IDS[str(symbol.value)], ids[target])
            for source, symbol, target in machine_edges(machine)
        }
    )
    transitions = [
        f"({fin(s, 'State')}, "
        + ("none" if sym == -1 else f"some {fin(sym, 'Symbol')}")
        + f", {fin(t, 'State')})"
        for s, sym, t in rows
    ]
    start_terms = [fin(v, "State") for v in starts]
    final_terms = [fin(v, "State") for v in finals]

    is_poc = index == 0
    header = f"/-! ### {name} -/\n\nnamespace M{index}\n\n"
    if is_poc:
        types = "abbrev State := PyformlangCslibPoc.State\nabbrev Symbol := PyformlangCslibPoc.Symbol\n\n"
        trs = "def trs : List (State × Option Symbol × State) := PyformlangCslibPoc.transitions\n"
    else:
        types = f"abbrev State := Fin {len(states)}\nabbrev Symbol := Fin {len(ALPHABET)}\n\n"
        trs = "def trs : List (State × Option Symbol × State) :=\n  " + lean_list(transitions) + "\n"
    body = (
        header + types + trs + "\n"
        f"def starts : List State := {lean_list(start_terms, '  ')}\n\n"
        f"def finals : List State := {lean_list(final_terms, '  ')}\n\n"
        "/-- The productions of the Pyformlang CFG object, dumped verbatim. -/\n"
        "def pyRules : List (Rule (Option State) Symbol) :=\n  " + lean_list(rules) + "\n\n"
        "theorem pyRules_sub : ∀ r ∈ pyRules, r ∈ rulesOf trs starts finals := by decide\n\n"
        "theorem pyRules_sup : ∀ r ∈ rulesOf trs starts finals, r ∈ pyRules := by decide\n\n"
        "theorem grammar_language (w : List Symbol) :\n"
        "    (listGrammar pyRules none).Generates w ↔\n"
        "      w ∈ Acceptor.language (mkEna trs starts finals) :=\n"
        "  listGrammar_generates_iff trs starts finals pyRules pyRules_sub pyRules_sup w\n\n"
        "theorem grammar_language_dfa (w : List Symbol) :\n"
        "    (listGrammar pyRules none).Generates w ↔\n"
        "      w ∈ Acceptor.language (mkEna trs starts finals).toNAFinAcc.toDAFinAcc :=\n"
        "  listGrammar_generates_iff_dfa trs starts finals pyRules pyRules_sub pyRules_sup w\n"
    )
    if is_poc:
        body += (
            "\n/-- The table is Poc.lean's, so this machine *is* `PyformlangCslibPoc.source`. -/\n"
            "theorem source_eq : PyformlangCslibPoc.source = mkEna trs starts finals := rfl\n\n"
            "theorem grammar_language_poc (w : List Symbol) :\n"
            "    (listGrammar pyRules none).Generates w ↔\n"
            "      w ∈ Acceptor.language PyformlangCslibPoc.source := by\n"
            "  rw [source_eq]; exact grammar_language w\n\n"
            "theorem grammar_language_poc_dfa (w : List Symbol) :\n"
            "    (listGrammar pyRules none).Generates w ↔\n"
            "      w ∈ Acceptor.language PyformlangCslibPoc.subsetDFA := by\n"
            "  rw [PyformlangCslibPoc.pyformlang_epsilon_nfa_to_cslib_dfa_preserves_language]\n"
            "  exact grammar_language_poc w\n"
        )
    body += f"\nend M{index}\n"
    return body, len(rules)


blocks, total = [], []
for index, (name, machine) in enumerate(machines.items()):
    block, count = machine_block(index, name, machine)
    blocks.append(block)
    total.append((name, count))

source = f"""/- Generated by generate_cfg_lean.py: the right-linear CFGs built in Python, checked in Lean. -/
import CfgToCslib
import Poc

open Cslib Cslib.Automata
open CfgToNfa CfgToCslib

namespace CfgGrammarsPoc

""" + "\n".join(blocks) + """
end CfgGrammarsPoc

-- Axiom audit: expect only propext / Classical.choice / Quot.sound (no sorryAx).
#print axioms CfgToCslib.generates_iff_accepts_ena
#print axioms CfgGrammarsPoc.M0.grammar_language_poc_dfa
#print axioms CfgGrammarsPoc.M4.grammar_language_dfa
"""
(HERE / "CfgGrammarsPoc.lean").write_text(source, encoding="utf-8")
print("Wrote CfgGrammarsPoc.lean: " + "; ".join(f"M{i} {n} ({c} rules)" for i, (n, c) in enumerate(total)))
