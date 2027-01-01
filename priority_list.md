# FSM Designer priority list

## Complete

- LaTeX math-font selection and physical export sizing now follow the selected text font and editor size.
- LaTeX and Typst support IEEE conference two-column output alongside the existing one-column, APA, and Chicago profiles. Each editor page is a physical page with two columns; custom two-column output supports an inch-based gutter. Edge and per-column diagram margins stay local, while base margins govern paper text.
- PNG, SVG, and WebP exports can target one printable page/column or the full multi-page canvas including margins and gutters; PNG/WebP include a custom PPI option.
- Importing an exported diagram restores its explicit alphabet and machine type. `% fsm-data` / equivalent comments carry the alphabet and diagram settings through supported exports and imports.
- Pyformlang regex generation distinguishes native `PythonRegex` (Python syntax) from native textbook `Regex` syntax; Pyformlang exports preserve the native source-regex constructor when available.
- DOT export is available through the PyFoma- and Pyformlang-style paths.
- Alphabet and language/regex captions are independently shown, edited, dragged, and positioned. Both use the state font and size; the alphabet defaults to `Σ: {...}` and the language caption has no forced prefix.
- Labels support LaTeX, Typst, and Lean 4 / direct Unicode input, including common set, Greek, arrow, brace, and subscript symbols.
- Evaluated adding a LaTeX-to-Unicode dependency; retain the purpose-built [label parser](src/main/label.js) for its rich script layout and static-browser integration. MiTeX already handles LaTeX → Typst and Tylax handles Typst → LaTeX. The closest candidate, [@devhub-io/latex-to-unicode](https://www.npmjs.com/package/@devhub-io/latex-to-unicode), is MIT-licensed but newly released in July 2026, has no browser entry point, and returns flat Unicode text; revisit if concrete label cases exceed the current parser.
- Regex generation offers LaTeX, Typst, and Lean 4 / Unicode label styles; generated LaTeX and Typst math-only labels use `$...$` wrappers.
- Multiline state and transition labels are supported. LaTeX emits centered TikZ line breaks, Typst emits math line breaks, and Lean string literals escape newlines as `\n`; per-label escape interpretation is on by default and can be toggled off.
- Lean 4 export and checks use Lean core (`Init`) through PyPantograph; neither Mathlib nor CSLib is required. The footer notes this.
- PyFoma/Pyformlang examples and the existing state multi-select basics are implemented.
- Added a step-by-step NFA/DFA simulator with automatic ε-closure, input-token validation, previous/next/run controls, a trace, and active-state highlighting.
- Added separate Your FSMs and Examples tabs with the requested classic machines and 20 LMU PythonRegex examples that stay within backend and alphabet-field limits. Large examples ask before generation. The anchor patterns are omitted because `^`/`$` are literal here; `mi.....ft` exceeds the 512-state cap, and patterns producing literal comma or control-character alphabet symbols cannot be represented by the comma-delimited alphabet field.
- Audited FormalSketch's documented Greek-command and `_digit` shortcuts; both were already supported, along with broader set/operator/arrow mappings. Added shortcut regression tests rather than duplicating parser logic.
- Added all-FSM workspace JSON export/import below the FSM list. Import defaults to append; replace has an explicit choice and a second confirmation. Ctrl/Cmd-click or Select all supports confirmed bulk deletion, and the workspace retains one FSM.
- Machine properties help is reorganized into concise guidance and expandable regex, conversion, and Lean notes; PyFoma regex and CFG exports are clearly labeled.
- Regex-to-automaton-to-regex behavior is documented as language-preserving, not source-text-preserving: output is derived from the current graph with state elimination and can differ or be longer.
- Added native weighted PyFoma export while keeping unweighted PyFoma and unweighted Pyformlang distinct. Transition/final-state weights use separate fields (not `/`, reserved for Mealy input/output); non-zero weights are rejected by unweighted machine exporters.
- Added a persistent "Show live validation" preference at the top of Machine properties; diagnostics can be hidden while manual validation and export checks remain available.
- Finite automaton → grammar offers separate plain RLG, Pyformlang `CFG.from_text`, PyFoma `FST.rlg`, and Lean 4 outputs. Right-linear CFGs can convert back to finite machines/regex; arbitrary CFGs may be nonregular, so the general machine target is a PDA (Pyformlang `CFG.to_pda()`).
- Improved state alignment snapping to center/edge/tangent positions and expanded transition curves beyond three fixed route handles; Ctrl/Cmd+double-click adds or removes handles, while endpoint selection across page fragments remains intact.
- Compared [XState](https://stately.ai/docs/xstate/v5/parent-states) and [hierarchical state machines](https://www.w3.org/TR/scxml/) with the editor's flat NFA/DFA/Moore/Mealy and formal-export scope. Purely finite hierarchies can be flattened, though parallel regions can multiply the state space. XState also supports [context](https://stately.ai/docs/xstate/v5/context)-dependent [guards](https://stately.ai/docs/xstate/v5/guards), [actions](https://stately.ai/docs/xstate/v5/actions), and [actors](https://stately.ai/docs/xstate/v5/actors), adding data-dependent runtime behavior beyond plain automata. Recommendation: do not add an XState backend now; reconsider if hierarchical editing or executable statecharts become explicit goals.
- Investigated [Pynini/OpenFst](https://www.opengrm.org/twiki/bin/view/GRM/Pynini): Pynini exposes weighted FST, PDT, and MPDT operations, but its current docs/API show no dedicated SCFG abstraction (and SCFG must be clarified as stochastic or synchronous CFG before scoping). Building Pynini requires C++17 and OpenFst with the `grm` extensions; broad platform support is easiest through Conda, while PyPI wheels are platform-limited. Keep it out of core requirements unless a concrete PDA/SCFG use case justifies an optional native dependency.
- Verified [Pyformlang FST/indexed-grammar intersection](https://pyformlang.readthedocs.io/en/latest/modules/fst.html): `FST.intersection(IndexedGrammar)` returns an `IndexedGrammar` for the transducer's translations, not an FST; its construction has cubic loops in the number of FST states, so generated grammar size can grow quickly. Pyformlang's [NetworkX bridge](https://pyformlang.readthedocs.io/en/latest/modules/fst.html) round-trips its own `MultiDiGraph` format, but does not export or restore diagram coordinates. NetworkX is already a Pyformlang dependency; coordinate-preserving use would need a separate adapter.

## In Progress

- None currently.

## Incomplete

### Later / exploratory

- **Improve multi-select HCI for states and transition arrows.** Current marquee / Cmd-or-Ctrl+A selection moves selected states together, with attached arrows following their endpoints, but does not provide direct transition selection. Revisit the [Cjumamil/fsm commit `f91f592`](https://github.com/Cjumamil/fsm/commit/f91f59252e3e05474bb43dde004e505e7b657e47) for marquee and modifier-click selection of states and links, group movement, deletion, and highlighting.
  - Evaluate additive/toggle selection of an individual arrow with Ctrl/Cmd-click while keeping Shift-drag for drawing arrows.
  - Make selected states and links visually distinct, and keep group move/delete behavior predictable.
  - Decide explicitly whether an arrow follows when both endpoints move together, remains independently selectable, or supports a modifier to choose either behavior.
- Consider configurable state radius, colors, arrow sizes, and diagram scale, plus presentation-oriented landscape canvas sizes.
- Consider automatic curvature for bidirectional arrows.
- Review platform-specific Delete/Backspace shortcuts, especially macOS.
- Consider dependency citations and sample FSA/FST material in LaTeX/Typst exports.
- Personal workflow ideas: a WSL return-to-work helper and a copy/paste macro; not part of the FSM Designer feature scope.
