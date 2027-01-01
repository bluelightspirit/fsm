"""Lean structural models for the editor's extended finite-state variants."""

from __future__ import annotations

from collections import defaultdict, deque
from decimal import Decimal, InvalidOperation
import re
from typing import Any, Callable

_RESTRICTED = {"partial-dfa", "unambiguous-nfa", "acyclic-dfa", "reversible-dfa"}
_KINDS = _RESTRICTED | {"gnfa", "2dfa", "2nfa", "afa", "nfst", "nmealy", "nmoore", "buchi", "cobuchi", "parity", "rabin", "streett", "markov", "hmm"}
_EPSILON = {"ε", "ϵ", "λ", "epsilon", "eps", r"\epsilon", r"\varepsilon"}
_PROBABILITY = re.compile(r"(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?\Z")


def _epsilon(symbol: str, mode: str = "") -> bool:
    value = symbol.strip()
    for left, right in (("$", "$"), (r"\(", r"\)"), (r"\[", r"\]")):
        if value.startswith(left) and value.endswith(right):
            value = value[len(left):-len(right)].strip()
            if mode == "latex" and value.lower() in {"epsilon", "eps"}:
                return False
            break
    return value.lower() in _EPSILON


def _regex_symbols(text: str) -> list[str]:
    chars = list(text)
    if len(chars) > 512:
        raise ValueError("Each GNFA expression is limited to 512 characters.")
    pos = 0
    symbols: list[str] = []

    def spaces() -> None:
        nonlocal pos
        while pos < len(chars) and chars[pos].isspace():
            pos += 1

    def expression(depth: int) -> None:
        nonlocal pos
        if depth > 128:
            raise ValueError("GNFA expression nesting is limited to 128 levels.")
        sequence(depth)
        spaces()
        while pos < len(chars) and chars[pos] == "|":
            pos += 1
            sequence(depth)
            spaces()

    def sequence(depth: int) -> None:
        nonlocal pos
        spaces()
        count = 0
        while pos < len(chars) and chars[pos] not in ")|":
            ch = chars[pos]
            pos += 1
            if ch == "(":
                expression(depth + 1)
                spaces()
                if pos >= len(chars) or chars[pos] != ")":
                    raise ValueError("Unclosed GNFA expression parenthesis.")
                pos += 1
            else:
                escaped = ch == "\\"
                if escaped:
                    if pos >= len(chars):
                        raise ValueError("Invalid GNFA escape.")
                    ch = chars[pos]
                    pos += 1
                if ch == "," or ch.isspace() or (ch == "*" and not escaped) or (escaped and ch in "ε∅"):
                    raise ValueError("Invalid GNFA symbol.")
                if escaped or ch not in "ε∅":
                    symbols.append(ch)
            spaces()
            if pos < len(chars) and chars[pos] == "*":
                pos += 1
            count += 1
            spaces()
        if not count:
            raise ValueError("GNFA expressions need an operand; use ε for the empty word.")

    expression(0)
    spaces()
    if pos != len(chars):
        raise ValueError("Unexpected GNFA expression character.")
    return symbols


def _decimal_parts(value: Any, *, probability: bool = False) -> tuple[int, int]:
    if not isinstance(value, str):
        raise ValueError("Numeric labels and weights must be strings.")
    text = value.strip()
    pattern = _PROBABILITY if probability else re.compile(r"[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?\Z")
    if not pattern.fullmatch(text):
        raise ValueError("Invalid decimal probability." if probability else "Invalid decimal weight.")
    try:
        number = Decimal(text)
    except InvalidOperation as exc:
        raise ValueError("Invalid decimal numeric value.") from exc
    if not number.is_finite():
        raise ValueError("Numeric values must be finite.")
    sign, digits, exponent = number.as_tuple()
    if len(digits) > 128 or abs(exponent) > 128:
        raise ValueError("Lean numeric checking is limited to 128 decimal digits and exponent magnitude 128.")
    numerator = int("".join(map(str, digits)) or "0")
    return (-numerator if sign else numerator, exponent)


