"""Regex -> automaton conversion for the browser-based FSM editor.

Regex syntaxes, chosen by "syntax" in the request payload:

  "python" (default): Compiled by Pyformlang's PythonRegex, which follows Python's
      regular-expression syntax rather than the textbook Regex dialect.
  "pyformlang": Compiled by Pyformlang's textbook Regex, whose concatenation operator is
      `.` and union operator is `+`.

  "theory" (EXPERIMENTAL): textbook regular expressions. Every character is its own symbol
      (`abb` is a, b, b); union is `+` or `|`, star is `*`, `ε`, `epsilon` or `$` is the empty string,
      grouping with parentheses. Parsed by classic_regex.py and compiled to an epsilon-NFA by
      thompson_port.py, a Python port of the Lean implementation in lean_regex_check.py, so the
      "Verify with Lean" button can check that the two agree. Deterministic outputs use one
      explicit subset construction with epsilon-closure for every regex syntax.

  "pyfoma": Compiled by PyFoma's FST.re as an unweighted single-tape acceptor, then
      converted using the same project subset construction and completion as the other syntaxes.

All end in the same JSON shape: nodes, starts, accepts, edges, alphabet. DFA output is made
total by routing missing transitions to a shared sink state (not covered by the Lean check).
"""

from __future__ import annotations

import re
from typing import Any

from classic_regex import parse_classic_regex, ClassicRegexSyntaxError
from thompson_port import compile_regex

MAX_REGEX_LENGTH = 512
MAX_STATES = 512
MAX_TRANSITIONS = 2048
MAX_INTERMEDIATE_DFA_STATES = 1024
MAX_INTERMEDIATE_DFA_TRANSITIONS = 8192


def _complete_dfa(
    dfa: dict[str, Any], *, max_states: int | None = None, max_transitions: int | None = None
) -> dict[str, Any]:
    """Route every missing (state, symbol) pair to a shared non-accepting
    sink state. Subset construction may produce a partial transition function,
    but the editor's DFA validator
    (and the Lean invariant) require one."""
    alphabet = dfa["alphabet"]
    total = dfa["states"]
    if max_states is not None and total > max_states:
        raise ValueError(f"The conversion produced {total} states; the limit is {max_states}.")
    if max_transitions is not None and len(dfa["edges"]) > max_transitions:
        raise ValueError(f"The conversion exceeded the {max_transitions}-transition limit.")
    have = {(e["from"], e["symbol"]) for e in dfa["edges"]}
    edges = None
    sink = total
    for state in range(total):
        for symbol in alphabet:
            if (state, symbol) in have:
                continue
            if edges is None:
                if max_states is not None and total + 1 > max_states:
                    raise ValueError(f"The conversion produced {total + 1} states; the limit is {max_states}.")
                edges = list(dfa["edges"])
            if max_transitions is not None and len(edges) >= max_transitions:
                raise ValueError(f"The conversion exceeded the {max_transitions}-transition limit.")
            edges.append({"from": state, "to": sink, "symbol": symbol})
    if edges is None:
        return dfa
    for symbol in alphabet:
        if max_transitions is not None and len(edges) >= max_transitions:
            raise ValueError(f"The conversion exceeded the {max_transitions}-transition limit.")
        edges.append({"from": sink, "to": sink, "symbol": symbol})
    return {
        "states": total + 1,
        "starts": dfa["starts"],
        "accepts": dfa["accepts"],
        "edges": edges,
        "alphabet": alphabet,
    }


def _build_theory_nfa(expression: str) -> dict[str, Any]:
    """Builds the {"states","starts","accepts","edges","alphabet"} dict using
    classic_regex.py (single-character symbols, matching the Lean spec
    exactly - no merged multi-character tokens) and thompson_port.py (a
    direct Python port of RegexNFA.lean's `compile`, confirmed byte-for-byte
    identical to real `lean RegexNFA.lean` output, and confirmed via a
    by-decide equality theorem through PyPantograph to match Lean's own
    compileRegex for at least one pattern so far)."""
    try:
        ast = parse_classic_regex(expression)
    except ClassicRegexSyntaxError as exc:
        raise ValueError(f"Could not parse that formal-theory regex: {exc}") from exc

    result = compile_regex(ast)
    edges = []
    alphabet = set()
    for t in result["transitions"]:
        if t[0] == "symbol":
            _, source, c, destination = t
            edges.append({"from": source, "to": destination, "symbol": c})
            alphabet.add(c)
        else:
            _, source, destination = t
            edges.append({"from": source, "to": destination, "symbol": "\u03b5"})

    return {
        "states": result["next_state"],
        "starts": [result["start"]],
        "accepts": [result["accept"]],
        "edges": edges,
        "alphabet": sorted(alphabet),
    }


