# Pyformlang to CSLib adapter proof of concept

This isolated experiment checks whether Pyformlang automata can be represented
using CSLib's finite acceptor types and existing language-preservation results.
It does not replace the bridge's current custom Lean exporter.

## Note

CFG/PDA/regex seem scuffed as cfg_grammars.md should not have 100+ productions off regex (a|b)*abb ever... Though transducer_test_results.json seem fine for that regex. IDK where DFA/NFA test results are. 

GNFA at https://caleb531.github.io/automata/api/fa/class-gnfa/ or https://github.com/caleb531/automata is very tempting to use and integrate into this repository, but I am out of Codex tokens until Jan 13 2027 and Antigravity until Dec 21 2026. Claude could probably get by with experimenting here as this is a smaller scale of tests, maybe I'll try it - but I have not had great luck with the free version of Claude for massive amounts of code.

## Continuing...

`generate_poc.py` builds the Pyformlang epsilon-NFA for `(a|b)*abb`, assigns
finite IDs to its states and alphabet, and writes `Poc.lean`. The Lean file
constructs the corresponding CSLib epsilon-NFA, removes epsilon transitions,
then applies subset construction. Its final theorem composes CSLib's existing
language-equivalence theorems for those two transformations.

The concrete case and accepted/rejected sample words are in `test_case.json`.
`run_test.py` checks those words with Pyformlang, regenerates both Lean modules,
runs the reverse-regex tests, CFG/PDA round trips, and right-linear CFG-to-
machine conversions, runs `lake build` and the PyPantograph lookups, and writes
the captured results to `RESULTS.md`. The generated CFG productions are saved
in `cfg_grammars.md`.
The right-linear grammars that are converted back to machines are in
`cfg_right_linear_grammars.md`.

`build_mealy_moore.py` also turns that regex into a Pyformlang DFA, builds
actual `pyformlang.fst.FST` objects for the Mealy and Moore output conventions,
and checks their traces with `FST.translate`. See the [Pyformlang FST API
example](https://pyformlang.readthedocs.io/en/latest/usage.html#finite-state-transducer).
The generated Lean module includes corresponding CSLib `NA.εTransducer`
values, checks the recorded output traces, and proves for arbitrary input lists
that each machine's final output matches the DFA state after that input. Moore
uses an epsilon-input edge to emit its initial state output.

The reverse-conversion test calls Pyformlang `to_regex()` on the epsilon-NFA,
epsilon-free NFA, DFA, and acceptors derived from the two FSTs. For Mealy, it
tracks whether the most recent transition output was `accept`; for Moore, it
uses the output of the state reached after the input (including the initial
state for the empty word). Each resulting Pyformlang regex is converted back
to an epsilon-NFA and checked for language equivalence with the source. The
FSTs do not have a direct Pyformlang `to_regex()` operation, so their accepted
input languages are converted to acceptors first.

For CFG → machine, `test_cfg_back_to_machines.py` constructs a right-linear CFG
directly from each automaton's transition table, then converts that grammar
back into an epsilon-NFA, a DFA, and acceptor-style Mealy/Moore FSTs. It checks
equivalence against the original language and checks the FST traces. This is
specific to regular/right-linear CFGs; Pyformlang's general CFG path uses a
PDA, and arbitrary CFGs cannot always be represented by finite automata.

The Python direction is **Pyformlang → finite-ID serialization → CSLib Lean
definitions**. PyPantograph is Python's control/inspection interface to the
Lean environment; it loads the Lean module and resolves the theorem, while the
Lean compiler/kernel checks the proof. There is no reverse Lean-to-Pyformlang
export in this experiment.

The transducer portion is still a proof of the deterministic output-trace
model encoded from the Pyformlang-generated transition table. It does not yet
prove a general theorem that CSLib's relational `Translates` semantics for
every encoded FST matches Pyformlang's `FST.translate` results.
The reverse-regex equivalence checks run in Pyformlang; they are not yet Lean
proofs.

From this directory, run `python run_test.py` in WSL after installing
Pyformlang and a PyPantograph build compiled against the pinned Lean 4.35.0.
Then build the Lean module directly with:

```sh
python generate_poc.py
lake update
lake build
```

The experiment pins Lean and CSLib at v4.35.0. `Poc.lean` is included beside
the generator so the Lean representation can be inspected without running
Python. The PyPantograph REPL must use the same Lean version as the project.
This is a single-regex adapter proof of concept, not yet a general exporter or
a proof that arbitrary Pyformlang input serialization preserves semantics.

## Setup (Lean 4.35.0 everywhere)

Pantograph supports exactly one Lean version per release, so PyPantograph must be built
against the same Lean as this project (v4.35.0, pinned in `lean-toolchain`). The PyPI-style
release 0.3.15 targets Lean 4.29.1 and fails with "incompatible header" here.

```sh
git clone --recurse-submodules https://github.com/stanford-centaur/PyPantograph ~/PyPantograph-435
cd ~/PyPantograph-435
git submodule update --remote src      # Pantograph `dev` branch, Lean 4.35.0
cat src/lean-toolchain                 # must print leanprover/lean4:v4.35.0

python -m venv ~/venvs/lean435 && source ~/venvs/lean435/bin/activate
pip install .
pip install pyformlang==1.0.13
```

Then, inside that venv, from this folder: `python run_test.py`.

Pyformlang must be 1.0.13: 1.0.11's `to_regex()` fails on the epsilon-removed NFA.

Built and tested with Pantograph `dev` at 6479c9bb8ce67e94b24ffba57f59633b3da9b344
and PyPantograph at a098035e29f7910a627b8440145b51246ec38484.

## Right-linear CFG to automaton, in Lean

`CfgToNfa.lean` (core Lean 4, no CSLib or Mathlib) defines right-linear grammars (rules
`A -> a B`, `A -> B`, `A -> eps`), their derivations on sentential forms, and the epsilon-NFA read
off from the rules, and proves `CfgToNfa.generates_iff_accepts`: both have the same language, for
every right-linear grammar. It does not apply to general CFGs (they can be nonregular).
`CfgToNfaExample.lean` instantiates it for the `(a|b)*abb` DFA grammar and checks the 11 sample
words. Check it alone with `lake build CfgToNfa CfgToNfaExample`.

## CSLib bridge and the Python-to-Lean link

`CfgToCslib.lean` defines `ofEna M`, the right-linear grammar of a CSLib `εNA.FinAcc` (fresh start
symbol `S -> q` for each start state, `q -> a r` per edge, `q -> r` per epsilon edge,
`f -> eps` per accepting state), and proves `generates_iff_accepts_ena`: it generates exactly
what CSLib's `Acceptor.Accepts` accepts. With CSLib's own `toNAFinAcc` / `toDAFinAcc` language
lemmas, `generates_iff_mem_dfa_language` ties the grammar to CSLib's subset-construction DFA.

`generate_cfg_lean.py` writes `CfgGrammarsPoc.lean` from the CFG objects that Pyformlang built
(`cfg_machines.py`, shared with `test_cfg_back_to_machines.py`): each machine's production list is
dumped verbatim, and Lean checks by `decide` that it equals the grammar of that machine's table.
For the epsilon-NFA the table is `PyformlangCslibPoc.transitions`, so the final theorem
`CfgGrammarsPoc.M0.grammar_language_poc_dfa` is about the Python grammar and `PyformlangCslibPoc.subsetDFA`.
A wrong production, or a numbering mismatch between exporters, makes `lake build` fail.
