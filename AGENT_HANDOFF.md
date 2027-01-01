# FSM Project — Coding Agent Handoff

**Repository:** `bluelightspirit/fsm`  
**Working branch:** `my-main`  
**Last verified commit:** `9c2c3eb`  
**Remote:** `origin/my-main`  
**Last verified working-tree state:** Clean  
**Handoff date:** November 16, 2026

## 1. Instructions for the next agent

You are continuing an existing project with substantial prior AI-assisted development.

Before modifying anything:

1. Read this document and the README.
2. Inspect the current implementations and tests.
3. Verify the Git status and recent history.
4. Identify which implementation files are responsible for each reported test failure.
5. Do not assume that README descriptions of work in progress are still accurate.
6. Do not rewrite functioning features just because you would have designed them differently.

Preserve existing functionality, especially multi-page support, margin handling, LaTeX/Typst exports, and Lean integration.

Do not use destructive Git operations or overwrite existing work without permission.

## 2. Repository state

Last verified using:

```bash
git status --short
git diff --stat
git diff --cached --stat
git log -8 --oneline
```

The working tree was clean. No staged, unstaged, or untracked changes were reported.

Recent commits:

| Commit | Description |
|---|---|
| `9c2c3eb` | Update AI usage note for transparency |
| `b598977` | Add clean install verification script |
| `eabca77` | Update generated browser bundle |
| `0335f08` | Fix automataCreateWorkspace to use per-page margins and actual row count |
| `4602845` | Add independent per-page margin controls and export support |
| `e8563b8` | Update README with clarifications |
| `f8fb143` | Add update 4 on pyformlang and pypantograph integration |
| `25befb4` | Document current work in progress |

Local `HEAD` and `origin/my-main` both pointed to `9c2c3eb`.

### Important generated-file rule

`www/fsm.js` is generated from the JavaScript source tree.

- Do not edit it manually.
- `src/python/server.py` is the normal development entry point.
- It invokes `src/python/build.py` and automatically rebuilds when JavaScript source files change.
- `src/python/build.py` concatenates JavaScript files from `src/`.

The generated bundle was committed separately in `eabca77`. Its contents were previously verified to be reproducible from the source tree.

## 3. Project purpose and architecture

This project is a browser-based finite state machine and deterministic finite state transducer designer.

It originated from Evan Wallace's FSM designer and incorporates work from the Moeein Aali fork.

The project uses:

- Vanilla JavaScript for the browser editor.
- Python for the server and automata conversion.
- Pyformlang for Python-style regular expressions.
- A project-specific formal regular-expression parser and Thompson construction.
- Lean 4 and PyPantograph for optional formal checking.

The project is intended to create paper-sized automata diagrams with explicit page dimensions and margins, rather than an unlimited canvas.

### Important files

| File | Responsibility |
|---|---|
| `src/python/server.py` | Development server and API |
| `src/python/build.py` | Generates `www/fsm.js` |
| `src/python/automata_integration.py` | Python automata and regex integration |
| `src/python/classic_regex.py` | Formal regex parser |
| `src/python/thompson_port.py` | Thompson epsilon-NFA construction |
| `src/python/lean_integration.py` | Lean checking of drawn automata |
| `src/python/lean_regex_check.py` | Python-versus-Lean regex verification |
| `scripts/measure_margins.py` | Measures exported PDF margins |
| `src/main/fsm.js` | Main editor logic |
| `src/main/pages.js` | Page management and printable layout |
| `src/main/automata.js` | Automata analysis and generation |
| `src/main/save.js` | Persistence |
| `src/export_as/latex.js` | LaTeX/TikZ export |
| `src/export_as/typst.js` | Typst/CeTZ export |
| `src/export_as/svg.js` | SVG export |
| `www/index.html` | Browser UI shell |
| `www/fsm.js` | Generated JavaScript bundle |

## 4. Recently completed work

### 4.1 Independent per-page margins

Commit: `4602845`

Files modified:

- `src/main/pages.js`
- `src/main/fsm.js`
- `src/main/save.js`
- `src/export_as/svg.js`
- `src/export_as/latex.js`
- `src/export_as/typst.js`

Purpose:

- Independent margins for individual pages.
- Margin persistence and integration with existing workspace behavior.
- Support for margins in exports.
- Integration with existing page and editor functionality.

