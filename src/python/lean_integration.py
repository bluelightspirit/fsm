"""Optional PyPantograph bridge for checking the editor's finite-automaton model."""

from __future__ import annotations

from importlib.util import find_spec
import os
from pathlib import Path
import shutil
import subprocess
from typing import Any

from threading import Lock

_lean_lock = Lock()
_windows_repl_preflight_ok = False


def _lean_string(value: str) -> str:
    """Quote user text as a Lean string literal, so a label cannot inject code."""
    return '"' + "".join(
        "\\" + c if c in '"\\' else c if c.isprintable() else f"\\u{ord(c):04x}"
        for c in value
    ) + '"'


def _lean_source(automaton: dict[str, Any], alphabet: list[str], kind: str, include_weights: bool = False) -> str:
    if kind in {"partial-dfa", "unambiguous-nfa", "acyclic-dfa", "reversible-dfa", "gnfa", "2dfa", "2nfa", "afa", "nfst", "nmealy", "nmoore", "buchi", "cobuchi", "parity", "rabin", "streett", "markov", "hmm"}:
        from lean_extended import extended_source
        return extended_source(automaton, alphabet, kind, _lean_string)
    if kind not in ("dfa", "nfa", "moore", "mealy"):
        raise ValueError(f"Unknown machine type {kind!r}.")
    if not isinstance(automaton, dict):
        raise ValueError("The automaton must be a JSON object.")
    nodes = automaton.get("nodes", [])
    starts = automaton.get("starts", [])
    accepts = automaton.get("accepts", [])
    edges = automaton.get("edges", [])
    if not isinstance(nodes, list) or not 1 <= len(nodes) <= 512:
        raise ValueError("The Lean check accepts diagrams with 1–512 states.")
    if not isinstance(starts, list) or len(starts) != 1:
        raise ValueError("The graph must have exactly one start arrow before Lean checking.")
    if not isinstance(alphabet, list) or len(alphabet) > 128:
        raise ValueError("The alphabet must contain at most 128 symbols.")
    if not isinstance(edges, list) or len(edges) > 2048:
        raise ValueError("The Lean check accepts at most 2,048 transitions.")

    if not all(isinstance(node, dict) for node in nodes):
        raise ValueError("Every state must be a JSON object.")
    count = len(nodes)

    def is_state(value: Any) -> bool:
        # type() rather than isinstance(): True/False are not state indices.
        return type(value) is int and 0 <= value < count

    start = starts[0]
    if not is_state(start):
        raise ValueError("Start arrow points outside the state list.")
    if not isinstance(accepts, list) or not all(is_state(i) for i in accepts):
        raise ValueError("Every accepting state must be a valid state index.")
    accepting = sorted(set(accepts))
    epsilon_names = {"ε", "ϵ", "λ", "epsilon", "eps", r"\epsilon", r"\varepsilon"}
    if not all(
        isinstance(s, str) and s and s == s.strip() and s.lower() not in epsilon_names
        for s in alphabet
    ):
        raise ValueError("Alphabet symbols must be non-blank, trimmed strings other than epsilon.")
    if len(set(alphabet)) != len(alphabet):
        raise ValueError("The alphabet lists a symbol more than once.")
    symbols = list(alphabet)
    symbol_ids = {symbol: i for i, symbol in enumerate(symbols)}
    epsilon_id = len(symbols)
    rows: list[tuple[int, ...]] = []
    output_labels: list[str] = []

    def output_id(value: Any) -> int:
        if not isinstance(value, str):
            raise ValueError("Output labels must be strings.")
        label = value.strip()
        if not label:
            return 1_000_000
        if label not in output_labels:
            output_labels.append(label)
        return output_labels.index(label)

    state_output_ids: list[int] = []
    if kind == "moore":
        state_output_ids = [output_id(node.get("output", "")) for node in nodes]

    for edge in edges:
        if not isinstance(edge, dict) or not {"from", "to", "symbol"} <= edge.keys():
            raise ValueError("Every transition must be an object with from, to and symbol.")
        source, target = edge["from"], edge["to"]
        symbol, output = edge["symbol"], edge.get("output", "")
        if not isinstance(symbol, str) or not isinstance(output, str):
            raise ValueError("Transition symbols and outputs must be strings.")
        symbol, output = symbol.strip(), output.strip()
        if kind == "mealy" and not output and "/" in symbol:
            symbol, output = (part.strip() for part in symbol.split("/", 1))
        if not (is_state(source) and is_state(target)):
            raise ValueError("A transition points outside the state list.")
        # Keep unlabeled edges as out-of-alphabet entries, so Lean rejects them
        # instead of dropping them or (for NFAs) reading them as epsilon.
        if not symbol:
            symbol_id = len(symbols) + 1
        elif symbol.lower() in epsilon_names:
            symbol_id = epsilon_id
        else:
            symbol_id = symbol_ids.get(symbol)
        if symbol_id is None:
            raise ValueError(f"Transition symbol {symbol!r} is missing from the alphabet.")
        if kind == "mealy":
            rows.append((source, symbol_id, target, output_id(output)))
        else:
            rows.append((source, symbol_id, target))

    # A transition relation is a set: two identical arrows are one transition.
    # A canonical order makes the DFA property check a linear list equality,
    # instead of a quadratic pairwise comparison over every transition.
    rows = sorted(set(rows))
    if kind in {"dfa", "moore", "mealy"} and count * len(symbols) > 2048:
        raise ValueError("Lean deterministic-machine checking is limited to 2,048 state/symbol pairs.")

    def lean_list(values: list[int]) -> str:
        return "[" + ", ".join(str(value) for value in values) + "]"

    transition_rows = [(row[0], row[1], row[2]) for row in rows]
    source = f"def states : List Nat := {lean_list(list(range(count)))}\n"
    source += f"def alphabet : List Nat := {lean_list(list(range(len(symbols))))}\n"
    source += f"def accepting : List Nat := {lean_list(accepting)}\n"
    source += f"def startState : Nat := {start}\n"
    source += "def transitions : List (Nat × Nat × Nat) := [" + ", ".join(f"({s}, {a}, {t})" for s, a, t in transition_rows) + "]\n"
    source += "theorem start_is_state : startState ∈ states := by decide\n"
    source += "theorem accepting_states_are_states : ∀ (s : Nat), s ∈ accepting → s ∈ states := by decide\n"
    source += "set_option maxRecDepth 100000 in\ntheorem transition_endpoints_are_states : ∀ t ∈ transitions, t.1 ∈ states ∧ t.2.2 ∈ states := by decide\n"
    if kind == "nfa":
        source += f"def epsilonSymbol : Nat := {epsilon_id}\n"
        source += "set_option maxRecDepth 100000 in\ntheorem transition_symbols_are_valid : ∀ t ∈ transitions, t.2.1 ∈ alphabet ∨ t.2.1 = epsilonSymbol := by decide +kernel\n"
    if kind in {"dfa", "moore", "mealy"}:
        expected_keys = [(s, a) for s in range(count) for a in range(len(symbols))]
        source += "def expectedTransitionKeys : List (Nat × Nat) := [" + ", ".join(f"({s}, {a})" for s, a in expected_keys) + "]\n"
        source += "def transitionKeys : List (Nat × Nat) := transitions.map (fun t => (t.1, t.2.1))\n"
        # Since both lists are canonical, equality proves each state/input
        # pair has exactly one target: completeness and determinism together.
        source += "set_option maxRecDepth 100000 in\ntheorem transition_table_is_complete_and_deterministic : transitionKeys = expectedTransitionKeys := by decide +kernel\n"
    if kind in {"moore", "mealy"}:
        source += "def outputLabels : List String := [" + ", ".join(_lean_string(label) for label in output_labels) + "]\n"
        if kind == "moore":
            source += f"def stateOutputs : List Nat := {lean_list(state_output_ids)}\n"
            source += "theorem one_output_per_moore_state : stateOutputs.length = states.length := by decide +kernel\n"
            source += "set_option maxRecDepth 100000 in\ntheorem every_moore_state_has_an_output : ∀ i ∈ stateOutputs, outputLabels[i]?.getD \"\" ≠ \"\" := by decide +kernel\n"
        else:
            output_ids = [row[3] for row in rows]
            source += f"def transitionOutputs : List Nat := {lean_list(output_ids)}\n"
            source += "theorem one_output_per_mealy_transition : transitionOutputs.length = transitions.length := by decide +kernel\n"
            source += "set_option maxRecDepth 100000 in\ntheorem every_mealy_transition_has_an_output : ∀ i ∈ transitionOutputs, outputLabels[i]?.getD \"\" ≠ \"\" := by decide +kernel\n"
    if include_weights and kind in {"dfa", "nfa", "moore", "mealy"}:
        from lean_extended import weighted_source
        source += weighted_source(automaton)
    return source


