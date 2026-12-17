# CSLib adapter proof-of-concept results

- Overall: **PASS**
- Ran at: 2026-12-17T09:27:29+00:00
- Regex: `(a|b)*abb`
- Python: `3.11.16`
- Pyformlang: `1.0.13`
- Source epsilon-NFA: 14 states, 2 symbols
- Input cases: 11
- Pyformlang Mealy FST: 5 states, 10 transitions
- Pyformlang Moore FST: 6 states, 11 transitions (including initial-output epsilon edge)
- Lean build exit code: 0
- PyPantograph exit code: 0
- Automaton-to-regex conversion exit code: 0
- CFG/PDA round-trip exit code: 0
- Right-linear CFG to machine conversion exit code: 0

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

## Pyformlang FST output traces

The Mealy FST emits one `accept`/`reject` output per consumed symbol. The
Moore FST emits the start-state output first, then one output after each symbol.

| Input | Mealy output | Moore output |
| --- | --- | --- |
| `abb` | `reject, reject, accept` | `reject, reject, reject, accept` |
| `aabb` | `reject, reject, reject, accept` | `reject, reject, reject, reject, accept` |
| `babb` | `reject, reject, reject, accept` | `reject, reject, reject, reject, accept` |
| `abababb` | `reject, reject, reject, reject, reject, reject, accept` | `reject, reject, reject, reject, reject, reject, reject, accept` |
| `bbabb` | `reject, reject, reject, reject, accept` | `reject, reject, reject, reject, reject, accept` |
| `ε` | `ε` | `reject` |
| `ab` | `reject, reject` | `reject, reject, reject` |
| `aba` | `reject, reject, reject` | `reject, reject, reject, reject` |
| `abba` | `reject, reject, accept, reject` | `reject, reject, reject, accept, reject` |
| `abbb` | `reject, reject, accept, reject` | `reject, reject, reject, accept, reject` |
| `baa` | `reject, reject, reject` | `reject, reject, reject, reject` |

## Reverse conversions to regex

Each generated regex was converted back to an epsilon-NFA and checked for
language equivalence with the original Pyformlang epsilon-NFA.

### epsilon-NFA → regex

Equivalent to source: **yes**

```regex
($.(((((((($.$).a).(((($.($.$)).a))*.$)).(($.$).((a.$).b)))|(($.$).((a.$).b)))|((((((($.$).a).((($.($.$)).a))*).($.($.$)))|($.$)).b).((((($.($.$))|(((($.($.$)).a).((($.($.$)).a))*).($.($.$)))).b))*.((((($.($.$)).a).(((($.($.$)).a))*.$)).(($.$).((a.$).b)))|(($.($.$)).((a.$).b)))))).$).b))
```

### NFA (epsilon removed) → regex

Equivalent to source: **yes**

```regex
($.((((((($.a).b)|($.(a.b)))|($.(a.b)))|((($.a).(a)*).(a.b)))|((((($.a).((a)*.b))|($.b))|($.b)).((((a.((a)*.b))|b))*.((a.b)|((a.(a)*).(a.b)))))).b))
```

### DFA → regex

Equivalent to source: **yes**

```regex
($.((((a.(((b.a)|a))*).(b.b))|(b.((b)*.((a.(((b.a)|a))*).(b.b))))).((((a.(((b.a)|a))*).(b.b))|(b.((b)*.((a.(((b.a)|a))*).(b.b))))))*))
```

### Mealy FST input language → regex

Equivalent to source: **yes**

```regex
($.((((a|(b.((b)*.a))).((a)*.b)).(((a.((a)*.b)))*.b)).(((((b.((b)*.a))|a).((a)*.b)).(((a.((a)*.b)))*.b)))*))
```

### Moore FST input language → regex

Equivalent to source: **yes**

```regex
($.((((($.a)|(($.b).((b)*.a))).((a)*.b)).(((a.((a)*.b)))*.b)).(((((b.((b)*.a))|a).((a)*.b)).(((a.((a)*.b)))*.b)))*))
```

## CFG and PDA round trips