def _pyformlang_to_dict(automaton: Any) -> dict[str, Any]:
    """Convert a Pyformlang automaton to the editor's stable integer-ID format."""
    from pyformlang.finite_automaton import Epsilon

    states = sorted(automaton.states, key=lambda state: (type(state.value).__name__, repr(state.value)))
    state_id = {state: index for index, state in enumerate(states)}
    alphabet = sorted((symbol.value for symbol in automaton.symbols), key=str)
    edges = []
    for source in states:
        for symbol in sorted(automaton.symbols, key=lambda item: str(item.value)):
            for target in automaton(source, symbol):
                edges.append({"from": state_id[source], "to": state_id[target], "symbol": symbol.value})
        for target in automaton(source, Epsilon()):
            edges.append({"from": state_id[source], "to": state_id[target], "symbol": "\u03b5"})

    return {
        "states": len(states),
        "starts": sorted(state_id[state] for state in automaton.start_states),
        "accepts": sorted(state_id[state] for state in automaton.final_states),
        "edges": edges,
        "alphabet": alphabet,
    }


def _build_python_nfa(expression: str) -> dict[str, Any]:
    """Compile Python-style syntax using Pyformlang's native PythonRegex implementation."""
    in_class = False
    class_start = 0
    index = 0
    while index < len(expression):
        char = expression[index]
        if char == "\\":
            index += 2
            continue
        if in_class:
            if char == "]" and index > class_start and not (
                index == class_start + 1 and expression[class_start] == "^"
            ):
                in_class = False
        elif char == "[":
            in_class = True
            class_start = index + 1
        elif char == "{":
            match = re.match(r"\{(\d*)(,?)(\d*)\}", expression[index:])
            if match:
                lower, comma, upper = match.groups()
                if (comma and (not lower or not upper)) or (lower and int(lower) == 0):
                    raise ValueError(
                        "Pyformlang PythonRegex does not correctly handle zero or open repetition bounds. "
                        "Use $, ?, *, or a finite range starting at 1 instead, as appropriate."
                    )
        index += 1
    try:
        from pyformlang.regular_expression import PythonRegex
    except ImportError as exc:
        raise ValueError("Pyformlang-style regex conversion requires Pyformlang 1.0.11. Run `python -m pip install --upgrade -r requirements.txt` and restart the server.") from exc
    try:
        return _pyformlang_to_dict(PythonRegex(expression).to_epsilon_nfa())
    except MemoryError:
        raise
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(f"Could not parse that Pyformlang-style regex: {str(exc)[:400]}") from exc


def _build_pyformlang_regex_nfa(expression: str) -> dict[str, Any]:
    """Compile Pyformlang's textbook regular-expression dialect natively."""
    try:
        from pyformlang.regular_expression import Regex
    except ImportError as exc:
        raise ValueError("Pyformlang Regex conversion requires Pyformlang 1.0.11. Run `python -m pip install --upgrade -r requirements.txt` and restart the server.") from exc
    try:
        return _pyformlang_to_dict(Regex(expression).to_epsilon_nfa())
    except MemoryError:
        raise
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(f"Could not parse that Pyformlang textbook regex: {str(exc)[:400]}") from exc