This is committed work. Do not remove it during unrelated refactoring.

### 4.2 Automata layout correction

Commit: `0335f08`

Files modified:

- `src/main/automata.js`
- `src/main/pages.js`

Purpose:

- Generated automata use per-page margins.
- Layout accounts for the actual number of occupied rows rather than assuming a fixed row count.

The user manually tested this fix and reported that it worked.

### 4.3 Generated browser bundle

Commit: `eabca77`

File:

- `www/fsm.js`

The bundle was updated separately from the source implementation. Its reproducibility from the source tree was previously checked.

### 4.4 Clean-install verification

Commit: `b598977`

File:

- `scripts/clean_install_check.sh`

The script supports:

```bash
scripts/clean_install_check.sh
scripts/clean_install_check.sh --remote
scripts/clean_install_check.sh --remote --lean
```

It creates a temporary clone and Python virtual environment, installs requirements, builds the application, and runs tests.

Local mode tests committed changes only. Remote mode clones the GitHub default branch, which may differ from the development branch.

### 4.5 README transparency update

Commit: `9c2c3eb`

Documents the use of Claude Code, ChatGPT, Gemini, Codex, and other AI tools in project development.

## 5. Current features described by the README

These are documented project capabilities. The next agent should inspect the implementation before making claims about every edge case.

### Editor

- Multiple FSM workspaces.
- Individual FSM persistence through localStorage.
- Undo/redo.
- Automatic saving.
- Light, dark, and automatic themes.
- States, transitions, accept states, self-loops, and start arrows.
- Editable labels and styling.

### Paged output

- US Letter and A4.
- IEEE Conference, Chicago, MLA, APA, and custom margin presets.
- Per-page margin controls.
- PNG, SVG, LaTeX/TikZ, and Typst/CeTZ exports.
- Paper-page or full-diagram exports.
- Standalone and embeddable exports.
- Flowing document export for LaTeX and Typst, including prose after an FSM.

### Automata functionality

- DFA and NFA validation.
- Determinism and completeness checks.
- Reachability and dead-state analysis.
- Missing-transition and epsilon-transition checks.
- NFA-to-DFA subset construction.
- Regular right-linear grammar display.
- Grammar-to-regex conversion.
- Python-style and formal-theory regex-to-automaton conversion.

### Lean integration

- Check with Lean.
- Verify with Lean.
- Optional installation through `requirements-lean.txt`.

## 6. IMPORTANT: current test failures

The following tests were run on November 16, 2026.

### Standard suite

Command:

```bash
python3 -m unittest discover -s tests -t . -v
```

Result:

- 25 tests discovered.
- 21 passed.
- 1 failed.
- 3 skipped because optional Lean checks were not enabled.

Failure:

```text
test_character_classes_stay_small
```

Location:

`tests/test_regex_conversion.py`, line 112.

Expected:

```python
self.assertLessEqual(len(nfa["nodes"]), 8)
```

Actual:

```text
AssertionError: 160 not less than or equal to 8
```

The test expects `\d` to be represented as one symbol rather than expanded into ten branches.

The README currently says that Python-style `\d` and the literal letter `d` share an edge label, producing an ambiguous diagram when mixed.

**Required investigation:**

1. Inspect `tests/test_regex_conversion.py`.
2. Inspect the Python-style regex conversion in `automata_integration.py`.
3. Determine why `\d` generates 160 nodes.
4. Establish whether the test describes intended behavior or whether the implementation has regressed.
5. Reconcile the README with the actual supported behavior.

Do not simply weaken the test to make the suite pass.

### Optional Lean suite

Command:

```bash
FSM_TEST_LEAN=1 python3 -m unittest tests.test_lean_optional -v
```

Result:

- 3 tests discovered.
- 1 passed.
- 1 failed.
- 1 errored.

Passing test:

```text
test_check_with_lean_button_reports_the_real_verdict
```

Failing test:

```text
test_formal_regex_construction_nfa_and_dfa
```

Erroring test:

```text
test_wrong_claims_are_rejected
```

Both failures involve this import:

```python
from automata_integration import _build_theory_nfa, _determinize_theory
```

The error is:

```text
ImportError: cannot import name '_determinize_theory'
from 'automata_integration'
```

Location:

`lean_regex_check.py`, line 290.

The relevant functions are:

