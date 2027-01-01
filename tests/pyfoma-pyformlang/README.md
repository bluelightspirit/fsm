# PyFoma export test notes

These are interoperability checks for the generated PyFoma and Pyformlang scripts
and the API styles shown by the [PyFoma Getting Started guide](https://mhulden.github.io/pyfoma/get_started.html).

## What the formats mean

PyFoma provides a general weighted finite-state transducer, not separate
`MooreMachine` and `MealyMachine` classes. Its low-level transition tuples place
the input and output on each arc, so this is closest to a Mealy representation.
The guide's pictured/example transducer is a general relation: it allows two
different outputs for the same input from the same state, so it is not itself a
deterministic Mealy machine.

The app's Mealy labels use `input/output` (for example, `a/accept`) and export
to PyFoma `(input, output)` arc tuples. The [visual FSM designer](https://verbs.colorado.edu/~mahu0110/fsmdesign/)
exports Python source using `FST`, `State`, a numbered state dictionary,
`add_transition`, final states, and an alphabet; this app follows that API shape.
The app takes its initial state from the start arrow rather than inferring it
from a `q_0` label, and its own transition labels are not parsed as the visual
designer's colon-separated notation.

Moore exports put the destination state's output on each entry arc. A synthetic
state at index 0 emits the initial Moore output on an epsilon-input arc. NFA
exports preserve epsilon-input transitions; DFA, Moore, and Mealy exports use
the app's corresponding validated transition model. The editor supports two
PyFoma export modes: **unweighted** uses zero weights, while **weighted** exports
per-transition and final-state numeric weights. PyFoma's `State()` defaults its
final weight to infinity, so unweighted exports explicitly set final weights to
zero. Moore and Mealy exports include every output path, as Pyformlang does.
For weighted exports, only paths ending in an `accept` output use the editable
final-state weight; other stopping points use zero. A Mealy machine emits no
output on empty input; a Moore machine emits its initial state's output.
Weights are separate properties, not part of transition labels, so Mealy
`input/output` parsing remains unchanged. Pyformlang and the other machine
backends are unweighted; an export with non-zero weights is rejected rather
than losing them. Diagram exports show PyFoma-style weighted labels when
**Weighted PyFoma export** is enabled; the original label text is retained.

Pyformlang reserves the FST output token `epsilon` for empty output, so the
export rejects it as a literal output. PyFoma treats `.` as a wildcard and
uses `\.` for a literal dot. The export maps the diagram's `.` to that
token and rejects a separate backslash-dot symbol or a flag diacritic such as
`[[$A=x]]`, which PyFoma would otherwise interpret specially. PyFoma's
`apply()` renders the literal dot as `\.`; use a token list as input when
multi-character symbols need to remain distinct.

## Checks run

Environment: Python 3.11.9 and PyFoma 1.1.1, installed in a temporary
environment for testing.

1. **PyFoma guide-style weighted transducer.** Ran the low-level two-state
   example shape from the guide, including two same-input output alternatives,
   a return arc, and final weight. `generate("aaa", weights=True)` returned:

   ```text
   [('xax', 4.0), ('xay', 5.0), ('yax', 5.0), ('yay', 6.0)]
   ```

2. **Regex parser comparison.** Compared Pyformlang-style and PyFoma syntax
   for `(a|b)*abb` and `a(b|c)*`, in NFA and DFA modes, over all words up to
   length five. Both backends agreed on every tested word.

3. **Visual-designer label compatibility.** Built a PyFoma FST from the
   equivalent low-level labels `a:x/2.0, b:y` and `'':!/1.0`, with a `q_0`
   initial-state label and final weight `0.5`. The test confirmed the `q_0`
   initial-state pattern and assigned that node to PyFoma's initial state.
   PyFoma returned `x!` at weight `3.5` for input `a`, and `y!` at weight
   `1.5` for input `b`. This checks the label conventions against PyFoma; it
   does not mean the app imports that designer's source format.

Generated PyFoma and Pyformlang export scripts were also executed for NFA, DFA,
Moore, and Mealy models. Weighted PyFoma source preserves transition and final
weights; unweighted source explicitly sets final weights to zero. Install the project requirements with:

```bash
python -m pip install -r requirements.txt
```

Re-run the generated-machine and reserved-symbol cases with:

```bash
python -m unittest tests.test_transducer_exports -v
node --test tests/test_pyfoma_export.js
```