def _build_pyfoma_nfa(expression: str) -> dict[str, Any]:
    """Compile a PyFoma-style regex acceptor and translate its reachable graph to our NFA format."""
    try:
        from pyfoma import FST
    except ImportError as exc:
        raise ValueError("PyFoma-style regex syntax requires PyFoma 1.1.1. Install it with `python -m pip install -r requirements.txt` and restart the server.") from exc
    try:
        fst = FST.re(expression)
    except MemoryError:
        raise
    except Exception as exc:
        stripped = expression.strip()
        if len(stripped) >= 2 and stripped.startswith("/") and stripped.endswith("/"):
            raise ValueError(
                "PyFoma's Python compiler does not use surrounding /.../ slashes "
                "(those are pyfomajs shell delimiters); enter the expression without leading and trailing '/'."
            ) from exc
        raise ValueError(f"Could not parse that PyFoma-style regex: {str(exc)[:400]}") from exc

    start = fst.initialstate
    state_ids = {start: 0}
    states = [start]
    edges = []
    alphabet = set()
    cursor = 0
    while cursor < len(states):
        source = states[cursor]
        source_id = cursor
        cursor += 1
        arcs = sorted(source.all_transitions(), key=lambda arc: tuple(str(part) for part in arc[0]))
        for label, transition in arcs:
            if len(label) != 1:
                raise ValueError("PyFoma-style regex conversion expects a single-tape acceptor; input:output regex arcs are not supported here.")
            if transition.weight != 0.0:
                raise ValueError("PyFoma-style regex conversion does not preserve non-zero transition weights.")
            symbol = label[0]
            if symbol == ".":
                raise ValueError("PyFoma's `.` wildcard needs an explicit finite alphabet, which this regex converter does not provide.")
            if symbol == r"\.":
                symbol = "."
            if not symbol:
                symbol = "\u03b5"
            else:
                alphabet.add(symbol)
            target = transition.targetstate
            if target not in state_ids:
                if len(states) >= MAX_STATES:
                    raise ValueError(f"The PyFoma-style regex produced more than {MAX_STATES} reachable states.")
                state_ids[target] = len(states)
                states.append(target)
            edges.append({"from": source_id, "to": state_ids[target], "symbol": symbol})
            if len(edges) > MAX_TRANSITIONS:
                raise ValueError(f"The PyFoma-style regex exceeded the {MAX_TRANSITIONS}-transition limit.")

    for state in states:
        if state in fst.finalstates and state.finalweight != 0.0:
            raise ValueError("PyFoma-style regex conversion does not preserve non-zero final weights.")

    return {
        "states": len(states),
        "starts": [0],
        "accepts": sorted(state_ids[state] for state in fst.finalstates if state in state_ids),
        "edges": edges,
        "alphabet": sorted(alphabet, key=str),
    }


def _determinize_nfa(
    nfa: dict[str, Any], *, max_states: int | None = None, max_transitions: int | None = None
) -> dict[str, Any]:
    """Subset construction with epsilon-closure, made CANONICALLY
    deterministic: every step that produces an order (worklist processing,
    epsilon-closure expansion) is explicitly sorted, rather than relying on
    Python's set iteration order. This makes exact DFA state numbering a
    specified property of the algorithm - required for the Lean port of
    this function to be a meaningful by-decide equality proof rather than
    an accident of a particular Python implementation's set hashing."""
    move = {}
    eps_targets: dict[int, set[int]] = {}
    for e in nfa["edges"]:
        if e["symbol"] == "\u03b5":
            eps_targets.setdefault(e["from"], set()).add(e["to"])
        else:
            move.setdefault((e["from"], e["symbol"]), set()).add(e["to"])

    def eps_closure(states):
        closure = set(states)
        frontier = sorted(closure)
        while frontier:
            next_frontier = []
            for s in frontier:
                for t in sorted(eps_targets.get(s, ())):
                    if t not in closure:
                        closure.add(t)
                        next_frontier.append(t)
            frontier = sorted(next_frontier)
        return tuple(sorted(closure))  # canonical sorted tuple, safe as a dict key

    alphabet = sorted(nfa["alphabet"], key=str)
    accepts_set = set(nfa["accepts"])
    start_key = eps_closure(nfa["starts"])
    if max_states is not None and max_states < 1:
        raise ValueError(f"The conversion produced 1 states; the limit is {max_states}.")
    dfa_states = {start_key: 0}
    order = [start_key]
    dfa_edges = []
    frontier = [start_key]  # processed FIFO, not Python's LIFO .pop()
    queue_index = 0
    while queue_index < len(frontier):
        current = frontier[queue_index]
        queue_index += 1
        current_id = dfa_states[current]
        for symbol in alphabet:
            nxt = set()
            for s in current:
                nxt |= move.get((s, symbol), set())
            if not nxt:
                continue
            nxt = eps_closure(nxt)
            if nxt not in dfa_states:
                if max_states is not None and len(order) >= max_states:
                    raise ValueError(f"The conversion produced {len(order) + 1} states; the limit is {max_states}.")
                dfa_states[nxt] = len(order)
                order.append(nxt)
                frontier.append(nxt)
            if max_transitions is not None and len(dfa_edges) >= max_transitions:
                raise ValueError(f"The conversion exceeded the {max_transitions}-transition limit.")
            dfa_edges.append({"from": current_id, "to": dfa_states[nxt], "symbol": symbol})

    dfa_accepts = sorted(i for i, s in enumerate(order) if set(s) & accepts_set)
    return {
        "states": len(order),
        "starts": [0],
        "accepts": dfa_accepts,
        "edges": dfa_edges,
        "alphabet": alphabet,
    }


