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
- Machine properties help is reorganized into concise guidance and expandable regex, conversion, and Lean notes; PyFoma regex and CFG exports are clearly labeled.
- Regex-to-automaton-to-regex behavior is documented as language-preserving, not source-text-preserving: output is derived from the current graph with state elimination and can differ or be longer.
- Added native weighted PyFoma export while keeping unweighted PyFoma and unweighted Pyformlang distinct. Transition/final-state weights use separate fields (not `/`, reserved for Mealy input/output); non-zero weights are rejected by unweighted machine exporters.
- Added a persistent "Show live validation" preference at the top of Machine properties; diagnostics can be hidden while manual validation and export checks remain available.
- Finite automaton → grammar offers separate plain RLG, Pyformlang `CFG.from_text`, PyFoma `FST.rlg`, and Lean 4 outputs. Right-linear CFGs can convert back to finite machines/regex; arbitrary CFGs may be nonregular, so the general machine target is a PDA (Pyformlang `CFG.to_pda()`).
- Improved state alignment snapping to center/edge/tangent positions and expanded transition curves beyond three fixed route handles; Ctrl/Cmd+double-click adds or removes handles, while endpoint selection across page fragments remains intact.

## In Progress

- None currently.

## Incomplete

### Later / exploratory

- **Improve multi-select HCI for states and transition arrows.** Current marquee / Cmd-or-Ctrl+A selection moves selected states together, with attached arrows following their endpoints, but does not provide direct transition selection. Revisit the [Cjumamil/fsm commit `f91f592`](https://github.com/Cjumamil/fsm/commit/f91f59252e3e05474bb43dde004e505e7b657e47) for marquee and modifier-click selection of states and links, group movement, deletion, and highlighting.
  - Evaluate additive/toggle selection of an individual arrow with Ctrl/Cmd-click while keeping Shift-drag for drawing arrows.
  - Make selected states and links visually distinct, and keep group move/delete behavior predictable.
  - Decide explicitly whether an arrow follows when both endpoints move together, remains independently selectable, or supports a modifier to choose either behavior.
- Investigate Pynini/OpenFst PDT and SCFG features before adding them; assess complexity and dependencies.
- Investigate Pyformlang FST intersection with indexed grammars and coordinate/NetworkX interoperability.
- Compare XState and hierarchical state machines with the current finite-state scope before considering another backend.
- Add more simulation/examples and broader symbol coverage; FormalSketch is a useful reference.
- Consider configurable state radius, colors, arrow sizes, and diagram scale, plus presentation-oriented landscape canvas sizes.
- Consider automatic curvature for bidirectional arrows.
- Review platform-specific Delete/Backspace shortcuts, especially macOS.
- JSON import/export is low priority; existing diagram exports embed `fsm-data`, and general JSON import was previously undecided.
- Consider dependency citations and sample FSA/FST material in LaTeX/Typst exports.
- Personal workflow ideas: a WSL return-to-work helper and a copy/paste macro; not part of the FSM Designer feature scope.