def _scaled(values: list[tuple[int, int]]) -> tuple[list[int], int]:
    scale = max([9] + [-exponent for _, exponent in values])
    denominator = 10 ** scale
    return [numerator * 10 ** (exponent + scale) for numerator, exponent in values], denominator


def _lean_list(values: list[Any], encode: Callable[[Any], str] = str) -> str:
    return "[" + ", ".join(encode(value) for value in values) + "]"


def _omega_source(nodes: list, kind: str) -> str:
    if kind not in {"parity", "rabin", "streett"}:
        return ""
    priorities: list[int] = []
    memberships: list[tuple[int, int, int]] = []
    for state, node in enumerate(nodes):
        raw = node.get("name", "")
        parts = raw.split("/") if isinstance(raw, str) else []
        if len(parts) != 2 or not parts[0].strip():
            raise ValueError("Each omega state needs a name and acceptance annotation separated by /.")
        annotation = parts[1].strip()
        if kind == "parity":
            if not re.fullmatch(r"(?:0|[1-9][0-9]?)", annotation) or int(annotation) > 31:
                raise ValueError("Parity priorities must be integers from 0 to 31.")
            priorities.append(int(annotation))
            continue
        if annotation == "-":
            continue
        seen: set[str] = set()
        for entry in annotation.split("|"):
            token = entry.strip()
            match = re.fullmatch(r"([EF])([1-9][0-9]?)", token)
            if not match or int(match[2]) > 32 or token in seen:
                raise ValueError("Use distinct E1 through E32 or F1 through F32 memberships separated by |, or - for none.")
            seen.add(token)
            memberships.append((state, int(match[2]), 0 if match[1] == "E" else 1))
            if len(memberships) > 2048:
                raise ValueError("Acceptance is limited to 2,048 state memberships.")
    if kind == "parity":
        return (f"def priorities : List Nat := {_lean_list(priorities)}\n"
                "theorem one_priority_per_state : priorities.length = states.length := by decide\n"
                "set_option maxRecDepth 100000 in\ntheorem priorities_valid : ∀ p ∈ priorities, p ≤ 31 := by decide +kernel\n")
    return ("def memberships : List (Nat × Nat × Nat) := " +
            _lean_list(memberships, lambda x: f"({x[0]}, {x[1]}, {x[2]})") + "\n"
            "set_option maxRecDepth 100000 in\n"
            "theorem memberships_valid : ∀ m ∈ memberships, m.1 ∈ states ∧ 1 ≤ m.2.1 ∧ m.2.1 ≤ 32 ∧ m.2.2 ≤ 1 := by decide +kernel\n")


def _unambiguous(nodes: list, starts: list, accepts: list, edges: list) -> bool:
    unique = {(edge["from"], edge["to"], None if _epsilon(edge["symbol"], edge.get("labelMode", ""))
               else edge["symbol"].strip()) for edge in edges}
    n = len(nodes)
    if n > 128 or len(unique) > 2048:
        raise ValueError("Unambiguity checking is limited to 128 states and 2,048 distinct transitions.")
    epsilon: list[list[int]] = [[] for _ in nodes]
    ordinary: list[list[tuple[str, int]]] = [[] for _ in nodes]
    for source, target, symbol in unique:
        if symbol is None:
            epsilon[source].append(target)
        else:
            ordinary[source].append((symbol, target))
    work = 0
    cache: dict[int, tuple[int, dict]] = {}
    accepting = set(accepts)

    def tick() -> None:
        nonlocal work
        work += 1
        if work > 5_000_000:
            raise ValueError("Unambiguity checking exceeded 5,000,000 transition checks.")

    def summary(start: int) -> tuple[int, dict]:
        if start in cache:
            return cache[start]
        counts = [0] * n
        counts[start] = 1
        queue = deque([(start, 1)])
        while queue:
            state, amount = queue.popleft()
            for target in epsilon[state]:
                tick()
                added = min(2 - counts[target], amount)
                if added:
                    counts[target] += added
                    queue.append((target, added))
        final_count = min(2, sum(counts[state] for state in accepting))
        transitions: dict[str, dict[int, int]] = defaultdict(dict)
        for state, count in enumerate(counts):
            if count:
                for symbol, target in ordinary[state]:
                    tick()
                    transitions[symbol][target] = min(2, transitions[symbol].get(target, 0) + count)
        cache[start] = final_count, transitions
        return cache[start]

    queue = deque([(starts[0], starts[0], False)])
    seen: set[tuple[int, int, bool]] = set()
    queued = 1
    while queue:
        left, right, different = queue.popleft()
        key = (left, right, different)
        if key in seen:
            continue
        seen.add(key)
        if len(seen) > 100_000:
            raise ValueError("Unambiguity checking is limited to 100,000 state pairs.")
        final_a, transitions_a = summary(left)
        final_b, transitions_b = summary(right)
        if final_a and final_b and (different or final_a > 1):
            return False
        for symbol in transitions_a.keys() & transitions_b.keys():
            for a, count_a in transitions_a[symbol].items():
                for b, count_b in transitions_b[symbol].items():
                    tick()
                    successor = (min(a, b), max(a, b), different or a != b or count_a > 1 or count_b > 1)
                    if successor not in seen:
                        queue.append(successor)
                        queued += 1
                        if queued > 500_000:
                            raise ValueError("Unambiguity checking is limited to 500,000 queued state pairs.")
    return True


