"""Regex -> automaton conversion for the browser-based FSM editor.

Regex syntaxes, chosen by "syntax" in the request payload:

  "python" (default): Parsed by glushkov_regex.py and compiled with Glushkov
      construction. Character classes and `.` stay one alphabet symbol (`\\d` is "d"),
      which keeps patterns like `\\d+(\\.\\d\\d)?` small. Bounded repetitions (`{m,n}`),
      which that parser does not accept, fall back to Pyformlang's PythonRegex and are
      expanded to concrete characters.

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

from typing import Any

from classic_regex import parse_classic_regex, ClassicRegexSyntaxError
from thompson_port import compile_regex

MAX_REGEX_LENGTH = 512
MAX_STATES = 512
MAX_TRANSITIONS = 2048


def _complete_dfa(dfa: dict[str, Any]) -> dict[str, Any]:
    """Route every missing (state, symbol) pair to a shared non-accepting
    sink state. Subset construction may produce a partial transition function,
    but the editor's DFA validator
    (and the Lean invariant) require one."""
    alphabet = dfa["alphabet"]
    total = dfa["states"]
    have = {(e["from"], e["symbol"]) for e in dfa["edges"]}
    missing = [(state, symbol) for state in range(total) for symbol in alphabet if (state, symbol) not in have]
    if not missing:
        return dfa
    sink = total
    edges = list(dfa["edges"])
    for state, symbol in missing:
        edges.append({"from": state, "to": sink, "symbol": symbol})
    for symbol in alphabet:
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


def _build_pyformlang_nfa(expression: str) -> Any:
    """Pyformlang fallback for Python-style syntax Glushkov does not parse, such as `{m,n}`."""
    try:
        from pyformlang.regular_expression import PythonRegex
    except ImportError as exc:
        raise ValueError("Pyformlang-style regex conversion requires Pyformlang 1.0.11. Run `python -m pip install --upgrade -r requirements.txt` and restart the server.") from exc
    try:
        return PythonRegex(expression).to_epsilon_nfa()
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(f"Could not parse that Pyformlang-style regex: {str(exc)[:400]}") from exc


def _build_python_nfa(expression: str) -> dict[str, Any]:
    """Compile Python-style regex so a character class is one symbol, not one branch per character."""
    from glushkov_regex import RegexSyntaxError, build_glushkov_nfa

    try:
        return build_glushkov_nfa(expression)
    except RegexSyntaxError:
        return _pyformlang_to_dict(_build_pyformlang_nfa(expression))


def _build_pyfoma_nfa(expression: str) -> dict[str, Any]:
    """Compile a PyFoma-style regex acceptor and translate its reachable graph to our NFA format."""
    try:
        from pyfoma import FST
    except ImportError as exc:
        raise ValueError("PyFoma-style regex syntax requires PyFoma 1.1.1. Install it with `python -m pip install -r requirements.txt` and restart the server.") from exc
    try:
        fst = FST.re(expression)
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


def _flatten_regex_alt(ast: Any) -> list[Any]:
    if ast[0] == "alt":
        return _flatten_regex_alt(ast[1]) + _flatten_regex_alt(ast[2])
    return [ast]


def _flatten_regex_cat(ast: Any) -> list[Any]:
    if ast[0] == "cat":
        return _flatten_regex_cat(ast[1]) + _flatten_regex_cat(ast[2])
    return [ast]


def _literal_regex_leaf(ast: Any) -> str | None:
    if ast[0] != "leaf" or len(ast[1]) != 1:
        return None
    # Classes and wildcard labels are multi-character tokens; only literal
    # one-character alphabet symbols participate in this optimization.
    return ast[1]


def _build_unique_final_symbol_nfa(expression: str) -> dict[str, Any] | None:
    """Compact a union of (all-other-symbols)* final-symbol branches.

    For example, (1|2|...|9)*0 | (0|2|...|9)*1 | ... is the language
    where the final symbol has not appeared earlier. A branch-per-symbol
    Thompson NFA duplicates every branch's final state. This equivalent NFA
    uses one start, one branch state per possible final symbol, and one shared
    accepting state.
    """
    try:
        from glushkov_regex import parse_regex

        ast = parse_regex(expression)
    except Exception:
        return None

    branches = _flatten_regex_alt(ast)
    if len(branches) < 2:
        return None
    branch_symbols: list[tuple[str, set[str]]] = []
    finals: set[str] = set()
    for branch in branches:
        parts = _flatten_regex_cat(branch)
        if len(parts) != 2 or parts[0][0] != "star":
            return None
        final = _literal_regex_leaf(parts[1])
        if final is None or final in finals:
            return None
        repeated = {_literal_regex_leaf(item) for item in _flatten_regex_alt(parts[0][1])}
        if None in repeated or len(repeated) != len(_flatten_regex_alt(parts[0][1])):
            return None
        finals.add(final)
        branch_symbols.append((final, repeated))

    if any(repeated != finals - {final} for final, repeated in branch_symbols):
        return None

    alphabet = sorted(finals)
    branch_state = {symbol: i + 1 for i, symbol in enumerate(alphabet)}
    accept_state = len(alphabet) + 1
    edges = []
    for current in alphabet:
        edges.append({"from": 0, "to": accept_state, "symbol": current})
        for excluded in alphabet:
            if current != excluded:
                state = branch_state[excluded]
                edges.append({"from": 0, "to": state, "symbol": current})
                edges.append({"from": state, "to": state, "symbol": current})
    for final in alphabet:
        edges.append({"from": branch_state[final], "to": accept_state, "symbol": final})

    return {
        "states": accept_state + 1,
        "starts": [0],
        "accepts": [accept_state],
        "edges": edges,
        "alphabet": alphabet,
    }


def _determinize_nfa(nfa: dict[str, Any]) -> dict[str, Any]:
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
                dfa_states[nxt] = len(order)
                order.append(nxt)
                frontier.append(nxt)
            dfa_edges.append({"from": current_id, "to": dfa_states[nxt], "symbol": symbol})

    dfa_accepts = sorted(i for i, s in enumerate(order) if set(s) & accepts_set)
    return {
        "states": len(order),
        "starts": [0],
        "accepts": dfa_accepts,
        "edges": dfa_edges,
        "alphabet": alphabet,
    }


def regex_to_automaton(payload: dict[str, Any]) -> dict[str, Any]:
    expression = payload.get("regex", "")
    mode = payload.get("mode", "nfa")
    syntax = payload.get("syntax", "python")

    if not isinstance(expression, str) or not expression.strip():
        raise ValueError("Enter a regular expression first.")
    if len(expression) > MAX_REGEX_LENGTH:
        raise ValueError(f"Regular expressions are limited to {MAX_REGEX_LENGTH} characters.")
    if mode not in ("nfa", "dfa", "moore", "mealy"):
        raise ValueError("Choose ε-NFA, DFA, Moore, or Mealy output.")
    if syntax not in ("theory", "python", "pyfoma"):
        raise ValueError("Choose Pyformlang-style, PyFoma-style, or formal (theory, experimental) regex syntax.")
    if syntax == "theory":
        nfa = _build_theory_nfa(expression)
    elif syntax == "pyfoma":
        nfa = _build_pyfoma_nfa(expression)
    else:
        nfa = _build_unique_final_symbol_nfa(expression)
        if nfa is None:
            nfa = _build_python_nfa(expression)

    deterministic_output = mode in ("dfa", "moore", "mealy")
    if deterministic_output:
        # Use the same explicit epsilon-closure subset construction for both
        # regex syntax. This guarantees one transition per state/symbol,
        # which is essential for valid DFA, Moore, and Mealy output.
        automaton = _determinize_nfa(nfa)
        automaton = _complete_dfa(automaton)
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
        "type": mode,
        "syntax": syntax,
        "experimental": syntax == "theory",
        "nodes": nodes,
        "starts": automaton["starts"],
        "accepts": accepts,
        "edges": edges,
        "alphabet": automaton["alphabet"],
        "emptyWordAccepted": automaton["starts"][0] in accepts_set,
    }
