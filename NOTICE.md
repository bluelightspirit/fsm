# Third-party notices

This project is released under the MIT license (see the header in `src/_license.js`). This file lists the
third-party software and references it relates to, and how each one is used. It is information for readers,
not legal advice.

## Part of this repository

| Component | License | Notes |
|---|---|---|
| **FSM Designer** by Evan Wallace | MIT | Copyright © 2010 Evan Wallace. This project is a fork; the original notice is kept in `src/_license.js`. |
| Multi-FSM workspaces, undo/redo, theming, refreshed UI by Moeein Aali | MIT | From the fork this repository builds on ([MoeeinAali/fsm](https://github.com/MoeeinAali/fsm)). |
| pako 1.0.11 | MIT and zlib | Bundled in `www/vendor/pako/` for lossless workspace storage compression; its license is included there. |

## Browser image encoders (included in built assets)

The image-codec build bundles jSquash (Apache-2.0), gifenc, UPNG.js, UTIF.js, and pako (MIT).
Its AVIF WebAssembly contains libavif 1.0.1, libaom 3.7.0, and libwebp's libsharpyuv.
Its JPEG XL WebAssembly contains libjxl 0.13.0, Brotli, Highway, and skcms. Their license and
applicable patent notices are included in `licenses/image-codecs/`; the build copies them and
the npm packages' licenses into `www/vendor/image-codecs/licenses/` for redistribution.

## Browser math preview (included in built assets)

KaTeX and html2canvas are MIT-licensed. The math-preview build copies their licenses to
`www/vendor/katex/` along with the browser assets and embedded KaTeX fonts.

## Used, but not included (installed separately)

| Component | License | How it is used |
|---|---|---|
| **PyPantograph** (Stanford Centaur) | Apache-2.0 | Powers the "Check with Lean" and "Verify with Lean" buttons. `requirements-lean.txt` installs it from GitHub at tag `v0.3.15`; `src/python/lean_integration.py` and `src/python/lean_regex_check.py` call its Python API (`pantograph.Server`). No PyPantograph code is copied into this repository. |
| **Pyformlang** | MIT | `requirements.txt` installs it; `src/python/automata_integration.py` uses `PythonRegex` for Pyformlang-style regexes, and generated export scripts use its finite-automaton and FST APIs. No Pyformlang code is copied into this repository. |
| **PyFoma** | Apache-2.0 | `requirements.txt` installs it; `src/python/automata_integration.py` uses `FST.re` for the PyFoma-style regex syntax. Generated scripts use its public `FST` and `State` APIs. No PyFoma code is copied into this repository. |
| **Lean 4** | Apache-2.0 | Installed by you through [elan](https://github.com/leanprover/elan); PyPantograph runs it. The Lean source this project sends for checking (embedded in `src/python/lean_regex_check.py`) was written for this project. |
| **typst-py / Typst** | Apache-2.0 | Optional Python binding used by the local server for Typst math label validation and preview. |

PyPantograph and Lean are not redistributed here, so their license texts and NOTICE files are not shipped with this
repository. **If you redistribute them together with this project** (for example in a container image or an
installer), the Apache-2.0 terms apply to those copies: include the Apache-2.0 license text and any NOTICE file
that comes with them. Apache-2.0 and MIT can be combined this way; each component keeps its own license.

## References (no code used)

- [CyberZHG's toolbox](https://github.com/CyberZHG/toolbox) (GPL-3.0): used only as an external reference for expected automata. No code from it is used.
- [Automata Studio](https://github.com/ReyEscarlata0/automata-studio) (MIT): informed the property checklist and conversion workflow; this project uses its own implementation.
- Algorithms from the literature, implemented independently here: Thompson (1968) for the formal syntax and the standard subset construction for formal-syntax DFA output.

## Generated output

Exported `.tex` and `.typ` files rely on packages that your own TeX or Typst installation provides (TikZ, and a Typst
drawing package). Those packages are not distributed with this project, and the exported files are yours to use.
