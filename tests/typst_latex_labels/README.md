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

Install Rust, the `wasm32-unknown-unknown` target, and `wasm-pack`, then run
these commands from the repository root:

```powershell
git clone https://github.com/scipenai/tylax third_party/tylax
Push-Location third_party/tylax
wasm-pack build --target web --out-dir ../../www/vendor/tylax --features wasm --no-default-features
Pop-Location
```

Then start `python server.py` and open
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

