# Running the FSM Designer

## Requirements

- Python 3.11 or newer
- Git, to clone the repository

Lean checking, Typst label previews, and Typst-label-to-LaTeX conversion have separate optional setup steps below.
Node.js 20 or newer and npm are needed to build the browser math preview and additional image encoders.

## Install and start

Clone the project and enter its directory:

```bash
git clone --branch my-main https://github.com/bluelightspirit/fsm.git
cd fsm
```

Create and activate a virtual environment, then install the required Python packages:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

On Windows PowerShell, use:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

Start the local server:

```bash
python src/python/server.py
```

On Windows, the same command works after activating the virtual environment. Open
<http://localhost:8000> in your browser. Press **Ctrl+C** in the terminal to stop the server.

For AVIF, GIF, ICO, BMP, JPEG XL, TIFF, and APNG downloads, first build the browser codecs from the repository root:

```bash
npm ci
npm run build:image-codecs
```

GitHub Pages builds these assets automatically. PNG, SVG, WebP, and JPEG do not require this build.
Rebuild the codecs after updating the npm dependencies or their worker source.

For browser LaTeX math validation and previews, build the KaTeX assets:

```bash
npm ci
npm run build:math-preview
```

GitHub Pages builds these assets automatically. KaTeX supports a subset of LaTeX; preview validation does not
replace compiling the exported document.

The editor and its saved diagrams run in your browser; diagrams are stored in that browser's local storage. Keep the
server running for regex conversion, optional Typst previews, and the optional Lean buttons.

Saved FSMs are compressed losslessly where it saves space; workspace JSON exports remain uncompressed and portable.
If browser storage is full, first back up with **Your FSMs → Export all (.json)**, close other tabs of this site, then
choose **Reduce storage use** in Your FSMs. It compresses older stored diagrams without deleting them. Older versions
of the app cannot read compressed browser records; use the JSON backup if returning to an older version. If storage is
blocked, allow site storage in the browser settings. Do not clear site data without a backup: it deletes saved diagrams.

## Server options

Choose another port by passing it as an argument:

```bash
python src/python/server.py 8001
```

By default, the server listens only on your computer. To allow other devices on your network to reach it, bind to all
interfaces:

```bash
python src/python/server.py --host 0.0.0.0
```

Only expose the server on a network you trust.

## Optional integrations

- **Typst label validation and previews:** With the same virtual environment activated that runs the server, install
  `python -m pip install typst==0.15.2`. Restart the server and reload the page. These previews require the local
  server and are unavailable on GitHub Pages; the editor falls back to its lightweight renderer when unavailable.
- **Pandoc Markdown conversion:** The editor can export Markdown without Pandoc. To convert it to other formats,
  [install Pandoc](https://pandoc.org/installing.html); see the [Markdown export instructions](README.md#pandoc-markdown).
- **XState, Pynini, and automata-lib machine source:** No installation is needed to export. To run the generated
  files, install [XState v5](https://stately.ai/docs/installation) in the JavaScript project,
  [Pynini](https://github.com/kylebgorman/pynini#installation) or
  [automata-lib](https://github.com/caleb531/automata) in the Python environment, respectively. Pynini has native
  dependencies and platform-specific installation requirements. Supported machine types and import limitations are
  listed in the [export overview](README.md#features).
- **Lean 4 checking:** Install Lean 4 with [elan](https://github.com/leanprover/elan), then install the Python
  integration with `python -m pip install -r requirements-lean.txt`. Restart the server afterwards. See the
  [PyPantograph installation notes](https://github.com/stanford-centaur/PyPantograph#installation).
- **Typst labels converted to LaTeX:** Follow the [Tylax setup instructions](tests/typst_latex_labels/README.md).
  GitHub Pages builds this browser-side converter automatically; local use additionally needs Rust, the
  `wasm32-unknown-unknown` target, and `wasm-pack`.

## Development and tests

The server rebuilds `www/fsm.js` automatically when JavaScript under `src/` changes. Restart it after changing Python
backend files.

Run the standard test suite from the repository root:

```bash
python -m unittest discover -s tests -t . -v
npm run build:image-codecs
node --test tests/*.js
```

For the optional library interoperability cases, install Pynini and automata-lib and run
`python -m unittest tests.test_library_machine_exports -v`. Install XState v5 where Node can resolve it, then run
`node --test tests/test_library_machine_exports.js`; the XState runtime cases otherwise report a skip.

The optional Lean tests can be run after installing the Lean integration:

```bash
FSM_TEST_LEAN=1 python -m unittest tests.test_lean_optional -v
```