def _compile_errors(units: Any) -> list[str]:
    """check_compile reports failures as error messages inside the returned
    units rather than by raising. Success therefore needs a well-formed,
    non-empty response with no error; anything unrecognised is a failure."""
    if not isinstance(units, (list, tuple)) or not units:
        return ["Unexpected Lean response: no compilation units."]
    errors: list[str] = []
    for unit in units:
        messages = getattr(unit, "messages", None)
        if not isinstance(messages, (list, tuple)):
            return ["Unexpected Lean response: a unit has no message list."]
        for message in messages:
            severity = getattr(getattr(message, "severity", None), "name", None)
            if severity in ("INFORMATION", "WARNING"):
                continue
            # ERROR, or a message shape we do not know.
            errors.append(str(message))
    return errors


def _start_pantograph(imports: list[str]) -> Any:
    """Start Pantograph, adding the executable suffix Windows requires."""
    from pantograph import Server

    if os.name != "nt":
        return Server(imports=imports, timeout=120)

    # PyPantograph 0.3.15 packages its Windows binary as `pantograph-repl`
    # without `.exe`. CreateProcess cannot launch that filename on Windows.
    import pantograph.server as pantograph_server

    bundled = Path(pantograph_server._get_proc_path())
    cache_dir = Path.cwd() / ".cache"
    cache_dir.mkdir(parents=True, exist_ok=True)
    executable = cache_dir / "pantograph-repl.exe"
    if not executable.exists() or executable.stat().st_size != bundled.stat().st_size:
        shutil.copyfile(bundled, executable)

    # The REPL links against Lean's DLLs. Resolve the version pinned by the
    # `lean-toolchain` file shipped in the PyPantograph package and expose its
    # bin directory to Windows' DLL loader.
    elan_bin = Path.home() / ".elan" / "bin"
    env_path = os.environ.get("PATH", "")
    if elan_bin.is_dir() and str(elan_bin) not in env_path.split(os.pathsep):
        env_path = str(elan_bin) + os.pathsep + env_path
    elan = shutil.which("elan", path=env_path)
    if not elan:
        candidate = elan_bin / "elan.exe"
        if candidate.is_file():
            elan = str(candidate)
    if not elan:
        raise RuntimeError("Elan was not found. Install Lean 4 through elan, then restart the server.")
    resolved = subprocess.run(
        [elan, "which", "lean"],
        cwd=bundled.parent,
        env={**os.environ, "PATH": env_path},
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    if resolved.returncode != 0:
        detail = resolved.stderr.strip() or resolved.stdout.strip()
        raise RuntimeError(f"Elan could not resolve PyPantograph's Lean toolchain: {detail}")
    lean_bin = str(Path(resolved.stdout.strip()).parent)
    env_path = lean_bin + os.pathsep + env_path
    os.environ["PATH"] = env_path

    global _windows_repl_preflight_ok
    if not _windows_repl_preflight_ok:
        try:
            probe = subprocess.run(
                [str(executable), *imports],
                cwd=bundled.parent,
                env=os.environ.copy(),
                input=b"",
                capture_output=True,
                timeout=30,
                check=False,
            )
        except Exception as exc:
            raise RuntimeError(f"Could not launch the Windows Pantograph REPL preflight: {exc}") from exc
        if probe.returncode != 0 or not probe.stdout.startswith(b"ready."):
            detail = probe.stderr.decode(errors="replace").strip()
            raise RuntimeError(
                "Windows Pantograph REPL failed its startup preflight "
                f"(exit code {probe.returncode}): {detail or probe.stdout.decode(errors='replace').strip() or 'no output'}"
            )
        _windows_repl_preflight_ok = True

    server = Server(imports=imports, timeout=120, _sync_init=False)
    server.proc_path = str(executable)
    try:
        server.restart()
    except Exception as exc:
        raise RuntimeError(f"Windows Pantograph preflight succeeded, but its API session failed to start: {exc}") from exc
    return server


def check_with_pypantograph(payload: dict[str, Any]) -> dict[str, Any]:
    if find_spec("pantograph") is None:
        return {
            "ok": False,
            "available": False,
            "message": "PyPantograph is not installed. It requires Python 3.11 or newer. Install Lean and run `python -m pip install -r requirements-lean.txt` with the same Python environment that runs src/python/server.py.",
        }
    try:
        source = _lean_source(
            payload.get("automaton", {}), payload.get("alphabet", []),
            payload.get("type", "dfa"), payload.get("includeWeights") is True,
        )
        from pantograph import Server

        # Pantograph sessions are stateful; serialize checks from threaded HTTP requests.
        with _lean_lock:
            # Pantograph waits for its Lean REPL to emit a startup-ready line.
            # On a cold WSL startup, 30 seconds can expire before any check runs.
            with _start_pantograph(["Init"]) as server:
                units = server.check_compile(source)
        errors = _compile_errors(units)
        if errors:
            return {
                "ok": False,
                "available": True,
                "message": ("Lean rejected the generated source: " + " | ".join(errors))[:1000],
            }
        return {"ok": True, "available": True, "message": "Lean compiled and proved the generated finite-automaton invariants."}
    except Exception as exc:  # Expose actionable local setup/Lean diagnostics in the panel.
        message = str(exc).strip() or exc.__class__.__name__
        return {"ok": False, "available": True, "message": message[:1000]}