def _minimize_complete_dfa(dfa: dict[str, Any]) -> dict[str, Any]:
    from pyformlang.finite_automaton import DeterministicFiniteAutomaton, Symbol

    machine = DeterministicFiniteAutomaton()
    machine.add_start_state(dfa["starts"][0])
    for state in dfa["accepts"]:
        machine.add_final_state(state)
    for edge in dfa["edges"]:
        machine.add_transition(edge["from"], Symbol(edge["symbol"]), edge["to"])
    result = _pyformlang_to_dict(machine.minimize())
    result["alphabet"] = dfa["alphabet"][:]
    if not result["accepts"]:
        result["edges"] = [{"from": 0, "to": 0, "symbol": symbol} for symbol in result["alphabet"]]
    else:
        result = _complete_dfa(result)
    return result


def regex_to_automaton(payload: dict[str, Any]) -> dict[str, Any]:
    expression = payload.get("regex", "")
    mode = payload.get("mode", "nfa")
    syntax = payload.get("syntax", "python")

    if not isinstance(expression, str) or not expression.strip():
        raise ValueError("Enter a regular expression first.")
    if len(expression) > MAX_REGEX_LENGTH:
        raise ValueError(f"Regular expressions are limited to {MAX_REGEX_LENGTH} characters.")
    if mode not in ("nfa", "dfa", "dfa_minimized", "moore", "mealy"):
        raise ValueError("Choose ε-NFA, DFA, minimized DFA, Moore, or Mealy output.")
    if syntax not in ("theory", "python", "pyformlang", "pyfoma"):
        raise ValueError("Choose Pyformlang PythonRegex, Pyformlang Regex, PyFoma-style, or formal (theory, experimental) regex syntax.")
    if syntax == "theory":
        nfa = _build_theory_nfa(expression)
    elif syntax == "pyfoma":
        nfa = _build_pyfoma_nfa(expression)
    elif syntax == "pyformlang":
        nfa = _build_pyformlang_regex_nfa(expression)
    else:
        nfa = _build_python_nfa(expression)

    deterministic_output = mode in ("dfa", "dfa_minimized", "moore", "mealy")
    if deterministic_output:
        # Use the same explicit epsilon-closure subset construction for both
        # regex syntax. This guarantees one transition per state/symbol,
        # which is essential for valid DFA, Moore, and Mealy output.
        minimizing = mode == "dfa_minimized"
        state_limit = MAX_INTERMEDIATE_DFA_STATES if minimizing else MAX_STATES
        transition_limit = MAX_INTERMEDIATE_DFA_TRANSITIONS if minimizing else MAX_TRANSITIONS
        try:
            automaton = _determinize_nfa(nfa, max_states=state_limit, max_transitions=transition_limit)
            automaton = _complete_dfa(automaton, max_states=state_limit, max_transitions=transition_limit)
        except ValueError as exc:
            if minimizing:
                raise ValueError(f"Intermediate DFA limit exceeded: {exc}") from exc
            raise
        if minimizing:
            automaton = _minimize_complete_dfa(automaton)
    else:
        automaton = nfa

    total_states = automaton["states"]
    if not total_states or total_states > MAX_STATES:
        raise ValueError(f"The conversion produced {total_states} states; the limit is {MAX_STATES}.")
    if len(automaton["edges"]) > MAX_TRANSITIONS:
        raise ValueError(f"The conversion exceeded the {MAX_TRANSITIONS}-transition limit.")

    accepts = sorted(automaton["accepts"])
    accepts_set = set(accepts)
    edges = sorted(automaton["edges"], key=lambda e: (e["from"], e["symbol"], e["to"]))
    if deterministic_output:
        seen_transitions = set()
        for edge in edges:
            key = (edge["from"], edge["symbol"])
            if key in seen_transitions:
                raise ValueError("Internal conversion error: determinization produced multiple destinations for one state/symbol pair.")
            seen_transitions.add(key)
    if mode == "moore":
        nodes = [{"id": i, "name": f"q{i} / {'accept' if i in accepts_set else 'reject'}", "accepting": False} for i in range(total_states)]
        accepts = []
    elif mode == "mealy":
        edges = [dict(edge, symbol=f"{edge['symbol']}/{'accept' if edge['to'] in accepts_set else 'reject'}") for edge in edges]
        nodes = [{"id": i, "name": f"q{i}", "accepting": False} for i in range(total_states)]
        accepts = []
    else:
        nodes = [{"id": i, "name": f"q{i}", "accepting": i in accepts_set} for i in range(total_states)]
    return {
        "type": "dfa" if mode == "dfa_minimized" else mode,
        "syntax": syntax,
        "experimental": syntax == "theory",
        "nodes": nodes,
        "starts": automaton["starts"],
        "accepts": accepts,
        "edges": edges,
        "alphabet": automaton["alphabet"],
        "emptyWordAccepted": automaton["starts"][0] in accepts_set,
    }
