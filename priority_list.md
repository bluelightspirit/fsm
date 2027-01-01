# FSM Designer priority list

## Complete

- LaTeX math-font selection and physical export sizing now follow the selected text font and editor size.
- LaTeX and Typst support IEEE conference two-column output alongside the existing one-column, APA, and Chicago profiles. Each editor page is a physical page with two columns; custom two-column output supports an inch-based gutter. Edge and per-column diagram margins stay local, while base margins govern paper text.
- PNG, SVG, and WebP exports can target one printable page/column or the full multi-page canvas including margins and gutters; PNG/WebP include a custom PPI option.
- Importing an exported diagram restores its explicit alphabet and machine type. `% fsm-data` / equivalent comments carry the alphabet and diagram settings through supported exports and imports.
- Pyformlang regex generation distinguishes native `PythonRegex` (Python syntax) from native textbook `Regex` syntax; Pyformlang exports preserve the native source-regex constructor when available.
- DOT export is available through the PyFoma- and Pyformlang-style paths.
- Alphabet and language/regex captions are independently shown, edited, dragged, and positioned. Both use the state font and size; the alphabet defaults to `Σ: {...}` and the language caption has no forced prefix.
- Labels support LaTeX, Typst, and Lean 4 / direct Unicode input, with pinned UnicodeMath, Typst Codex, and Lean abbreviation catalogs bridged through Unicode. Supplementary-plane symbols and non-bijective aliases are handled; source revisions and licenses are documented in [the symbol-catalog notes](src/symbols/README.md).
- The style panel supports state radius, state/arrow colors, arrowhead size, and saved diagram scale, plus separate view-only zoom. Presentation presets include landscape Letter/A4 and 4:3/16:9/16:10 slides arranged left to right, with horizontal canvas controls.
- Optional Beamer (TikZ) and Touying (CeTZ) documents export one editor page per slide. Touying slide documents currently require a one-column margin profile.
- Evaluated adding a LaTeX-to-Unicode dependency; retain the purpose-built [label parser](src/main/label.js) for its rich script layout and static-browser integration. MiTeX already handles LaTeX → Typst and Tylax handles Typst → LaTeX. The closest candidate, [@devhub-io/latex-to-unicode](https://www.npmjs.com/package/@devhub-io/latex-to-unicode), is MIT-licensed but newly released in July 2026, has no browser entry point, and returns flat Unicode text; revisit if concrete label cases exceed the current parser.
- Regex generation offers LaTeX, Typst, and Lean 4 / Unicode label styles; generated LaTeX and Typst math-only labels use `$...$` wrappers.
- Multiline state and transition labels are supported. LaTeX emits centered TikZ line breaks, Typst emits math line breaks, and Lean string literals escape newlines as `\n`; per-label escape interpretation is on by default and can be toggled off.
- Lean 4 export and checks use Lean core (`Init`) through PyPantograph; neither Mathlib nor CSLib is required. The footer notes this.
- PyFoma/Pyformlang examples and the existing state multi-select basics are implemented.
- Added a step-by-step NFA/DFA simulator with automatic ε-closure, input-token validation, previous/next/run controls, a trace, and active-state highlighting.
- Added separate Your FSMs and Examples tabs with five classic machines and 20 LMU PythonRegex examples that stay within backend and alphabet-field limits. The Examples tab has a setup guide for label style, suggested/NFA/DFA output, regex syntax, and custom regex generation. Curated regexes use PythonRegex; custom expressions can use any supported syntax. The anchor patterns are omitted because `^`/`$` are literal here; `mi.....ft` exceeds the 512-state cap, and patterns producing literal comma or control-character alphabet symbols cannot be represented by the comma-delimited alphabet field.
- Audited FormalSketch's documented Greek-command and `_digit` shortcuts; both were already supported, along with broader set/operator/arrow mappings. Added shortcut regression tests rather than duplicating parser logic.
- Added all-FSM workspace JSON export/import below the FSM list. Import defaults to append; replace has an explicit choice and a second confirmation. Ctrl/Cmd-click or Select all supports confirmed bulk deletion, and the workspace retains one FSM.
- Machine properties help is reorganized into concise guidance and expandable regex, conversion, and Lean notes; PyFoma regex and CFG exports are clearly labeled.
- Regex-to-automaton-to-regex behavior is documented as language-preserving, not source-text-preserving: output is derived from the current graph with state elimination and can differ or be longer.
- Added native weighted PyFoma export while keeping unweighted PyFoma and unweighted Pyformlang distinct. Transition/final-state weights use separate fields (not `/`, reserved for Mealy input/output); non-zero weights are rejected by unweighted machine exporters.
- Added a persistent "Show live validation" preference at the top of Machine properties; diagnostics can be hidden while manual validation and export checks remain available.
- Finite automaton → grammar offers separate plain RLG, Pyformlang `CFG.from_text`, PyFoma `FST.rlg`, and Lean 4 outputs. Right-linear CFGs can convert back to finite machines/regex; arbitrary CFGs may be nonregular, so the general machine target is a PDA (Pyformlang `CFG.to_pda()`).
- Improved state alignment snapping to center/edge/tangent positions and expanded transition curves beyond three fixed route handles; Ctrl/Cmd+double-click adds or removes handles, while endpoint selection across page fragments remains intact.
- New opposite-direction arrows curve apart automatically, including in generated diagrams; manually shaped curves and previously saved diagrams are preserved.
- Reviewed Delete/Backspace shortcuts: forward Delete and Cmd/Ctrl+Backspace delete selections; Backspace edits labels while typing and otherwise deletes selections, including from selection checkboxes. Help explains the Mac Delete key and Fn+Delete.
- Considered dependency citations and FSA/FST export examples: keep bibliography entries and sample prose out of ordinary exports because citation requirements and paper content belong to the author. The exports already declare their rendering dependencies; Typst pins CeTZ and conditionally MiTeX, Touying, or Charged IEEE. Existing [LaTeX](tests/fixtures/paper-margins/margintesting3_ieee_sample.tex) and [Typst](tests/fixtures/paper-margins/margintesting3_ieee_sample.typ) fixtures show an automaton with surrounding text, but there is no corresponding FST paper example. If pursued, provide separate examples and optional citation guidance rather than injecting them into every diagram.
- Compared [XState](https://stately.ai/docs/xstate/v5/parent-states) and [hierarchical state machines](https://www.w3.org/TR/scxml/) with the editor's flat NFA/DFA/Moore/Mealy and formal-export scope. Purely finite hierarchies can be flattened, though parallel regions can multiply the state space. XState also supports [context](https://stately.ai/docs/xstate/v5/context)-dependent [guards](https://stately.ai/docs/xstate/v5/guards), [actions](https://stately.ai/docs/xstate/v5/actions), and [actors](https://stately.ai/docs/xstate/v5/actors), adding data-dependent runtime behavior beyond plain automata. Recommendation: do not add an XState backend now; reconsider if hierarchical editing or executable statecharts become explicit goals.
- Investigated [Pynini/OpenFst](https://www.opengrm.org/twiki/bin/view/GRM/Pynini): Pynini exposes weighted FST, PDT, and MPDT operations, but its current docs/API show no dedicated SCFG abstraction (and SCFG must be clarified as stochastic or synchronous CFG before scoping). Building Pynini requires C++17 and OpenFst with the `grm` extensions; broad platform support is easiest through Conda, while PyPI wheels are platform-limited. Keep it out of core requirements unless a concrete PDA/SCFG use case justifies an optional native dependency.
- Verified [Pyformlang FST/indexed-grammar intersection](https://pyformlang.readthedocs.io/en/latest/modules/fst.html): `FST.intersection(IndexedGrammar)` returns an `IndexedGrammar` for the transducer's translations, not an FST; its construction has cubic loops in the number of FST states, so generated grammar size can grow quickly. Pyformlang's [NetworkX bridge](https://pyformlang.readthedocs.io/en/latest/modules/fst.html) round-trips its own `MultiDiGraph` format, but does not export or restore diagram coordinates. NetworkX is already a Pyformlang dependency; coordinate-preserving use would need a separate adapter.

## In Progress

- None currently.

## Incomplete

### Validation and core conversions

- **Audit validation and Lean checks** for DFA, NFA, Moore, Mealy, regex, and regular grammars. Compare valid and invalid cases across the editor, Pyformlang, PyFoma, and Lean where their models overlap; document what each check proves and add regressions for discrepancies. Consider whether Lean should remain optional or ever gate Python validation; do not assume agreement alone proves correctness.
- **Test conversions between acceptors and transducers.** Define the intended language or input/output semantics for each DFA/NFA/Mealy/Moore conversion, including empty input and outputs; compare against hand-worked examples and relevant Pyformlang/PyFoma FST behavior. Reject or explain conversions that cannot preserve the intended behavior.
- **Exercise regular-grammar conversions end to end.** Test right-linear grammar → automaton → regex and automaton → grammar across the available representations, including epsilon and empty-language cases. Investigate ways to recognize supported regular forms without assuming arbitrary CFG regularity can always be decided.
- **Expand regex backend comparisons.** Build on [the existing comparison harness](tests/pynini-pyfoma-pyformlang-lean4-automata_lib/regex_matrix_harness.py) and [LMU examples](https://cs.lmu.edu/~ray/notes/regex/) to compare supported Pyformlang, PyFoma, Lean, and optionally [Pynini](https://github.com/kylebgorman/pynini) and [automata-lib](https://github.com/caleb531/automata) cases. Check accepted and rejected words, unsupported syntax, resource limits, and state/transition counts; distinguish syntax differences and structural size from language correctness.
- **Assess regex-generated graph size.** Measure Pyformlang and PyFoma outputs on equivalent inputs; investigate optional simplification or DFA minimization while preserving language and reporting tradeoffs.
- **Consider an epsilon-free NFA output option.** Regex-generated NFAs currently include epsilon transitions; evaluate epsilon elimination, language equivalence, graph growth, and how the option should be presented alongside epsilon-NFA and DFA output.

### Labels, examples, and paper output

- Extend [LaTeX/Typst label fixtures](tests/typst_latex_labels/README.md) with automated round-trip and compile checks for representative LaTeX, Typst, and Unicode labels, including multiline and subscripts; report unsupported converter cases.
- Add editable Mealy and Moore examples to the existing Examples tab, with meaningful input/output labels and expected behavior.
- Verify LaTeX/Typst paper export with text before and after the diagram, custom first/last-page margins, multiple pages, and IEEE two-column output. Build on the existing paper-margin fixtures and measure rendered output where practical.
- Evaluate LuaLaTeX compilation and accessible PDF output, including PDF/UA-2 where feasible, using [the University of Utah guidance](https://www.math.utah.edu/accessibility/latex-generated-pdfs.php). Test an actual exported PDF with an accessibility validator; choosing a TeX engine alone does not establish conformance.
- Update historical README status notes and shortcut descriptions against the current implementation and tracker, without presenting older unverified reports as current defects.

### Later / exploratory

- **Improve multi-select HCI for states and transition arrows.** Marquee, Cmd/Ctrl-click selection, and group deletion are already available; compare the interaction with the [Cjumamil/fsm commit `f91f592`](https://github.com/Cjumamil/fsm/commit/f91f59252e3e05474bb43dde004e505e7b657e47).
  - Review selection highlighting and group move/delete behavior for clarity.
  - Decide explicitly whether an arrow follows when both endpoints move together, remains independently selectable, or supports a modifier to choose either behavior.
- Consider separate LaTeX/Typst FST paper examples and optional dependency citation guidance.
- Consider searching the Your FSMs list as workspaces grow.
- Evaluate nondeterministic FST editing and export, including input/output tapes, epsilon transitions, and weights; clarify how this differs from the existing deterministic Mealy/Moore modes. See the [UCSD FST notes](https://cseweb.ucsd.edu/classes/sp13/cse105-b/LecFST.pdf).
- Scope separate PDA/CFG, linear-bounded automaton, Turing machine, and indexed-grammar work before proposing a new tab or project; verify each formal model and available library support rather than assuming it is a regular-language feature.
- Consider Büchi automata as an omega-word acceptance model, separate from ordinary finite-word machines.
- Explore a PyFoma-style code/regex workflow that produces paper-sized diagrams, including the precise epsilon and literal-quote conventions and safe handling of user-supplied code.
- Investigate direct PDF export options (page selection, multipage output, and rendering backend), and later Pandoc/ConTeXt/Word interoperability, without replacing existing LaTeX/Typst exports.
- Consider Rocq or Agda verification integrations only after identifying a concrete need beyond the existing Lean/PyPantograph checks.
- Personal workflow ideas: a WSL return-to-work helper and a copy/paste macro; not part of the FSM Designer feature scope.