def _common(automaton: dict[str, Any], alphabet: list[str], kind: str) -> tuple[list, list, list, list, list]:
    if not isinstance(automaton, dict):
        raise ValueError("The automaton must be a JSON object.")
    nodes, starts = automaton.get("nodes", []), automaton.get("starts", [])
    accepts, edges = automaton.get("accepts", []), automaton.get("edges", [])
    if not isinstance(nodes, list) or not 1 <= len(nodes) <= 512 or not all(isinstance(n, dict) for n in nodes):
        raise ValueError("The Lean check accepts diagrams with 1–512 state objects.")
    if not isinstance(alphabet, list) or len(alphabet) > 128 or not all(
        isinstance(s, str) and s and s == s.strip() for s in alphabet
    ) or len(set(alphabet)) != len(alphabet):
        raise ValueError("The alphabet must contain at most 128 distinct, non-blank, trimmed symbols.")
    if kind in {"2dfa", "2nfa"} and any(s in {"⊢", "⊣"} for s in alphabet):
        raise ValueError("The endmarkers ⊢ and ⊣ are reserved.")
    if not isinstance(edges, list) or len(edges) > 2048:
        raise ValueError("The Lean check accepts at most 2,048 transitions.")
    valid_id = lambda value: type(value) is int and 0 <= value < len(nodes)
    if not isinstance(starts, list) or len(starts) > 2048 or not all(valid_id(x) for x in starts):
        raise ValueError("Every start arrow must point to a valid state.")
    if not isinstance(accepts, list) or len(accepts) > 2048 or not all(valid_id(x) for x in accepts):
        raise ValueError("Every accepting state must be valid.")
    for edge in edges:
        if not isinstance(edge, dict) or not valid_id(edge.get("from")) or not valid_id(edge.get("to")) or not isinstance(edge.get("symbol"), str):
            raise ValueError("Each transition needs valid endpoints and a string label.")
    return nodes, starts, accepts, edges, alphabet


