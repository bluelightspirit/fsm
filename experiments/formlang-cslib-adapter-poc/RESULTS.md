# CSLib adapter proof-of-concept results

- Overall: **PASS**
- Ran at: 2026-12-15T16:52:56+00:00
- Regex: `(a|b)*abb`
- Python: `3.11.18`
- Pyformlang: `1.0.13`
- Source epsilon-NFA: 14 states, 2 symbols
- Input cases: 11
- Lean build exit code: 0
- PyPantograph exit code: 0

## Word acceptance cases

| Word | Expected | Pyformlang |
| --- | --- | --- |
| `abb` | accept | PASS |
| `aabb` | accept | PASS |
| `babb` | accept | PASS |
| `abababb` | accept | PASS |
| `bbabb` | accept | PASS |
| `ε` | reject | PASS |
| `ab` | reject | PASS |
| `aba` | reject | PASS |
| `abba` | reject | PASS |
| `abbb` | reject | PASS |
| `baa` | reject | PASS |

## Lean build

```text
✔ [1786/1787] Built Poc (972ms)
Build completed successfully (1787 jobs).
```

## PyPantograph theorem lookup

```text
PyPantograph resolved PyformlangCslibPoc.pyformlang_epsilon_nfa_to_cslib_dfa_preserves_language
{'isUnsafe': False, 'module': 'Poc', 'sourceEnd': {'column': 39, 'line': 33}, 'sourceStart': {'column': 0, 'line': 27}, 'type': {'pp': 'Cslib.Automata.Acceptor.language PyformlangCslibPoc.subsetDFA =\n  Cslib.Automata.Acceptor.language PyformlangCslibPoc.source'}}
```

Pyformlang checks each listed word against the expected result. Lean proves
language equality between the serialized source epsilon-NFA and the result of
CSLib's epsilon-elimination and subset-construction pipeline; that theorem
covers all input words for this encoded automaton. PyPantograph loads the Lean
module and resolves the theorem declaration. This validates this example
adapter path; it does not yet prove correctness for arbitrary Pyformlang inputs
or implement FST/Mealy/Moore adapters.
