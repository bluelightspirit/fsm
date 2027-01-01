# Typst / LaTeX label fixtures

These compile-ready fixtures document and smoke-check common math label syntax
used by the FSM exporters. They are a small manual regression set, not an
automated test suite.

## Fixtures

- `latex_labels.tex` compiles the LaTeX forms used for common labels.
- `typst_native_labels.typ` compiles the native Typst forms used by labels.
- `typst_mitex_labels.typ` compiles LaTeX label source through MiTeX, matching
  the LaTeX-label path used by the Typst exporter.
- `www/tests/tylax-smoke-test.html` exercises the Tylax WebAssembly converter on
  representative Typst math labels after the app's WASM build has run.

Run `pdflatex latex_labels.tex`, `typst compile typst_native_labels.typ`, and
`typst compile typst_mitex_labels.typ` from this directory. Typst may need
network access the first time to fetch the CeTZ and MiTeX packages.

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

