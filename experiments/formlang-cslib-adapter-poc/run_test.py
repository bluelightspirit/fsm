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
build = subprocess.run(["lake", "build"], cwd=HERE, text=True, capture_output=True)
pantograph = subprocess.run(
    [sys.executable, "check_with_pantograph.py"],
    cwd=HERE,
    text=True,
    capture_output=True,
)

status = "PASS" if build.returncode == 0 and pantograph.returncode == 0 else "FAIL"
word_rows = "\n".join(
    f"| `{word or 'ε'}` | {'accept' if expected else 'reject'} | {'PASS' if expected == actual else 'FAIL'} |"
    for word, expected, actual in case_results
)
report = f'''# CSLib adapter proof-of-concept results

- Overall: **{status}**
- Ran at: {datetime.now(timezone.utc).isoformat(timespec="seconds")}
- Regex: `{CASE["regex"]}`
- Python: `{sys.version.split()[0]}`
- Pyformlang: `{version("pyformlang")}`
- Source epsilon-NFA: {len(automaton.states)} states, {len(automaton.symbols)} symbols
- Input cases: {len(case_results)}
- Lean build exit code: {build.returncode}
- PyPantograph exit code: {pantograph.returncode}

## Word acceptance cases

| Word | Expected | Pyformlang |
| --- | --- | --- |
{word_rows}

## Lean build

```text
{build.stdout.strip() or build.stderr.strip()}
```

## PyPantograph theorem lookup

```text
{pantograph.stdout.strip() or pantograph.stderr.strip()}
```

Pyformlang checks each listed word against the expected result. Lean proves
language equality between the serialized source epsilon-NFA and the result of
CSLib's epsilon-elimination and subset-construction pipeline; that theorem
covers all input words for this encoded automaton. PyPantograph loads the Lean
module and resolves the theorem declaration. This validates this example
adapter path; it does not yet prove correctness for arbitrary Pyformlang inputs
or implement FST/Mealy/Moore adapters.
'''
(HERE / "RESULTS.md").write_text(report, encoding="utf-8")
print(report)
if status != "PASS":
    raise SystemExit(1)