def extended_source(automaton: dict[str, Any], alphabet: list[str], kind: str, quote: Callable[[str], str]) -> str:
    if kind not in _KINDS:
        raise ValueError(f"Unknown machine type {kind!r}.")
    nodes, starts, accepts, edges, symbols = _common(automaton, alphabet, kind)
    count = len(nodes)
    source = f"def states : List Nat := {_lean_list(list(range(count)))}\n"
    source += f"def starts : List Nat := {_lean_list(starts)}\n"
    source += f"def accepting : List Nat := {_lean_list(accepts)}\n"
    pairs = [(edge["from"], edge["to"]) for edge in edges]
    source += "def endpoints : List (Nat × Nat) := " + _lean_list(pairs, lambda x: f"({x[0]}, {x[1]})") + "\n"
    source += "set_option maxRecDepth 100000 in\ntheorem endpoints_valid : ∀ t ∈ endpoints, t.1 ∈ states ∧ t.2 ∈ states := by decide +kernel\n"
    source += "set_option maxRecDepth 100000 in\ntheorem accepting_valid : ∀ s ∈ accepting, s ∈ states := by decide +kernel\n"
    if kind not in {"markov", "hmm"}:
        source += "set_option maxRecDepth 100000 in\ntheorem starts_valid : ∀ s ∈ starts, s ∈ states := by decide +kernel\n"
        source += ("theorem one_start : starts.length = 1 := by decide\n"
                   if kind in _RESTRICTED | {"gnfa", "2dfa", "2nfa", "afa"}
                   else "theorem has_start : starts ≠ [] := by decide\n")
    if kind in {"markov", "hmm"}:
        return source + _probability_source(nodes, edges, symbols, kind)

    if kind == "unambiguous-nfa":
        if len(starts) != 1:
            raise ValueError("Unambiguous NFA checking requires exactly one start arrow.")
        if not _unambiguous(nodes, starts, accepts, edges):
            raise ValueError("The NFA is ambiguous: an input has at least two accepting runs.")
    source += _omega_source(nodes, kind)
    symbol_ids = {symbol: index for index, symbol in enumerate(symbols)}
    if kind in {"2dfa", "2nfa"}:
        symbol_ids.update({"⊢": len(symbols), "⊣": len(symbols) + 1})
    epsilon_id = len(symbol_ids)
    transition_symbols: list[int] = []
    transition_keys: list[tuple[int, int]] = []
    outputs: list[str] = []
    directions: list[str] = []
    for edge in edges:
        text = edge["symbol"].strip()
        if kind == "gnfa":
            for char in _regex_symbols(text):
                if char not in symbol_ids:
                    raise ValueError(f"GNFA symbol {char!r} is missing from the alphabet.")
                transition_symbols.append(symbol_ids[char])
                if len(transition_symbols) > 2048:
                    raise ValueError("Lean GNFA checking is limited to 2,048 literal symbol occurrences.")
            continue
        if kind in {"nfst", "nmealy", "2dfa", "2nfa"}:
            parts = text.split("/", 1)
            text = parts[0].strip()
            other = parts[1].strip() if len(parts) == 2 else ""
            if kind in {"2dfa", "2nfa"}:
                directions.append(other)
            else:
                outputs.append(other)
        if _epsilon(text, edge.get("labelMode", "")):
            symbol_id = epsilon_id
        elif text in symbol_ids:
            symbol_id = symbol_ids[text]
        else:
            symbol_id = epsilon_id + 1
        transition_symbols.append(symbol_id)
        transition_keys.append((edge["from"], symbol_id))
    allowed = len(symbol_ids) + (1 if kind in {"nfst", "unambiguous-nfa"} else 0)
    source += f"def inputSymbols : List Nat := {_lean_list(transition_symbols)}\n"
    source += f"set_option maxRecDepth 100000 in\ntheorem input_symbols_valid : ∀ s ∈ inputSymbols, s < {allowed} := by decide +kernel\n"
    if kind == "2dfa" or kind in _RESTRICTED - {"unambiguous-nfa"}:
        if kind in _RESTRICTED:
            unique_rows = set((edge["from"], transition_symbols[i], edge["to"]) for i, edge in enumerate(edges))
            transition_keys = [(a, symbol) for a, symbol, _ in unique_rows]
        keys = sorted(state * len(symbol_ids) + symbol for state, symbol in transition_keys)
        source += f"def transitionKeys : List Nat := {_lean_list(keys)}\n"
        source += ("def strictlyIncreasing : List Nat → Bool\n"
                   "  | [] => true\n"
                   "  | a :: rest => match rest with\n"
                   "    | [] => true\n"
                   "    | b :: _ => decide (a < b) && strictlyIncreasing rest\n")
        source += "set_option maxRecDepth 100000 in\ntheorem transitions_deterministic : strictlyIncreasing transitionKeys = true := by decide +kernel\n"
        if kind == "reversible-dfa":
            reverse_keys = sorted(target * len(symbol_ids) + symbol for _, symbol, target in unique_rows)
            source += f"def reverseTransitionKeys : List Nat := {_lean_list(reverse_keys)}\n"
            source += "set_option maxRecDepth 100000 in\ntheorem transitions_injective : strictlyIncreasing reverseTransitionKeys = true := by decide +kernel\n"
        if kind == "acyclic-dfa":
            adjacency: list[list[int]] = [[] for _ in nodes]
            degree = [0] * count
            for start, _, target in unique_rows:
                adjacency[start].append(target)
                degree[target] += 1
            queue = deque(state for state, value in enumerate(degree) if value == 0)
            order = []
            while queue:
                state = queue.popleft()
                order.append(state)
                for target in adjacency[state]:
                    degree[target] -= 1
                    if degree[target] == 0:
                        queue.append(target)
            ranks = [0] * count
            if len(order) == count:
                for rank, state in enumerate(order):
                    ranks[state] = rank
            source += f"def topologicalRanks : List Nat := {_lean_list(ranks)}\n"
            source += "set_option maxRecDepth 100000 in\ntheorem graph_acyclic : ∀ e ∈ endpoints, (topologicalRanks[e.1]?.getD 0) < (topologicalRanks[e.2]?.getD 0) := by decide +kernel\n"
    if kind in {"2dfa", "2nfa"}:
        source += f"def directions : List String := {_lean_list(directions, quote)}\n"
        source += 'set_option maxRecDepth 100000 in\ntheorem directions_valid : ∀ d ∈ directions, d = "L" ∨ d = "R" ∨ d = "S" := by decide +kernel\n'
    if kind == "nmoore":
        outputs = [str(node.get("output", "")).strip() for node in nodes]
    if kind in {"nfst", "nmealy", "nmoore"}:
        source += f"def outputs : List String := {_lean_list(outputs, quote)}\n"
        source += 'set_option maxRecDepth 100000 in\ntheorem outputs_nonempty : ∀ o ∈ outputs, o ≠ "" := by decide +kernel\n'
    if kind == "afa":
        roles = [str(node.get("output", "")).strip() for node in nodes]
        source += f"def roles : List String := {_lean_list(roles, quote)}\n"
        source += 'set_option maxRecDepth 100000 in\ntheorem roles_valid : ∀ r ∈ roles, r = "exists" ∨ r = "forall" ∨ r = "∃" ∨ r = "∀" := by decide +kernel\n'
    return source