Each acceptor's input language was converted with Pyformlang's automaton-to-
regex and regex-to-CFG paths. Mealy and Moore first use their output-derived
input acceptors. The CFG was converted to a PDA and back to CFG, both directly
and through final-state-to-empty-stack conversion. All sample memberships
matched the source language.

The generated productions are saved in `cfg_grammars.md`.

| Machine | CFG productions | PDA states | Direct PDA → CFG productions | Final-state route productions | Sample checks |
| --- | ---: | ---: | ---: | ---: | --- |
| epsilon-NFA | 157 | 1 | 160 | 1580 | PASS (11 words) |
| NFA (epsilon removed) | 90 | 1 | 93 | 893 | PASS (11 words) |
| DFA | 112 | 1 | 115 | 1157 | PASS (11 words) |
| Mealy FST input language | 70 | 1 | 73 | 731 | PASS (11 words) |
| Moore FST input language | 60 | 1 | 63 | 621 | PASS (11 words) |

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
| epsilon-NFA | 18 | 16 | 5 | 10 | 11 | PASS (11 words) |
| NFA (epsilon removed) | 29 | 16 | 5 | 10 | 11 | PASS (11 words) |
| DFA | 12 | 7 | 5 | 10 | 11 | PASS (11 words) |
| Mealy FST input language | 22 | 12 | 5 | 10 | 11 | PASS (11 words) |
| Moore FST input language | 13 | 8 | 5 | 10 | 11 | PASS (11 words) |

## Lean build

```text
ℹ [1794/1799] Replayed CfgToNfaExample
info: CfgToNfaExample.lean:88:0: 'CfgToNfa.generates_iff_accepts' depends on axioms: [propext]
info: CfgToNfaExample.lean:89:0: 'CfgToNfaExample.generates_iff_run' depends on axioms: [propext]
info: CfgToNfaExample.lean:90:0: 'CfgToNfaExample.accepts_iff_run' depends on axioms: [propext]
ℹ [1798/1799] Replayed CfgGrammarsPoc
info: CfgGrammarsPoc.lean:387:0: 'CfgToCslib.generates_iff_accepts_ena' depends on axioms: [propext, Classical.choice, Quot.sound]
info: CfgGrammarsPoc.lean:388:0: 'CfgGrammarsPoc.M0.grammar_language_poc_dfa' depends on axioms: [propext, Classical.choice, Quot.sound]
info: CfgGrammarsPoc.lean:389:0: 'CfgGrammarsPoc.M4.grammar_language_dfa' depends on axioms: [propext, Classical.choice, Quot.sound]
Build completed successfully (1799 jobs).
```

## PyPantograph theorem lookup

