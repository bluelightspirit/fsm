# Label symbol catalogs

`src/main/label_catalog.js` is generated from these pinned upstream data files
by running `python src/symbols/build_catalog.py`.

| Catalog | Pinned source | License |
| --- | --- | --- |
| LaTeX ↔ Unicode math | [latex3/unicode-math, `unicode-math-table.tex`](https://github.com/latex3/unicode-math/blob/2a9d3b48b7ab42cb84737f6cbd560d4519d0f50d/unicode-math-table.tex) | LPPL-1.3c |
| Lean 4 abbreviations | [leanprover/vscode-lean4, `abbreviations.json`](https://github.com/leanprover/vscode-lean4/blob/dead846a035f42dc13beb7619ac779538e6ddf6e/lean4-unicode-input/src/abbreviations.json) | Apache-2.0 |
| Typst symbols | [typst/codex, `sym.txt`](https://github.com/typst/codex/blob/6941f8dc808b103b8cbc9f237774f9a2074e388e/src/modules/sym.txt) | Apache-2.0 |

The corresponding license texts are in `src/symbols/licenses`. LaTeX and
Typst aliases that have a Unicode representation are mapped to that character;
reverse LaTeX aliases are deterministic but cannot be bijective. Lean input
aliases are accepted only after an explicit backslash, so ordinary words are
not rewritten. Abbreviations that place a cursor or insert a template are not
treated as single label symbols.
