# Typst / LaTeX label fixtures

These fixtures document and check common math label syntax used by the FSM
exporters. They are representative cases, not a complete converter test suite.

## Fixtures

- `latex_labels.tex` compiles the LaTeX forms used for common labels.
- `typst_native_labels.typ` compiles the native Typst forms used by labels.
- `typst_mitex_labels.typ` compiles LaTeX label source through MiTeX, matching
  the LaTeX-label path used by the Typst exporter.
- `label_roundtrip.mjs` exercises the real label parser, Tylax converter, and
  LaTeX/Typst exporters with single-line and multiline state/transition labels.
  It checks subscripts and symbols in LaTeX, Typst, and Unicode modes, compiles
  both exports, and checks extracted PDF text. The parser round trip compares
  labels via LaTeX, ignoring whitespace; MiTeX renders rather than producing
  editable Typst source, so this is not a general bidirectional equivalence test.
- `www/tests/tylax-smoke-test.html` exercises the Tylax WebAssembly converter on
  representative Typst math labels after the app's WASM build has run.

Run `pdflatex latex_labels.tex`, `typst compile typst_native_labels.typ`, and
`typst compile typst_mitex_labels.typ` from this directory. Typst may need
network access the first time to fetch the CeTZ and MiTeX packages.

For the automated checks, install XeLaTeX, Typst, and `pdftotext`, and make the
Tylax WASM files available as described below. Then run from the repository root:

```bash
node tests/typst_latex_labels/label_roundtrip.mjs
```

The script requires CeTZ 0.4.2 and MiTeX 0.2.8 in Typst's package cache.
The editor converts ordinary Typst `vec(a,b)` calls into parenthesized LaTeX
matrices before passing them through Tylax, including nested vectors. Named
vector options, comments and raw text inside vectors are not supported for LaTeX export:
the export reports an error instead of silently changing them. Other Tylax and
MiTeX constructs can still have conversion limitations.

When typst-py or the local server is unavailable, simple fractions such as
`frac(a,b)` can use a Tylax/KaTeX browser preview if both dependencies are
available. This is an approximation, not a Typst syntax check; the validator
continues to report the unavailable compiler. More complex fractions still
use the lightweight text renderer. Native Typst export preserves the source.

Unicode Greek letters including `α` are mapped to standard LaTeX commands for
MiTeX; the round-trip fixture compiles representative letters and variants.

## Local Tylax setup

Install Rust, the `wasm32-unknown-unknown` target, and `wasm-pack` (for example,
`cargo install wasm-pack`). From the FSM repository root, clone the upstream
Tylax source into a temporary directory and build only its browser package into
the app's ignored `www/vendor/tylax` output directory:

```bash
TYLAX_TMP="$(mktemp -d)"
git clone https://github.com/scipenai/tylax "$TYLAX_TMP/tylax"
wasm-pack build --manifest-path "$TYLAX_TMP/tylax/Cargo.toml" --target web --out-dir "$PWD/www/vendor/tylax" --features wasm --no-default-features
```

The Tylax source stays in the temporary directory; only the generated WASM
files are placed in this app, and that output directory is ignored by Git.
Then start `python src/python/server.py` and open
`http://localhost:8000/tests/tylax-smoke-test.html`.
Run `node tests/typst_latex_labels/tylax_node_smoke.mjs` from the repository
root for automated conversion checks. GitHub Pages builds this WASM module
automatically.

The app integrates MiTeX for LaTeX labels exported to Typst and Tylax for
Typst labels exported to LaTeX. The paired examples show common math notation;
each converter may have unsupported edge cases.

| Meaning | LaTeX label | Typst label |
| --- | --- | --- |
| Epsilon | `\epsilon` | `$epsilon$` |
| Set difference | `\Sigma \setminus \{3\}` | `$Sigma without {3}$` |
| Greek subscript | `\alpha_0^2` | `$alpha_0^2$` |
| Fraction | `\frac{a+b}{c}` | `$frac(a+b,c)$` |
| Square root | `\sqrt{x}` | `$sqrt(x)$` |
| Cube root | `\sqrt[3]{x}` | `$root(3,x)$` |

