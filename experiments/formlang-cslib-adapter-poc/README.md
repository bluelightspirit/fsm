# Pyformlang to CSLib adapter proof of concept

This isolated experiment checks whether Pyformlang automata can be represented
using CSLib's finite acceptor types and existing language-preservation results.
It does not replace the bridge's current custom Lean exporter.

`generate_poc.py` builds the Pyformlang epsilon-NFA for `(a|b)*abb`, assigns
finite IDs to its states and alphabet, and writes `Poc.lean`. The Lean file
constructs the corresponding CSLib epsilon-NFA, removes epsilon transitions,
then applies subset construction. Its final theorem composes CSLib's existing
language-equivalence theorems for those two transformations.

The concrete case and accepted/rejected sample words are in `test_case.json`.
`run_test.py` checks those words with Pyformlang, regenerates `Poc.lean`, runs
`lake build`, runs the PyPantograph theorem lookup, and writes the captured
results to `RESULTS.md`.

The Python direction is **Pyformlang → finite-ID serialization → CSLib Lean
definitions**. PyPantograph is Python's control/inspection interface to the
Lean environment; it loads the Lean module and resolves the theorem, while the
Lean compiler/kernel checks the proof. There is no reverse Lean-to-Pyformlang
export in this experiment.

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