- `_python_dfa`
- `build_dfa_verification_source`
- `_build_theory_nfa`
- `_determinize_theory`

**Required investigation:**

1. Inspect `automata_integration.py` and `lean_regex_check.py`.
2. Determine whether `_determinize_theory` was renamed, removed, or replaced.
3. Check whether another determinization implementation already exists.
4. Restore a consistent API or update the caller to the intended implementation.
5. Check that the generated Lean source still represents the intended construction.
6. Rerun all three optional Lean tests.

Do not assume the Lean toolchain itself is broken. The reported failure is currently an import/API mismatch.

### Test result summary

| Test | Result |
|---|---|
| Python regex equivalence | Pass |
| Character-class NFA size | Fail |
| DFA determinism/completeness | Pass |
| Formal regex construction | Pass |
| Python-style regex construction | Pass |
| Server smoke tests | Pass |
| Lean drawn-automaton check | Pass |
| Lean regex construction verification | Fail |
| Lean wrong-claim rejection | Error |

These are the latest verified test results. No later successful test run has been established.

## 7. Documentation inconsistencies

The README contains historical work-in-progress notes and current feature descriptions that do not always agree.

For example:

- Earlier WIP notes describe flowing text after an FSM as unfinished.
- The current Features section describes flowing LaTeX/Typst document export as implemented.
- Earlier notes discuss independent margins as planned work.
- The recent commits implement per-page margin controls and export support.

Treat the current implementation and tests as authoritative. Update historical notes only when necessary; do not erase useful project history merely to make the README shorter.

## 8. Planned and unfinished work

The following items are mentioned in project documentation and prior discussions. They should not be treated as completed without inspecting the code.

### Pyformlang and PyPantograph integration

The user wants a better bridge between Pyformlang and PyPantograph.

The intention is to use Pyformlang consistently for Python-side automata and computer-theory functionality while using Lean for formal checking.

Investigate:

- Which constructions currently use Pyformlang.
- Which use project-specific implementations.
- Whether the Python and Lean constructions agree.
- Whether a consistent API can be established without breaking existing behavior.

### Lean verification

The user has considered making Lean mandatory rather than optional, but this is a design decision, not a completed change.

Do not remove optional Lean support without explicit approval.

### Formal correctness

The user wants stronger confidence that Python and Lean constructions agree with mathematical expectations.

Potential work includes:

- Comparing generated automata with independently constructed examples.
- Proving language equivalence where appropriate.
- Testing edge cases.
- Ensuring that DFA completion and sink-state handling are documented accurately.

The existing README explicitly states that the current Verify feature checks agreement between implementations, not a universal proof that the construction preserves the language.

### Sample export documents

Potential future work:

- Sample `.tex` files.
- Sample `.typ` files.
- Reproducible margin and import tests.

### Other possible extensions

The README mentions:

- IEEE two-column support.
- Typst labels.
- Bulk selection and deletion of FSMs.
- FSM search.
- Graphviz `.dot` export.
- WebP export.
- PDF export.
- Nondeterministic finite-state transducers.
- Büchi automata.

These are ideas or requests, not verified implemented features.

Do not begin these extensions before addressing existing test failures and integration issues.

## 9. Development and testing commands

Install normal dependencies:

```bash
python3 -m pip install -r requirements.txt
```

Start the development server:

```bash
python3 src/python/server.py
```

Default address:

```text
http://localhost:8000
```

Run standard tests:

```bash
python3 -m unittest discover -s tests -t . -v
```

Run optional Lean tests:

```bash
python3 -m pip install -r requirements-lean.txt
FSM_TEST_LEAN=1 python3 -m unittest tests.test_lean_optional -v
```

Run clean-install test:

```bash
scripts/clean_install_check.sh
```

Run remote default-branch test:

```bash
scripts/clean_install_check.sh --remote
```

Run remote Lean test:

```bash
scripts/clean_install_check.sh --remote --lean
```

The clean-install script tests committed state, not arbitrary uncommitted changes.

## 10. Recommended next steps

Priority 1 — Preserve and understand the current state.

- Verify Git status.
- Read the relevant implementation files.
- Do not overwrite generated or committed work.
- Establish which code is responsible for the test failures.

Priority 2 — Fix the missing determinization API.

- Investigate `_determinize_theory`.
- Resolve the `lean_regex_check.py` import mismatch.
- Rerun the optional