def _probability_source(nodes: list, edges: list, alphabet: list[str], kind: str) -> str:
    names: set[str] = set()
    initials: list[tuple[int, int]] = []
    emissions: list[list[tuple[int, int]]] = []
    emission_ids: list[list[int]] = []
    emission_count = 0
    for node in nodes:
        raw = node.get("name", "")
        if not isinstance(raw, str):
            raise ValueError("Probability state labels must be strings.")
        parts = raw.split("/")
        if len(parts) != (3 if kind == "hmm" else 2) or not parts[0].strip():
            raise ValueError("Invalid probability state label.")
        name = parts[0].strip()
        if "," in name or name in names:
            raise ValueError("Probability state names must be unique and cannot contain commas.")
        names.add(name)
        initials.append(_decimal_parts(parts[1], probability=True))
        row: list[tuple[int, int]] = []
        ids: list[int] = []
        if kind == "hmm":
            for entry in parts[2].split("|"):
                symbol, separator, value = entry.rpartition(":")
                symbol = symbol.strip()
                if not separator or not symbol or any(c in symbol for c in ",/:|") or symbol not in alphabet:
                    raise ValueError("Invalid or unknown emission symbol.")
                ids.append(alphabet.index(symbol))
                row.append(_decimal_parts(value, probability=True))
                emission_count += 1
                if emission_count > 2048:
                    raise ValueError("Lean HMM checking is limited to 2,048 emission entries.")
        emissions.append(row)
        emission_ids.append(ids)
    probabilities = [_decimal_parts(edge["symbol"], probability=True) for edge in edges]
    flattened = initials + probabilities + [p for row in emissions for p in row]
    scaled, denominator = _scaled(flattened)
    initial_values = scaled[:len(initials)]
    transition_values = scaled[len(initials):len(initials) + len(probabilities)]
    cursor = len(initials) + len(probabilities)
    rows = [[] for _ in nodes]
    for edge, value in zip(edges, transition_values):
        rows[edge["from"]].append(value)
    emission_values = []
    for row in emissions:
        emission_values.append(scaled[cursor:cursor + len(row)])
        cursor += len(row)
    source = f"def denominator : Nat := {denominator}\n"
    source += f"def tolerance : Nat := {denominator // 1_000_000_000}\n"
    source += f"def initialProbabilities : List Nat := {_lean_list(initial_values)}\n"
    source += f"def transitionProbabilities : List Nat := {_lean_list(transition_values)}\n"
    source += "def outgoingRows : List (List Nat) := " + _lean_list(rows, _lean_list) + "\n"
    source += "def emissionRows : List (List Nat) := " + _lean_list(emission_values, _lean_list) + "\n"
    source += "def emissionSymbols : List (List Nat) := " + _lean_list(emission_ids, _lean_list) + "\n"
    source += "def normalized (xs : List Nat) : Bool := decide (xs.sum ≤ denominator + tolerance) && decide (denominator ≤ xs.sum + tolerance)\n"
    source += "set_option maxRecDepth 100000 in\ntheorem initial_in_range : ∀ p ∈ initialProbabilities, p ≤ denominator := by decide +kernel\n"
    source += "set_option maxRecDepth 100000 in\ntheorem transitions_in_range : ∀ p ∈ transitionProbabilities, p ≤ denominator := by decide +kernel\n"
    source += "set_option maxRecDepth 100000 in\ntheorem initials_normalized : normalized initialProbabilities = true := by decide +kernel\n"
    source += "set_option maxRecDepth 100000 in\ntheorem outgoing_normalized : ∀ row ∈ outgoingRows, normalized row = true := by decide +kernel\n"
    if kind == "hmm":
        source += "set_option maxRecDepth 100000 in\ntheorem emissions_in_range : ∀ row ∈ emissionRows, ∀ p ∈ row, p ≤ denominator := by decide +kernel\n"
        source += "set_option maxRecDepth 100000 in\ntheorem emissions_normalized : ∀ row ∈ emissionRows, normalized row = true := by decide +kernel\n"
        source += "set_option maxRecDepth 100000 in\ntheorem emissions_unique : ∀ row ∈ emissionSymbols, row.Nodup := by decide +kernel\n"
    return source


def weighted_source(automaton: dict[str, Any]) -> str:
    nodes, edges = automaton["nodes"], automaton["edges"]
    def weight(value: Any) -> tuple[int, int]:
        return _decimal_parts("0" if value is None else str(value))
    values = [weight(edge.get("weight")) for edge in edges]
    values += [weight(nodes[index].get("finalWeight")) for index in automaton.get("accepts", [])]
    numerators, denominator = _scaled(values)
    endpoints = [(edge["from"], edge["to"]) for edge in edges]
    source = f"\ndef weightDenominator : Nat := {denominator}\n"
    source += "def weightedEndpoints : List (Nat × Nat) := " + _lean_list(endpoints, lambda x: f"({x[0]}, {x[1]})") + "\n"
    source += f"def weightedFinals : List Nat := {_lean_list(automaton.get('accepts', []))}\n"
    source += f"def weightNumerators : List Int := {_lean_list(numerators)}\n"
    source += "theorem weight_denominator_positive : weightDenominator > 0 := by decide\n"
    source += "theorem weight_count_valid : weightNumerators.length = weightedEndpoints.length + weightedFinals.length := by decide\n"
    return source
