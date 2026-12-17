from __future__ import annotations

import json
import subprocess
import sys
from datetime import datetime, timezone
from importlib.metadata import version
from pathlib import Path

from pyformlang.regular_expression import PythonRegex


HERE = Path(__file__).resolve().parent
CASE = json.loads((HERE / "test_case.json").read_text(encoding="utf-8"))
automaton = PythonRegex(CASE["regex"]).to_epsilon_nfa()
case_results: list[tuple[str, bool, bool]] = []
for expected, words in ((True, CASE["accepted"]), (False, CASE["rejected"])):
    for word in words:
        actual = automaton.accepts(list(word))
        case_results.append((word, expected, actual))

for word, expected, actual in case_results:
    if actual != expected:
        raise AssertionError(f"Pyformlang mismatch for {word!r}: expected {expected}, got {actual}")

subprocess.run([sys.executable, "generate_poc.py"], cwd=HERE, check=True)
subprocess.run([sys.executable, "build_mealy_moore.py"], cwd=HERE, check=True)
subprocess.run([sys.executable, "generate_cfg_lean.py"], cwd=HERE, check=True)
transducer_results = json.loads((HERE / "transducer_test_results.json").read_text(encoding="utf-8"))
reverse_regex = subprocess.run(
    [sys.executable, "test_reverse_regex.py"],
    cwd=HERE,
    text=True,
    capture_output=True,
)
reverse_results = (
    json.loads((HERE / "reverse_regex_results.json").read_text(encoding="utf-8"))
    if reverse_regex.returncode == 0 else {"conversions": []}
)
cfg_roundtrip = subprocess.run(
    [sys.executable, "test_cfg_roundtrip.py"],
    cwd=HERE,
    text=True,
    capture_output=True,
)
cfg_results = (
    json.loads((HERE / "cfg_roundtrip_results.json").read_text(encoding="utf-8"))
    if cfg_roundtrip.returncode == 0 else {"conversions": []}
)
cfg_back = subprocess.run(
    [sys.executable, "test_cfg_back_to_machines.py"],
    cwd=HERE,
    text=True,
    capture_output=True,
)
cfg_back_results = (
    json.loads((HERE / "cfg_back_to_machines_results.json").read_text(encoding="utf-8"))
    if cfg_back.returncode == 0 else {"conversions": []}
)
build = subprocess.run(["lake", "build"], cwd=HERE, text=True, capture_output=True)
pantograph = subprocess.run(
    [sys.executable, "check_with_pantograph.py"],
    cwd=HERE,
    text=True,
    capture_output=True,
)