```text
PyPantograph resolved PyformlangCslibPoc.pyformlang_epsilon_nfa_to_cslib_dfa_preserves_language
{'isUnsafe': False, 'module': 'Poc', 'sourceEnd': {'column': 39, 'line': 33}, 'sourceStart': {'column': 0, 'line': 27}, 'type': {'pp': 'Cslib.Automata.Acceptor.language PyformlangCslibPoc.subsetDFA =\n  Cslib.Automata.Acceptor.language PyformlangCslibPoc.source'}}
PyPantograph resolved PyformlangTransducerPoc.mealyTransducer
{'isUnsafe': False, 'module': 'TransducerPoc', 'sourceEnd': {'column': 20, 'line': 26}, 'sourceStart': {'column': 0, 'line': 21}, 'type': {'pp': 'Cslib.Automata.NA.εTransducer PyformlangTransducerPoc.State (Option PyformlangTransducerPoc.Symbol) (Option Bool)'}}
PyPantograph resolved PyformlangTransducerPoc.mooreTransducer
{'isUnsafe': False, 'module': 'TransducerPoc', 'sourceEnd': {'column': 20, 'line': 33}, 'sourceStart': {'column': 0, 'line': 28}, 'type': {'pp': 'Cslib.Automata.NA.εTransducer PyformlangTransducerPoc.MooreState (Option PyformlangTransducerPoc.Symbol) (Option Bool)'}}
PyPantograph resolved PyformlangTransducerPoc.mealy_last_output_is_dfa_output
{'isUnsafe': False, 'module': 'TransducerPoc', 'sourceEnd': {'column': 49, 'line': 81}, 'sourceStart': {'column': 0, 'line': 71}, 'type': {'pp': '∀ (state : PyformlangTransducerPoc.State) (input : List PyformlangTransducerPoc.Symbol),\n  input ≠ [] →\n    (PyformlangTransducerPoc.mealyTrace state input).getLast? =\n      some (PyformlangTransducerPoc.stateOutput (PyformlangTransducerPoc.runState state input))'}}
PyPantograph resolved PyformlangTransducerPoc.moore_last_output_is_dfa_output
{'isUnsafe': False, 'module': 'TransducerPoc', 'sourceEnd': {'column': 49, 'line': 92}, 'sourceStart': {'column': 0, 'line': 83}, 'type': {'pp': '∀ (state : PyformlangTransducerPoc.State) (input : List PyformlangTransducerPoc.Symbol),\n  (PyformlangTransducerPoc.mooreTrace state input).getLast? =\n    some (PyformlangTransducerPoc.stateOutput (PyformlangTransducerPoc.runState state input))'}}
PyPantograph resolved CfgToNfa.generates_iff_accepts
{'isUnsafe': False, 'module': 'CfgToNfa', 'sourceEnd': {'column': 58, 'line': 192}, 'sourceStart': {'column': 0, 'line': 188}, 'type': {'pp': '∀ {N T : Type} (G : CfgToNfa.Grammar N T) (w : List T), G.Generates w ↔ G.Accepts w'}}
PyPantograph resolved CfgToNfa.generates_iff_gen
{'isUnsafe': False, 'module': 'CfgToNfa', 'sourceEnd': {'column': 40, 'line': 178}, 'sourceStart': {'column': 0, 'line': 170}, 'type': {'pp': '∀ {N T : Type} (G : CfgToNfa.Grammar N T) (w : List T), G.Generates w ↔ CfgToNfa.Gen G G.start w'}}
PyPantograph resolved CfgToNfa.accepts_iff_gen
{'isUnsafe': False, 'module': 'CfgToNfa', 'sourceEnd': {'column': 24, 'line': 186}, 'sourceStart': {'column': 0, 'line': 180}, 'type': {'pp': '∀ {N T : Type} (G : CfgToNfa.Grammar N T) (w : List T), G.Accepts w ↔ CfgToNfa.Gen G G.start w'}}
PyPantograph resolved CfgToNfaExample.generates_iff_run
{'isUnsafe': False, 'module': 'CfgToNfaExample', 'sourceEnd': {'column': 58, 'line': 64}, 'sourceStart': {'column': 0, 'line': 61}, 'type': {'pp': '∀ (w : List CfgToNfaExample.Sym),\n  CfgToNfaExample.abbGrammar.Generates w ↔ CfgToNfaExample.run CfgToNfaExample.Q.q0 w = CfgToNfaExample.Q.q3'}}
PyPantograph resolved CfgToNfaExample.accepts_iff_run
{'isUnsafe': False, 'module': 'CfgToNfaExample', 'sourceEnd': {'column': 71, 'line': 69}, 'sourceStart': {'column': 0, 'line': 66}, 'type': {'pp': '∀ (w : List CfgToNfaExample.Sym),\n  CfgToNfaExample.abbGrammar.Accepts w ↔ CfgToNfaExample.run CfgToNfaExample.Q.q0 w = CfgToNfaExample.Q.q3'}}
PyPantograph resolved CfgToCslib.generates_iff_accepts_ena
{'isUnsafe': False, 'module': 'CfgToCslib', 'sourceEnd': {'column': 76, 'line': 168}, 'sourceStart': {'column': 0, 'line': 146}, 'type': {'pp': '∀ {S Sym : Type} (M : Cslib.Automata.εNA.FinAcc S Sym) (w : List Sym),\n  (CfgToCslib.ofEna M).Generates w ↔ Cslib.Automata.Acceptor.Accepts M w'}}
PyPantograph resolved CfgToCslib.generates_iff_mem_dfa_language
{'isUnsafe': False, 'module': 'CfgToCslib', 'sourceEnd': {'column': 38, 'line': 180}, 'sourceStart': {'column': 0, 'line': 174}, 'type': {'pp': '∀ {S Sym : Type} (M : Cslib.Automata.εNA.FinAcc S Sym) (w : List Sym),\n  (CfgToCslib.ofEna M).Generates w ↔ w ∈ Cslib.Automata.Acceptor.language M.toNAFinAcc.toDAFinAcc'}}
PyPantograph resolved CfgToCslib.listGrammar_generates_iff
{'isUnsafe': False, 'module': 'CfgToCslib', 'sourceEnd': {'column': 38, 'line': 263}, 'sourceStart': {'column': 0, 'line': 251}, 'type': {'pp': '∀ {S Sym : Type} (trs : List (S × Option Sym × S)) (st acc : List S) (rs : List (CfgToNfa.Rule (Option S) Sym)),\n  (∀ r ∈ rs, r ∈ CfgToCslib.rulesOf trs st acc) →\n    (∀ r ∈ CfgToCslib.rulesOf trs st acc, r ∈ rs) →\n      ∀ (w : List Sym),\n        (CfgToCslib.listGrammar rs none).Generates w ↔\n          w ∈ Cslib.Automata.Acceptor.language (CfgToCslib.mkEna trs st acc)'}}
PyPantograph resolved CfgGrammarsPoc.M0.grammar_language_poc_dfa
{'isUnsafe': False, 'module': 'CfgGrammarsPoc', 'sourceEnd': {'column': 30, 'line': 76}, 'sourceStart': {'column': 0, 'line': 72}, 'type': {'pp': '∀ (w : List CfgGrammarsPoc.M0.Symbol),\n  (CfgToCslib.listGrammar CfgGrammarsPoc.M0.pyRules none).Generates w ↔\n    w ∈ Cslib.Automata.Acceptor.language PyformlangCslibPoc.subsetDFA'}}
PyPantograph resolved CfgGrammarsPoc.M2.grammar_language_dfa
{'isUnsafe': False, 'module': 'CfgGrammarsPoc', 'sourceEnd': {'column': 83, 'line': 234}, 'sourceStart': {'column': 0, 'line': 231}, 'type': {'pp': '∀ (w : List CfgGrammarsPoc.M2.Symbol),\n  (CfgToCslib.listGrammar CfgGrammarsPoc.M2.pyRules none).Generates w ↔\n    w ∈\n      Cslib.Automata.Acceptor.language\n        (CfgToCslib.mkEna CfgGrammarsPoc.M2.trs CfgGrammarsPoc.M2.starts CfgGrammarsPoc.M2.finals).toNAFinAcc.toDAFinAcc'}}
```

