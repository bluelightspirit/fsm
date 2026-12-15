# Pyformlang to CSLib adapter proof of concept

This isolated experiment checks whether Pyformlang automata can be represented
using CSLib's finite acceptor types and existing language-preservation results.
It does not replace the bridge's current custom Lean exporter.

`generate_poc.py` builds the Pyformlang epsilon-NFA for `(a|b)*abb`, assigns
finite IDs to its states and alphabet, and writes `Poc.lean`. The Lean file
constructs the corresponding CSLib epsilon-NFA, removes epsilon transitions,
then applies subset construction. Its final theorem composes CSLib's existing
language-equivalence theorems for those two transformations.

From this directory, run:

```sh
python generate_poc.py
lake update
lake build
```

An optional `check_with_pantograph.py` asks PyPantograph to load the generated
Lean module and resolve the proved theorem. Install PyPantograph separately in
the Python environment used for this experiment; it is not an app dependency.

The experiment pins Lean and CSLib at v4.35.0. The generated file is committed
so the Lean representation can also be inspected without running Python. This
is a single-regex adapter proof of concept, not yet a general exporter or a
proof that the bridge's arbitrary input serialization preserves semantics.