status = "PASS" if build.returncode == 0 and pantograph.returncode == 0 and reverse_regex.returncode == 0 and cfg_roundtrip.returncode == 0 and cfg_back.returncode == 0 else "FAIL"
word_rows = "\n".join(
    f"| `{word or 'ε'}` | {'accept' if expected else 'reject'} | {'PASS' if expected == actual else 'FAIL'} |"
    for word, expected, actual in case_results
)
transducer_rows = "\n".join(
    f"| `{item['input'] or 'ε'}` | `{', '.join(item['mealy_output']) or 'ε'}` | "
    f"`{', '.join(item['moore_output'])}` |"
    for item in transducer_results["cases"]
)
regex_blocks = "\n\n".join(
    f"### {item['machine']} → regex\n\n"
    f"Equivalent to source: **{'yes' if item['equivalent_to_original'] else 'no'}**\n\n"
    f"```regex\n{item['regex']}\n```"
    for item in reverse_results["conversions"]
)
cfg_rows = "\n".join(
    f"| {item['machine']} | {item['cfg_productions']} | {item['pda_states']} | "
    f"{item['direct_roundtrip_productions']} | {item['final_to_empty_roundtrip_productions']} | PASS ({len(item['sample_results'])} words) |"
    for item in cfg_results["conversions"]
)
cfg_back_rows = "\n".join(
    f"| {item['source_machine']} | {item['right_linear_cfg_productions']} | "
    f"{item['reconstructed_enfa_states']} | {item['reconstructed_dfa_states']} | "
    f"{item['reconstructed_mealy_fst_transitions']} | {item['reconstructed_moore_fst_transitions']} | PASS ({len(item['sample_results'])} words) |"
    for item in cfg_back_results["conversions"]
)
report = f'''# CSLib adapter proof-of-concept results

- Overall: **{status}**
- Ran at: {datetime.now(timezone.utc).isoformat(timespec="seconds")}
- Regex: `{CASE["regex"]}`
- Python: `{sys.version.split()[0]}`
- Pyformlang: `{version("pyformlang")}`
- Source epsilon-NFA: {len(automaton.states)} states, {len(automaton.symbols)} symbols
- Input cases: {len(case_results)}
- Pyformlang Mealy FST: {transducer_results["mealy_fst_states"]} states, {transducer_results["mealy_fst_transition_count"]} transitions
- Pyformlang Moore FST: {transducer_results["moore_fst_states_including_epsilon_start"]} states, {transducer_results["moore_fst_transition_count"]} transitions (including initial-output epsilon edge)
- Lean build exit code: {build.returncode}
- PyPantograph exit code: {pantograph.returncode}
- Automaton-to-regex conversion exit code: {reverse_regex.returncode}
- CFG/PDA round-trip exit code: {cfg_roundtrip.returncode}
- Right-linear CFG to machine conversion exit code: {cfg_back.returncode}

## Word acceptance cases

| Word | Expected | Pyformlang |
| --- | --- | --- |
{word_rows}

## Pyformlang FST output traces

The Mealy FST emits one `accept`/`reject` output per consumed symbol. The
Moore FST emits the start-state output first, then one output after each symbol.

| Input | Mealy output | Moore output |
| --- | --- | --- |
{transducer_rows}

## Reverse conversions to regex

Each generated regex was converted back to an epsilon-NFA and checked for
language equivalence with the original Pyformlang epsilon-NFA.

{regex_blocks}

## CFG and PDA round trips

Each acceptor's input language was converted with Pyformlang's automaton-to-
regex and regex-to-CFG paths. Mealy and Moore first use their output-derived
input acceptors. The CFG was converted to a PDA and back to CFG, both directly
and through final-state-to-empty-stack conversion. All sample memberships
matched the source language.

The generated productions are saved in `cfg_grammars.md`.

| Machine | CFG productions | PDA states | Direct PDA → CFG productions | Final-state route productions | Sample checks |
| --- | ---: | ---: | ---: | ---: | --- |
{cfg_rows}

## Right-linear CFG back to finite machines

The CFGs generated directly from these machines are right-linear. The test
parses them into epsilon-NFAs, determinizes those NFAs, and builds Mealy/Moore
FSTs from the resulting DFA. NFA and DFA language-equivalence checks pass for
each source. The output traces of the reconstructed FSTs match the original
Pyformlang FST traces on the sample words.

This conversion applies to these right-linear grammars only; it is not a
general CFG-to-finite-automaton algorithm.

| Source machine | Right-linear CFG productions | Rebuilt NFA states | Rebuilt DFA states | Mealy FST edges | Moore FST edges | Checks |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
{cfg_back_rows}

## Lean build

```text
{build.stdout.strip() or build.stderr.strip()}
```

## PyPantograph theorem lookup

```text
{pantograph.stdout.strip() or pantograph.stderr.strip()}
```

## CFG/PDA conversion runner

```text
{cfg_roundtrip.stdout.strip() or cfg_roundtrip.stderr.strip()}
```

## Right-linear CFG-to-machine runner

```text
{cfg_back.stdout.strip() or cfg_back.stderr.strip()}
```

Pyformlang checks each listed word against the expected result and runs each
Mealy/Moore machine as an actual `pyformlang.fst.FST`. Lean proves language
equality for the acceptor conversion and proves that the final Mealy/Moore
trace output equals the run result for arbitrary input lists. Generated Lean
examples also check each listed output trace, and the Lean module contains the
corresponding CSLib `NA.εTransducer` values. PyPantograph loads both Lean
modules and resolves the transducer values and theorems. `CfgToNfa.lean` (core Lean,
no CSLib) proves that a right-linear grammar and the epsilon-NFA read off from it generate
the same language (`CfgToNfa.generates_iff_accepts`, for every such grammar), and
`CfgToNfaExample.lean` instantiates it for `(a|b)*abb`. `CfgToCslib.lean` bridges it to CSLib:
`generates_iff_accepts_ena` says the grammar of any CSLib `εNA.FinAcc` generates exactly the
words CSLib's `Acceptor.Accepts` accepts, and composed with CSLib's `toNAFinAcc` /
`toDAFinAcc` language lemmas the grammar's language is the subset-construction DFA's.
`CfgGrammarsPoc.lean` is generated from the CFG objects Pyformlang actually built
(`generate_cfg_lean.py`): Lean checks by `decide` that each dumped production list is exactly
the grammar of that machine's table, and the epsilon-NFA case is stated about
`PyformlangCslibPoc.source` / `subsetDFA`. This does not yet
prove a general theorem that CSLib's relational `Translates` semantics matches
Pyformlang's `FST.translate` for arbitrary FST objects.
'''
(HERE / "RESULTS.md").write_text(report, encoding="utf-8")
print(report)
if status != "PASS":
    raise SystemExit(1)