## CFG/PDA conversion runner

```text
Built Pyformlang Mealy/Moore FSTs for (a|b)*abb: 5 DFA states, 10 input transitions, 11 trace cases; wrote TransducerPoc.lean
Built and round-tripped 5 CFGs through Pyformlang PDAs
epsilon-NFA: 157 productions; 1 PDA states; all 11 cases passed
NFA (epsilon removed): 90 productions; 1 PDA states; all 11 cases passed
DFA: 112 productions; 1 PDA states; all 11 cases passed
Mealy FST input language: 70 productions; 1 PDA states; all 11 cases passed
Moore FST input language: 60 productions; 1 PDA states; all 11 cases passed
```

## Right-linear CFG-to-machine runner

```text
Built Pyformlang Mealy/Moore FSTs for (a|b)*abb: 5 DFA states, 10 input transitions, 11 trace cases; wrote TransducerPoc.lean
Converted 5 right-linear CFGs back to epsilon-NFA, DFA, Mealy FST, and Moore FST
epsilon-NFA: 18 productions; NFA 16 states; DFA 5 states; all 11 cases + 127 bounded words passed
NFA (epsilon removed): 29 productions; NFA 16 states; DFA 5 states; all 11 cases + 127 bounded words passed
DFA: 12 productions; NFA 7 states; DFA 5 states; all 11 cases + 127 bounded words passed
Mealy FST input language: 22 productions; NFA 12 states; DFA 5 states; all 11 cases + 127 bounded words passed
Moore FST input language: 13 productions; NFA 8 states; DFA 5 states; all 11 cases + 127 bounded words passed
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
