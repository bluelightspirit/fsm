# Finite-State Machine Designer

A browser tool for sketching finite state machines and getting them into papers (A4 and US Letter) by following their respective margins and paper sizes in inches. Originally created by [Evan Wallace](http://madebyevan.com/fsm/) in 2010; this fork adds multi‑FSM workspaces, undo/redo and theming ([Moeein Aali](https://github.com/MoeeinAali)), plus paged exports to LaTeX/Typst, regex → automaton conversion, and optional Lean 4 checking.

Live original: <http://madebyevan.com/fsm/>

The editor UI runs in your browser. The local Python server provides regex-to-automaton conversion using Pyformlang and
PyFoma (installed from `requirements.txt`); Lean checking is optional.

The purpose of making this is because in a generic Brave search, I didn't find any easy-to-use and obviously set margin and paper size based DFA/NFA generator out there for some reason. Most of them are of an unlimited scale or limited to 1 set canvas scale, which is not how papers are sized (as they can be multiple pages).

For prerequisites and step-by-step local setup, see [Running the FSM Designer](RUNNING.md).

## Major notes

For current progress and remaining work, see [priority_list.md](priority_list.md). Dated development notes below describe their time, not necessarily the current implementation.

Validation and library bridging are still being checked. **Validate** runs structural checks in the browser; **Check with Lean** is an optional additional structural check, not a proof of language or transducer equivalence. Pyformlang and PyFoma are used for their respective conversions and exports, not as independent validators for every diagram. See [Lean checking](#lean-checking-optional) for the scope and limits.

+ Merging all of these things together for type 3 grammar validating takes time, even if I use GitHub Copilot, Claude Code, Google Antigravity, and Codex (free limits are not the best). ChatGPT, Microsoft Copilot, Gemini, and Perplexity generally don't get me very far as they're not the greatest for handling mass amounts of code. Grok Build free version did https://github.com/bluelightspirit/fsm/commit/616526ff3921529fd35740a08fc1876381ffc2f3 when I talked about it about regex issues... even though I want Pyformlang regex and PyFoma regex as base and it could've read index.html to find that out. It also was really easy to use up all the free tokens.
+ Essentially, I find GitHub Copilot/Google Antigravity/OpenAI Codex as the big 3 most capable of doing anything for free. Claude Code is ChatGPT/Gemini-like for free, but at least lets me upload files more unrestricted. Grok Build free version appears to be way too weak in tokens...

The easiest thing I can do from the backend side without handling mass amounts of code is try to test out regex of Pyformlang vs PyFoma vs Lean 4/PyPantograph vs Pynini vs [Caleb531 Automata](https://github.com/caleb531/automata) using https://cs.lmu.edu/~ray/notes/regex/ or other sources.

Pyformlang Regex to DFA/NFA/Mealy/Moore has issues also - it creates too many states vs [PyFoma](https://fomafst.github.io/pyfomajs/) or [CyberZHG](https://cyberzhg.github.io/toolbox/nfa2dfa). PyFoma regex on localhost works now.

Regex NFA output can contain epsilon transitions; PyFoma's backend instead produces a minimized partial DFA for its NFA output. An explicit epsilon-free NFA option is not implemented.

LaTeX source can be compiled with LuaLaTeX. An optional tagged export and its limitations are described in [LaTeX PDF accessibility](#latex-pdf-accessibility).

Page 209-267 of https://ctan.csail.mit.edu/macros/context/base/doc/mathincontext-paper.pdf to get ConTeXt integrated has not been done yet either. https://wiki.contextgarden.net/FAQ says "since LuaMetaTeX, ConTeXt is even usually much faster than LaTeX" >_> - also https://www.pragma-ade.nl/documents/general/manuals/mkxl/evenmore.pdf bashes on ConTeXt having too many features and stuff like at page 59 of the PDF starting at "10 Numbers" XD. The very last page shows ConTeXt is very slightly faster than LuaLaTeX at pragma in some cases. Well, ConTeXt export is still like, in the bottom of priorities. If someone else wants to add this export they can.

Examples, Typst/LaTeX labels, IEEE two-column layouts, Pandoc Markdown, and several Pyformlang/PyFoma/Lean conversions are now available. General CFG and higher-grammar support remain possible future work; see the tracker for their scope.



## Random alternatives researched for FSM designers

https://abpaudel.com/fsm-designer/ is close since it covers width and height in pixels as boundaries for the FSM but does not support multiple pages or seem to be an easy copy and paste solution straight into LaTeX while respecting margins correctly... And I don't bother with exporting with JSON like https://github.com/yalue/fsm_designer does and just use internal comments in Typst or LaTeX instead since there is probably a sizable amount of people who would rather avoid JSON at all costs. 

I also don't bother with chip firing game weight stuff like https://markusfeng.com/projects/graph/ does as I don't have all the time in world...

The live editing way for diagrams may exist at https://www.reddit.com/r/programming/comments/a39sq3/comment/eb5el3w/?utm_source=share&utm_medium=web3x&utm_name=web3xcss&utm_term=1&utm_content=share_button among others - but these are of an unlimited scale again. I don't see obviously set paper margins or page separations available. https://web.cs.ucdavis.edu/~doty/automata/ is another live editing one.

Serializing global variables per https://www.reddit.com/r/programming/comments/a39sq3/comment/emr02o9/?utm_source=share&utm_medium=web3x&utm_name=web3xcss&utm_term=1&utm_content=share_button probably is a good idea also for compilers. I don't have all the time in the world for adding these either...

https://jimmyhmiller.com/fsm-maker/ is probably one of the most straightforward design options for text to FSM. I don't have all the time in the world to revamp the States & arrows section to be like that...

MATLAB at https://www.mathworks.com/help/hdlcoder/ug/model-a-state-machine-for-hdl-code-generation.html or Verilog at https://www.reddit.com/r/Verilog/comments/17c3bld/implementing_a_mealy_state_machine/ also can generate FSMs - but bothering trying to convert all MATLAB/Verilog code to FSMs here is not a realistic goal because of the known limitations of states portion and because I don't have all the time in the world. The same is true for JAX at https://google-research.github.io/self-organising-systems/2022/diff-fsm/ or PLCs at https://industrialmonitordirect.com/blogs/knowledgebase/state-machine-design-in-plc-programming-mealy-moore-and-implementation-approaches >_>

I also have no idea why https://vlsiverify.com/verilog/fsm-and-sequence-detector/ says only mealy machine and moore machines are ways to design FSMs... I guess Verilog is something else.

The [FormalSketch](https://formalsketch.github.io/) Greek-command and `_digit` shortcuts were compared with the editor; representative cases are covered by shortcut tests.

## What does it look like and how do you use this?

<img width="1920" height="3901" alt="image" src="https://github.com/user-attachments/assets/371aba83-9218-4aba-9bbe-3c21da1a60f2" />

As for steps to make it work, that is in the how to use section below the page(s).

## Historical development notes (Nov–Dec 2026)

The following is a dated development log, not a current status or verified defect list. For current paper-layout behavior, see [paper checks](#checking-exported-margins-optional); for conversion scope, see [regular grammar exports](#automaton--type-3-grammar--regex) and the [priority list](priority_list.md).

Finite state automaton via the CFG generated to regex converting is a WIP by Claude free messages delay. How fun it is to code without paying a penny to Claude... Moore and mealy machines also would make sense to make as part of type 3 designs. However, the first priority is converting CFG to regex. This is a a 2nd WIP. A 3rd WIP may be to try to attempt converting CFGs to regular languages, but that is easier said than done IMO because I'd have to do proofs in Lean 4 and/or Python to even be certain it is a type 3 language being converted instead of a type 2... The 4th WIP most likely will be unit tests / proofs by hand / seeing if Lean 4 and Python match human-made proofs. The 5th WIP (may change order later - this sounds vital tbh) would be to give examples and do proofs on trying to integrate FSMs for pages while also incorporating text right after the FSM ends instead of waiting for the page to end entirely. Oh for that one I'd want custom inch margin boundaries for the edges.

Status:
1st WIP is done - Codex did this fast. I also used Pyformlang for Python-style regex instead of using the brute force way Claude used that isn't library based...
2nd WIP now 1st WIP. Well - moore and mealy machines are added. Trying to make proofs to convert between them and DFAs/NFAs require brain power in my head though versus NFA/DFA I was taught at UMW... >_>
Now I will go after the 5th WIP. I will say FSTs are in Pyformlang's docs at https://pyformlang.readthedocs.io/en/latest/usage.html#finite-state-transducer and I doubt Claude and Codex even used that for the FSTs also...

Historical update: placing prose around multi-page diagrams was difficult. Current exports support before/after prose with layout-specific limitations described in [paper checks](#paper-checks).

Update 1 expanded:

I am pretty sure it is a better idea to focus on adjusting the top-most and bottom-most margins in exports to Typst/LaTeX. There is probably a way to figure out the inch gap or pixels required for the exact spot for the FSM to be at. I will say, the bottom-most margin portion probably won't ever be in use realistically unless the user wants to cut off the FSM early to try to meet some strict page limit rule or something...

update 2: on the side i am gonna rework the canvas drawing to svg.js since I despise using native JS canvas for margin and inch management...

update 3: NVM realistically, that would prbobably take up WAY WAY too many lines of code as multi page support was gone long ago for SVG https://stackoverflow.com/questions/68438065/multi-page-svg-in-the-browser https://github.com/deekb/SVGraft exists to help make SVG splitting easier into multiple pages while respecting margins, but I'd have to also integrate that into the SVG and JavaScript combination design. https://github.com/typst/svg2pdf/pull/102#issuecomment-4937994028 goes as far to say to use krilla-svg so that SVGs can be converted to PDFs - it seems Typst people just are offshoring the maintenance over there instead of svg2pdf. Also, vanilla JS is faster per https://svgjs.dev/docs/3.2/ anyway than SVG.js... though it is FAR MORE READABLE and probably more maintainable as there's 11k+ stars for SVG.js on GitHub... maybe someone else can go down that rabbit hole one day so that any size paper and any size margins wouldn't need a stupid amount of tests to be 1 pixel off here and there for no apparent reason... SVG.js would be pretty good for color changing and animations it seems.

update 4: probably want to bridge pyformlang and pypantograph better as Claude I believe didn't use pyformlang for all computer theory like regex/nfa/dfa/cfg/moore/mealy as I wanted it to... in one API. also probably want lean check to override python check thus require lean 4 instead of making it optional. at some point there should be sample .tex and .typ files for anyone to test imports and margins on.

update 5: latex/typst multi page export with custom margins seem good. text insertion inside the finite state machine designer is sketchy since it doesn't go between the top-most margin inches relative to the page top-most margins and decides to make it's own room. however, there are samples that give a workaround for this by just editing the typst/latex directly. also, XeLaTeX is how you compile latex apparently as overleaf's default of pdfLatex won't work. codex unfortunatedly can't inspect/change the exporter it says since the workspace command runner fails before starting. i have to wait another week to use antigravity - so 12/21/2026 or so. however, this is close enough to good anyway overall. yes, i could try to mess with lines so that more than 3 curve points are allowed and stuff, or try to add type 2 / type 1 / type 0 grammar support, but free versions of Antigravity/Codex/Claude take eternity to get stuff done. Claude can't even keep up with changes correctly since i have it to give it zip files for the free version as of 12/14/2026 while Codex/Antigravity can integrate straight into the WSL directory. Antigravity is a lot stronger than Codex for some reason in my experience also. As for just trying to set up features by hand, there are thousands of lines of code I'd have to read and understand to do that well - if Codex can't even run the workspace, then I can't ask for it to explain for me and test at the same time for reliable information. Yes it may have tons of training data but I don't want to chance it and go down a rabbit hole for days on end.

## another note

https://bluelightspirit.github.io/fsm/ doesn't work the best since GitHub Pages doesn't run Python servers, but this exists as some sort of preview i suppose.

## Paper examples

Sample IEEE files with prose are in [the LaTeX fixture](tests/fixtures/paper-margins/margintesting3_ieee_sample.tex) and [the Typst fixture](tests/fixtures/paper-margins/margintesting3_ieee_sample.typ). Two-column exports and margin checks are available; see [paper checks](#checking-exported-margins-optional) for tested behavior and limitations.

## another random note

this library has support for GNFA/DPDA/NPDA - https://github.com/caleb531/automata which may be stronger than pyformlang. However, pyformlang has CFG/FST support... Yes https://github.com/mhulden/pyfoma may have FST support too but I don't see the purpose of switching over JUST FOR FSTs. Though Microsoft Copilot told me this: https://github.com/bluelightspirit/fsm/blob/my-main/fst_briefing.md

## Note for licenses

MIT. Original copyright © 2010 Evan Wallace. See the header in `src/_license.js`. Third-party components and references, including PyPantograph (Apache-2.0, optional, installed separately), are listed in [NOTICE.md](NOTICE.md). There is no LICENSE.md because there is more than 1 license used in this project.

## Note for more export options

PyFoma-, Pyformlang-, Pynini-, and automata-lib-style DOT exports are available. These are diagram styles generated by FSM Designer, not native library output. Pynini and automata-lib DOT buttons follow the corresponding machine export availability; automata-lib is limited to DFA/NFA. They are separate from a coordinate-preserving NetworkX interchange.

Image downloads include PNG, SVG, WebP, AVIF, JPEG, GIF, ICO, BMP, JPEG XL, TIFF, and APNG.
GIF and APNG contain a single still frame; ICO fits the diagram into a 256×256 icon.
Image backgrounds follow the diagram export theme (white by default, or black); clipboard image copies are PNG. Some image viewers do not support
every format, especially JPEG XL. The additional browser encoders require a one-time local build; see
[Running the FSM Designer](RUNNING.md).

PDF is another export option commonly used in the web - for this one, I'd want a ton of options before exporting as PDF - do I want multiple pages, just the first page, just a specific page, do I want to export a Typst-based PDF or a LaTeX-based PDF, do I want to use some native Python or JavaScript PDF generating library, do I want to have SVGs or PNGs be merged into every PDF page instead, and stuff like that. I don't have all the time in the world to make this, so feel free to make a PR. 

## Note for mealy and moore machines

Moore and Mealy machines are deterministic transducers; see page 75 of [Automata Theory](https://www.cs.utexas.edu/~ear/cs341/automatabook/AutomataTheoryBook.pdf) (PDF page 89). Conversions to and from acceptors use explicit acceptance conventions and can discard outputs or change initial-output behavior; see [machine conversion](#features). Representative cases were tested, not proven for all machines.

## more proposed features

Touying and Beamer slide-document exports are available. The **IEEE presentation 16:9 (28 pt text)** page-size preset starts with zero margins and sets state, arrow, and caption text to 28 pt at the current diagram scale, following the [IEEE EIPATD 2024 presentation guidance](https://standards.ieee.org/wp-content/uploads/2024/01/2024-eipatd-presentation-guidelines.pdf). Margins and sizes remain editable; resizing or fitting the exported diagram can change the final text size. Check subscripts and other smaller text separately. This preset is distinct from the IEEE conference paper-margin presets.

## Finite-word automata and weighted simulation

In the machine-type selector, a red tint and “limited” identify newer models with less testing and limited support; their verification may be less reliable. DFA, NFA, Moore, and Mealy have broader testing and conversion support.

- **Partial DFA:** A state has at most one transition per input symbol; missing transitions reject. ε transitions are not allowed.
- **Unambiguous NFA:** Each accepted word has exactly one accepting run. ε transitions are allowed and count as part of a run; an ε cycle on an accepting path can make the machine ambiguous. Identical transitions are treated as one transition. Validation is limited to 128 states, 2,048 distinct transitions, 100,000 state pairs, 500,000 queued pairs, and 5,000,000 transition checks; exceeding a limit reports an error, not a successful check.
- **Acyclic DFA:** Deterministic, without ε transitions, and with no cycles anywhere in the graph, including unreachable states. Missing transitions reject. It recognizes a finite language.
- **Reversible DFA:** A partial deterministic automaton without ε transitions, where for each input symbol a target has at most one predecessor. Missing transitions reject.

These four modes use one start arrow, ignore PyFoma weights, and support finite-word simulation. Conversions and machine-format exports are unavailable; workspace and LaTeX, Typst, and Pandoc snapshots retain the editable graph. Lean checks the encoded graph and input symbols, and checks determinism, acyclicity or injectivity where applicable. For unambiguous NFAs, Python checks unambiguity before Lean; Lean does **not** prove that check, the translation, or simulation.

- **Generalized NFA:** Use Unicode arrow labels with `|` for union, juxtaposition for concatenation, `*` for Kleene star, parentheses for grouping, `ε` for the empty word, and `∅` for the empty language. Each literal is one Unicode character; whitespace between operators is ignored. Backslash escapes an operator (for example `\*`), but literal `ε` and `∅`, commas, whitespace, and multi-character atomic symbols are unavailable. Disable line-break interpretation for an arrow if it would change an escape. Use one start arrow and mark accepting states. Each expression is limited to 512 characters and 128 nesting levels; compilation is limited to 4,096 states and 8,192 transitions, and evaluation to 5,000,000 transition checks.
- **Two-way DFA / NFA:** In Unicode mode, label each transition `symbol/direction`, such as `⊢/R`, `a/L`, or `⊣/S`. The head starts on the left endmarker `⊢`; the right endmarker `⊣` follows the word. `L`, `R`, and `S` move left, right, and stay. Endmarkers are reserved and cannot occur in the input alphabet; `/` separates the symbol and direction. Entering an accepting state accepts immediately. A move off either end has no successor; a nonaccepting loop does not accept. The DFA permits at most one transition per state/symbol; the NFA accepts if any run reaches an accepting state. Both use one start arrow and are limited to 100,000 state/head-position pairs, 250,000 transitions, and 5,000,000 transition checks.
- **Alternating finite automaton:** Use Unicode state labels `name/exists` or `name/forall` (also `name/∃` and `name/∀`). An existential state needs at least one accepting successor and a universal state needs all successors to accept; a missing transition rejects in either case. Every transition consumes one symbol. After the input is consumed, the current state accepts exactly when it is marked accepting. This state-based variant has one start arrow, no ε transitions, and no arbitrary Boolean transition formulas. Evaluation is limited to 5,000,000 state/transition checks.
- **Weighted DFA / NFA:** Use the existing transition and final-state weight fields in **States & arrows**. **Calculate minimum weighted cost** uses these saved numeric weights even when weighted export is unchecked. It sums transition weights and the final weight along a path, then minimizes over accepting paths (tropical/min-plus cost, not probability). A reachable negative ε-cycle that can still lead to acceptance makes the minimum unbounded below; unrelated negative cycles do not. Decimal calculations are exact within a 1,024-digit precision limit, so results can differ slightly from PyFoma's floating-point calculations. Nonacceptance, invalid weights, and resource limits are reported explicitly. Evaluation is limited to 100,000 reachable configurations, 250,000 reachable transitions, 5,000,000 enumeration checks, and 5,000,000 relaxation checks. Moore/Mealy weighted export is separate and is not simulated here.

The three new finite-word modes ignore PyFoma weights; machine conversions and machine-format exports are disabled for them. Workspace and LaTeX, Typst, and Pandoc snapshots preserve the editable model; images do not contain editable snapshots.

## Nondeterministic FSTs and probabilistic models

Select **Nondeterministic FST** to edit an unweighted two-tape transducer. Add start arrows, mark accepting states, and label transitions `input/output`, with one atomic symbol per tape; use `ε` for an empty input or output. Use multiple transitions for a multi-symbol output. Epsilon spellings are reserved, `/` separates the tapes, and commas separate alternatives. Simulation enumerates output symbol lists, exploring at most 10,000 configurations and outputs of at most 128 symbols; it reports truncation, including for epsilon-output cycles. Separate multi-character input symbols with commas.

**Nondeterministic Mealy** labels transitions `input/output`; **Nondeterministic Moore** labels states `name/output` and emits the initial state's output before consuming input. Both permit multiple transitions for the same input but not epsilon input. All reached states are valid stopping points, regardless of accepting markers; output labels are atomic symbols, including a literal `ε`. Simulations use the same configuration and output limits as the NFST.

**Markov chain** and **Hidden Markov model** are finite discrete-time models. Use Unicode label mode. For a Markov chain, label each state `name/initial-probability` and each transition with its probability; evaluate a comma-separated state path. For an HMM, label each state `name/initial-probability/symbol:probability|symbol:probability` and each transition with its probability; evaluate an observation sequence. The first observation is emitted by the initial state, before the first transition. Initial, outgoing-transition, and per-state emission probabilities must sum to 1 within `1e-9`. State names cannot contain `/` or commas; emission symbols cannot contain `/`, `|`, `:` or commas. Start arrows, accepting markers, and PyFoma weights are ignored by these probabilistic models. Results use floating-point arithmetic and may underflow.

Machine conversions and machine-format exports are disabled for these modes. Workspace and LaTeX, Typst, and Pandoc snapshots preserve the editable model; images do not contain editable snapshots. See the [UCSD FST notes](https://cseweb.ucsd.edu/classes/sp13/cse105-b/LecFST.pdf) and [Automata Theory](https://www.cs.utexas.edu/~ear/cs341/automatabook/AutomataTheoryBook.pdf).

Run the model tests with `node --test tests/test_extended_machines.js tests/test_buchi_lasso.js tests/test_simulation.js`. For the browser integration cases in `tests/extended_machines_browser.js`, serve the repository on the isolated address `127.0.0.1:18983`, open `/www/`, load that test script in the page, and call `runExtendedMachineBrowserTests()` in the browser console. This test modifies that origin's workspace; do not run it against your working app.

For real Lean and example-button browser checks, start `python src/python/server.py 18983` and `python -m http.server 18984` from the repository root, open `http://127.0.0.1:18983/`, load `http://127.0.0.1:18984/tests/lean_extended_browser.js`, and call `runLeanExtendedBrowserTests()`. This also modifies only the isolated origin's workspace. Stop both servers afterward.

## why not use Lark or NLTK?

These appear to be type 2 grammar-oriented more with CFGs than type 3 grammar-oriented. This project is focused on type 3 grammars (regular grammars). Type 2 would either deserve it's own tab at the top like a page of this project, or be in a completely different project. CFG/PDA/other type 2 stuff would be in scope for that. You can visualize PDAs similar to DFA/NFA/mealy machines/moore machines, so it isn't out of the question. After that would be type 1 then type 0. Pyformlang appears to support indexed grammars too which appear to look like https://www.semanticscholar.org/paper/From-indexed-grammars-to-generating-functions-Adams-Freden/db25020d72ce0f6133550143f3b719886bf23492 apparently that can be displayed visually? Either way, indexed grammars are type 2/1 mixed apparently according to Gemini.

## jflap or vaucanson or openfst?

go to page 2 of https://pure.mpg.de/rest/items/item_3286205/component/file_3493432/content#:~:text=Then%2C%20it%20is%20possible%20to%20turn%20a,and%20the%20Kleene%20star%20of%20an%20automaton - pyformlang was evaluated against these 5 years ago or so. openfst/jflap/vaucanson may have forks that are better now such as https://github.com/automatarium/automatarium for JFLAP or https://github.com/kylebgorman/pynini for OpenFST, but vaucanson's website at https://www.lre.epita.fr/~adl/dl/adl/demaille.13.ciaa.pdf linking to http://vaucanson-project.org/ does not load.

i may test pynini for openfst since it's python-based. jflap i don't see much of a point as the news of https://www.jflap.org/ don't say any significant changes since 2021 - just that a book was made in 2023? thus i assume jflap can't compute the intersection of CFG and regex. Automatarium at https://github.com/automatarium/automatarium/wiki/Guide%3A-Creating-a-Finite-Automaton seems to be FSA rather than FST based. Page 9 in the PDF itself (figure 2) of the technical report at https://github.com/automatarium/automatarium/wiki makes it seem like it can test if automata is valid, alongside page 17 of the PDF itself (figure 12), but i don't see any significant features in the paper i'd want to implement. 

Natural-language input and authentication remain ideas rather than implemented features. Workspace JSON export/import and multi-select deletion are available in the sidebar; searching the FSM list remains a possible improvement.

i have no idea why online i can't find mainstream paper-size or presentation-sized type 3/2/1/0 designers, sooo here's me trying to do that.

Canvas multi-select and sidebar bulk deletion are available. Further canvas selection and arrow-movement HCI work remains in the [priority list](priority_list.md), with [Cjumamil/fsm](https://github.com/Cjumamil/fsm/commits/master) as a reference.

## regex issues

Pyformlang and PyFoma can generate graphs of different sizes for equivalent expressions. Representative comparisons, including optional Pynini and automata-lib checks, are described in [regex graph size](#regex-graph-size). An opt-in minimized DFA output is available; PyFoma regex generation is implemented, with supported syntax and limits listed below.

## how about add a side panel to code pyfoma or pyformlang or pynini or caleb531 automata or lean 4 in?

just like how pyfoma is at https://fomafst.github.io/pyfomajs/ ! umm... the issue with pyfoma is epsilon is apparently a quotation mark per https://verbs.colorado.edu/~mahu0110/fsmdesign/ and the image at https://mhulden.github.io/pyfoma/get_started.html ... from my perspective, i'd rather consider " a character and actually use the epsilon symbol OR use latex/typst version of epsilon.

a nice goal would be to basically let u do whatever u want on pyfoma.js and just make whatever it converts into paper-sized margins or presentation-sized margins. i think i want this fsm gen to go that way.

## weight implementation?

Weighted PyFoma machine export is available as an opt-in; weights are entered separately from labels. Unweighted exporters and machine conversions reject active non-zero weights. Weighted PyFoma regex input is not supported.

## ConTeXt export? Dot file export (Graphviz)? Pynini export? Pandoc export? Jupyter export? PowerPoint export? Word export? Lean 4 export?

Honestly, it seems like it'd be me going down a rabbit hole to try to support all of these manually, even though PNGs are an actual option. Also, PowerPoint export is available through Typst's touying library. It seems absolutely painful for me to try to brute force PowerPoint support myself. Canva and Google Slides can import PPTX. Going the native pathway for those seem not worth my time. 

Pandoc Markdown export is available as an embedded PNG or a LaTeX-only TikZ block; see [Pandoc Markdown](#pandoc-markdown). Direct ConTeXt and Word exports remain possible future work. Jupyter is out of scope IMO since PNGs/SVGs can cover that, and Jupyter notebook files aren't exactly paper-sized. There are other editors out there that don't care about canvas sizes such as PyFoma.js at https://fomafst.github.io/pyfomajs/ as much.

Lean 4 export is available; optional Lean checks have the separate scope described in [Lean checking](#lean-checking-optional).

## Pandoc Markdown

**Pandoc MD (image)** exports self-contained Markdown with embedded PNGs, using the selected image area and PPI.
Images fit the host width unless paged clipping is enabled, which retains their physical column size; edit the
Markdown width attribute if a different size is needed. **Pandoc MD (TikZ)** exports raw LaTeX for LaTeX/PDF;
outside paged clipping it uses the full canvas rather than the image area selector. Both include the optional text
before and after the diagram as editable plain text, and an `fsm-data`
comment for re-importing the original `.md` in the designer. Typst-mode labels in TikZ export require Tylax, just as
in LaTeX export.

With **Full document** enabled, Pandoc Markdown records the selected paper size, shared margins, column count,
and column gap for Pandoc's default LaTeX and Typst templates. LaTeX supports the editor's page sizes; Typst
supports portrait Letter and A4 here. For another size, use LaTeX/PDF, or disable **Full document** and set the
Typst page layout in the destination document. Compiling the generated Typst source reports an error rather than silently
using the wrong size. Word and other output formats need their own templates or page settings.

With **Paper pages** and **Clip diagram to printable areas** selected, TikZ Markdown clips each page and column.
Image Markdown does the same when its image area is **Paper pages**; other image areas retain their selected crop.
Pandoc's LaTeX and Typst output uses column/page breaks; other formats show the regions in sequence without those
breaks. Local page/column margins set the clipping regions. If a local region extends beyond shared margins, full
documents expand their shared margins and, when needed, adjust the column gap to fit it; later-added prose uses that
expanded layout. Snippets cannot expand the host layout, and incompatible overlapping regions are rejected.

Surrounding text automatically selects **Fit to content**, so these paged clipping rules do not apply in that mode.
Presentation and tagged-PDF options are not applied to Markdown. Uncheck **Full document** to omit page-layout settings.

The editor does not need Pandoc to export Markdown. Install [Pandoc](https://pandoc.org/installing.html) separately
to convert it. For image exports, extract embedded media when producing LaTeX or Typst source, or a PDF:

```bash
pandoc machine-image.md --extract-media=media -o machine.html
pandoc machine-image.md --extract-media=media --pdf-engine=xelatex -o machine.pdf
pandoc machine-tikz.md --pdf-engine=xelatex -o machine.pdf
```

PDF conversion needs a working LaTeX installation; LuaLaTeX can also be used as the PDF engine.
The TikZ form is specific to LaTeX output; use the image form for HTML, Word, or Typst. Generated documents may discard
the `fsm-data` comment, so keep the original Markdown for editing. Importing arbitrary external diagrams without
`fsm-data` is not supported.

## Custom canvas sizes?

https://github.com/fauzikliman/fsm to https://fauzikliman.github.io/fsm/ has these. The issue with this is trying to go vertical versus horizontal when there's more than 1 page or slide. This is out of scope for now as there's tons of edge cases such as trying to set up 20,000x20,000 pixel canvases or something.

## Presentation size export?

Presentation presets (4:3, 16:9, 16:10, and landscape A4/US Letter) arrange slides left to right. Use the controls above the canvas to scroll between slides. To create a slide deck, select **Presentation document (Beamer / Touying)** before exporting LaTeX or Typst. Each editor page becomes one slide; TikZ and CeTZ still draw the diagrams. This option creates a complete document and overrides the document-layout and standalone settings. Clear surrounding text first; Touying decks currently require a one-column margin profile.

Compile Beamer exports with XeLaTeX twice (TikZ needs a second pass for slide positioning). Touying exports require Typst 0.15 or later and fetch `@preview/touying:0.8.1` and `@preview/cetz:0.4.2` on first compilation.

## What about Büchi Automata?

The Büchi, co-Büchi, parity, Rabin, and Streett modes are nondeterministic infinite-word automata, not finite-word Type 3 acceptors. Enter a finite prefix and a nonempty repeating loop; acceptance means **some** infinite run satisfies the selected condition. Add start arrows and symbol-consuming transitions; ε transitions are not supported.

- **Büchi:** Mark accepting states; a run must visit them infinitely often.
- **co-Büchi:** Mark good states; a run must visit states outside that set only finitely often.
- **Parity:** Use Unicode state labels such as `q₀/2`. Priorities are integers from 0 to 31; the smallest priority occurring infinitely often must be even.
- **Rabin:** Use Unicode state labels such as `q₀/E1|F2` for membership in E₁ and F₂, or `q₀/-` for no memberships. Some pair must have finitely many visits to E and infinitely many visits to F.
- **Streett:** Use the same membership syntax. For every pair, infinitely many visits to E imply infinitely many visits to F.

Pair IDs range from 1 to 32; a missing E or F set is empty. With no pairs, Rabin rejects every run and Streett accepts every infinite run. At most 2,048 state memberships are supported. Double-ring markers are ignored for parity, Rabin, and Streett. PyFoma weights are ignored for all five modes. Evaluation handles nondeterministic runs and is limited to 100,000 state/loop-position pairs and 500,000 product transitions; it decides only ultimately periodic inputs, not arbitrary infinite input streams. Conversions and machine-format exports are disabled.

**Check with Lean** verifies the encoded graph, input-symbol, priority or set-membership invariants where applicable. Python parses annotations; the parser, translation, and lasso simulator are not proved by Lean. See page 88 (PDF page 102) of [Automata Theory](https://www.cs.utexas.edu/~ear/cs341/automatabook/AutomataTheoryBook.pdf).

## Note for AI usage

For transparency purposes, the bulk of this has been vibecoded by Claude Code, ChatGPT (to generate prompts to give agp, Codex, or Claude), Gemini 3.8 Flash at first, then Gemini 4 Hydrogen later (via agp), Claude Sonnet 4.6 (via agp), and Codex 6 Luna. However, proofs have been made for LaTeX and Typst for margins to the best of my ability, while Lean 4 and Python combined with some personal tests tested DFAs and NFAs for validity. If you find any issues, feel free to make a pull request or issue. 

I do declare this as vibecoded instead of just "Permissive AI Policy" per https://codeberg.org/ethical-foss/ai-free-foss-alternatives#vibecoded since I only hardcode changed HTML and Python here and there. I didn't bother touching JavaScript but did view it sometimes as efforts to figure out where Claude or Codex messed up.

## Note for design issues and missing features

IEEE two-column layouts, Typst labels, and sidebar bulk selection and deletion are implemented. Search for FSMs remains a potential improvement. Export and label-converter limitations are described in [paper checks](#checking-exported-margins-optional) and [the label fixtures](tests/typst_latex_labels/README.md).

A JavaScript or TypeScript library probably would've been more wise to use over vanilla JS for purposes of having to write less code while having more features available, but that is a hindsight problem. At least vanilla JS you don't have to deal with the plethora of vulnerabilities React, Node.js, and others get all the time. Although that doesn't matter TOO MUCH if code is run locally, it may be problematic for servers that may want to host this online in the future.

PyPantograph is used over LeanDojo because of the paper at https://link.springer.com/chapter/10.1007/978-3-031-90643-5_6 and https://leni.sh/research/ - basically PyPantograph is a complete theorem-proving interaction API while many other Lean 4 bridges out there are not. I also would be quite surprised if the Center for Automated Reasoning at Stanford University were to be wrong with the Python to Lean 4 bridge. ChatGPT does say C FFI and JSON bridges exist too - but C is a whole nother thing to deal with memory safety, while I don't think it's worth it to try to rework this to get JSON bridging instead of just sticking with the status quo of PyPantograph. Especially since the server is quite Python-based already...

Rocq with CoqGym may eventually be second and third integrations. Same for Agda. https://www.reddit.com/r/math/comments/1pjt8np/lean_vs_rocq/ exists to discuss about that. Well, I don't have all the time in the world for that, and I will say in general, drawing finite automata to have too many states and transitions already doesn't look super readable to a viewer as there is simply not enough room in a paper to easily visualize maybe 1,000 transitions and 80 states or something, even if across multiple pages. I don't see the purpose of going with Aesop if "Pantograph’s approach to metavariable coupling is based on Aesop’s technique" per the Stanford paper. PyPantograph supports "Draft-Sketch-Prove algorithm" feature too per that paper.

Ironically, LeanDojo v2 uses PyPantograph at https://github.com/lean-dojo/LeanDojo-v2/blob/main/README.md ... ummm lol. I don't know why I should exactly increase the chain as working with agents and trainers is well beyond the scope of designing automaton...

## Note for future projects

Turing machines, LBAs, and PDAs are similarly designed with states and transitions like DFA/NFAs. However, for that to work out, an entire new project would have to be started with different Lean 4 proofs, Python proofs, and design between transitions as far as I'm aware - or just a new tab at the top of this project. This is because PDAs/general CFGs (for Type 2, not Type 3 per https://devopedia.org/chomsky-hierarchy) represent context-free languages, while turing machines represent recursively enumerable languages (Type 0) and LBAs (restricted turing machines) represent context-sensitive languages (Type 1). 

## Another random note

The project does have a right-linear grammar (a regular subset of CFGs) generator from the current FSM available. Regex, the Pythonic way and computer theory way, are also available to generate FSMs. However, the number of states available to be used by this project are limited - found in the known limitations section of this README.

---

## Quick start

```bash
git clone --branch my-main https://github.com/bluelightspirit/fsm.git
cd fsm
python3 -m pip install -r requirements.txt
npm ci && npm run build:math-preview    # browser LaTeX math preview
python3 -m pip install typst==0.15.2   # optional: local Typst math preview
python3 src/python/server.py            # then open http://localhost:8000
```

`python3 src/python/server.py 8001` picks another port; `--host 0.0.0.0` makes it reachable from other devices. The server rebuilds `www/fsm.js` when JavaScript under `src/` changes; restart it after Python backend changes.

Developed and tested on Python 3.11. Regex conversion, the Lean buttons, and Typst label previews talk to `src/python/server.py`, so they do not work if you only serve `www/` with `python3 -m http.server`.

LaTeX labels are checked and previewed with KaTeX in the browser; Typst labels use the local `typst` Python binding. Wrapped Typst math is sent to Typst without converting Lean-style aliases, after the editor's line-break interpretation: for example, use `$Sigma$`, not `$\Sigma$`. Unwrapped labels retain the editor's Lean-style shortcuts and plain-label normalization. Preview checks do not prove that the complete exported document compiles or that the label means what you intended. KaTeX supports a subset of LaTeX; an unsupported command is not necessarily invalid LaTeX. Typst preview accepts math only: embedded code, comments, raw text and extra math delimiters are excluded, but quoted literal symbols are supported. If a preview is pending or unavailable, the editor reports that and uses its lightweight renderer. For simple Typst fractions such as `frac(a,b)`, an unavailable Typst compiler can instead fall back to a Tylax/KaTeX approximation when both browser dependencies are available; this does not validate Typst syntax. Reload after installing dependencies or restarting the server. The static GitHub Pages version has no Python server, so Typst compiler previews are unavailable there. KaTeX and Typst previews use the selected text size, but their math fonts and glyph shapes can differ from each other and from the selected plain-text font. SVG and LaTeX/Typst source exports use separate rendering paths and may differ from the canvas preview.

Typst-mode state and arrow labels can be converted to LaTeX with the optional Tylax WebAssembly module. Plain positional vectors such as `vec(a,b)` convert to parenthesized matrices; vectors with named options, comments, or raw text are rejected rather than silently misconverted. GitHub Pages builds Tylax automatically. For local use, install Rust with the `wasm32-unknown-unknown` target and `wasm-pack`, then follow the [Tylax setup instructions](tests/typst_latex_labels/README.md). The other export paths work without Tylax.

---

## Features

**Editor**
- Canvas editor — states, transitions, accept states, self‑loops, start arrows, and adjustable route handles.
- **Multiple FSMs** per browser, each stored separately in `localStorage`; create, rename, switch, delete from the sidebar.
- **Undo / redo** (up to 100 steps per FSM), **auto‑save**, light / dark / auto theme.
- Labels support LaTeX, Typst, and direct Unicode, including multiline text; input mode affects how text is interpreted.
- Style panel: synchronized pixel and point text sizes (choose a suggested point size or enter a custom value), state radius, outlines, line width, arrowhead size, fonts. Point sizes reflect diagram scale; view zoom affects only the editor. Alt‑drag moves an arrow label.

**Paged output**
- US Letter or A4 pages with margin presets (IEEE conference, Chicago, MLA, APA, custom), page zoom, and an option to keep states and labels inside the margins.
- The collapsible standards guide beside the page settings links to paper-format references and the IEEE EIPATD 2024 presentation guidelines.
- Export to **PNG** (per page), **SVG**, **LaTeX (TikZ)** and **Typst (CeTZ)**, either as paper pages or one full diagram; optional standalone, compile‑ready files. Diagram exports default to light (dark lines on white); choose dark for light lines on black independently of the editor theme. Explicit state and arrow colors are preserved; use **Auto** beside each color to follow the theme again. LaTeX/Typst exports set the entire page background and text color, including in snippets pasted into another document. Validated machine exports are unaffected.
- Export a validated **NFA, DFA, Moore, or Mealy machine** as weighted or unweighted PyFoma, or as unweighted Pyformlang Python source. Both transducer exports include all output paths, including outputs other than `accept`. Enable **Weighted PyFoma export** to enter transition and final-state weights in the States & arrows list; weights are separate from labels, so Mealy `input/output` notation is unchanged. Weighted diagram labels render in PyFoma style (`input:output/weight`, final state `name/weight`); the stored labels remain unchanged. For Moore/Mealy machines, editable final weights apply only when the final output is `accept`; other stopping points have zero final weight. Active non-zero weights block unweighted machine exports and machine conversions rather than being silently discarded. Each Python file includes an importable diagram snapshot comment; importing reads the comment only and never executes Python. See the [PyFoma Getting Started guide](https://mhulden.github.io/pyfoma/get_started.html), the [visual designer format](https://verbs.colorado.edu/~mahu0110/fsmdesign/), and our [export test notes](./tests/pyfoma-pyformlang/README.md).
- Pyformlang uses DFA/ε-NFA classes for acceptors; both libraries represent Moore and Mealy machines as general FSTs, not dedicated Moore/Mealy classes. Moore output includes the initial state's output. Pyformlang reserves the output token `epsilon` for empty output, so that label is rejected. PyFoma reserves `\.` for a literal dot and flag-diacritic syntax such as `[[$A=x]]`; a diagram's literal `.` is mapped to PyFoma's `\.` token, while a literal backslash-dot or flag token is rejected. PyFoma's `apply()` renders a literal dot as `\.`; pass input as a token list to disambiguate multi-character symbols.
- **XState v5**, **Pynini**, and **automata-lib** source exports are also available. XState exports DFAs with native `accepting` state tags; inspect acceptance using `actor.getSnapshot().hasTag("accepting")`. XState wildcard and reserved `xstate.*` events are rejected. automata-lib exports DFAs and ε-NFAs with single-Unicode-character input symbols only. Pynini exports DFA/NFA acceptors and Moore/Mealy transducers as unweighted FSTs with attached input/output symbol tables: each diagram symbol is one atomic symbol ID, not necessarily one character. Moore's initial output is emitted on an epsilon-input arc. Unsupported machine types disable their export buttons; unsupported symbols and non-zero weights are rejected rather than changed. These packages are needed to run the generated source, not to use the editor; see [optional integrations](RUNNING.md#optional-integrations).
- **Flowing document export** supports prose before and after the FSM in LaTeX and Typst. Layout varies by profile: for example, tagged two-column diagrams use separate pages from prose. See [paper checks](#checking-exported-margins-optional) and [LaTeX PDF accessibility](#latex-pdf-accessibility).
- An exported source file can be **imported back** from its embedded diagram snapshot. This does not execute or parse external Python or JavaScript; edits to the code do not update the snapshot.

### Flowing text around an FSM

In **Document exports**, choose **Fit to content (FSM + text)** under **Document layout**. Enter plain text in the before and/or after fields; blank lines start new paragraphs. Download or copy LaTeX or Typst. With **Full document** checked, the export sets the selected page size and margins; with it unchecked, it emits an embeddable snippet and a comment listing margin values for the host document. Margin fields use inches.

Example: for US Letter with top and bottom margins of `0.75 in`, a left margin of `1 in`, and a right margin of `0.75 in`, the printable box is `6.75 × 9.5 in` (`8.5 − 1 − 0.75` wide and `11 − 0.75 − 0.75` high). For the `(a|b)*abb` example FSM, following text could be: “This DFA accepts strings over `{a,b}` that end in `abb`.” Layout and page breaks depend on the profile and format; see [paper checks](#checking-exported-margins-optional) and [tagged LaTeX limitations](#latex-pdf-accessibility).

**Machine properties panel** (right side)
- Validation for DFA / NFA: determinism, completeness, reachability, dead states, missing transitions, ε‑transitions.
- NFA → DFA subset construction (creates a separate DFA in the workspace).
- **Regex → automaton** — Pyformlang `PythonRegex`, textbook `Regex`, PyFoma-style, and formal-theory syntaxes each offer NFA, DFA, Moore, or Mealy output.
- Right‑linear grammar display and conversion back to an equivalent regular expression in Python-style or formal-theory notation.
- **Check with Lean** and **Verify with Lean** — see below.

Machine conversion interprets the exact output `accept` as acceptance. Acceptor → Moore/Mealy produces `accept` or `reject` for each input prefix; Moore emits an initial output, while Mealy cannot emit one and cannot preserve acceptance of the empty word. Moore → Mealy drops the initial output; Mealy → Moore adds an initial `∅` placeholder. Transducer → DFA/NFA discards output traces and uses the final output as the acceptance decision (Mealy rejects empty input). These are acceptance conventions, not general FST equivalences.

The Examples tab groups editable acceptors, deterministic and nondeterministic transducers, probabilistic finite-state models, infinite-word acceptors, and regex examples. Extended machine examples use Unicode labels regardless of the label-style selector. **Moore: parity of 1s** outputs `even, odd, odd, even` for input `101` (including its initial output), and **Mealy: detect 01** outputs `0010` for input `0011`. Their outputs are not `accept`, so converting them to acceptors under the convention above produces no accepting states.

---

## Usage

| Action | How |
|---|---|
| Add a state | Double‑click the canvas |
| Add an arrow | Shift‑drag from one state to another, or Shift‑click the source then click the destination |
| Move a state or arrow | Click and drag it |
| Make accept state | Double‑click an existing state |
| Edit label | Click an object and type; Enter toggles typing, and Shift+Enter adds a line. Enter also adds a line in a States & arrows text box. |
| Multi-select | Drag a marquee around states, or Ctrl/Cmd‑click states and arrows to toggle them. Drag a selected state to move selected states together. |
| Select a thin line | Ctrl/Cmd‑click near it to toggle its selection with a wider hit area |
| Adjust an arrow | Drag a route handle; with handles shown, Ctrl/Cmd‑double-click the path to add a handle or a handle to remove it. Alt‑drag its label; Alt‑double-click resets the label position. |
| Greek letter / subscript | In LaTeX mode, use `\alpha`, `q_0` or `q_{12}`. In Typst math, use `$alpha$`, `$q_0$` or `$q_(12)$`. In Unicode mode, use `α`, `q₀` or `q_0`; `q_{0}` is literal text. |

| Shortcut | Action |
|---|---|
| <kbd>Delete</kbd> / <kbd>Cmd</kbd>/<kbd>Ctrl</kbd>+<kbd>Backspace</kbd> | Delete the selection, including while editing a canvas label. On many Macs, forward Delete is <kbd>Fn</kbd>+<kbd>Delete</kbd>. |
| <kbd>Cmd</kbd>/<kbd>Ctrl</kbd> + <kbd>Z</kbd> | Undo |
| <kbd>Shift</kbd> + <kbd>Cmd</kbd>/<kbd>Ctrl</kbd> + <kbd>Z</kbd>, or <kbd>Ctrl</kbd>+<kbd>Y</kbd> | Redo |
| <kbd>Backspace</kbd> | With the canvas focused, remove the last label character while typing; otherwise delete the selection. It also deletes a selection when a States & arrows selection checkbox has focus. |
| <kbd>Cmd</kbd>/<kbd>Ctrl</kbd> + <kbd>A</kbd> | Select all states when the canvas has focus |
| <kbd>Esc</kbd> | Clear the selection when not editing a text field |

Each label's mode button selects LaTeX, Typst, or Lean 4 / direct Unicode; changing modes does not convert the existing text. The adjacent line-break toggle interprets LaTeX `\\`, Typst `\`, or Unicode `\n` as newlines by default. Turn it off to leave those sequences literal.

---

## Regex → automaton

Type a regular expression in the right panel, pick an output mode and syntax, and generate. The result opens as a new diagram you can arrange yourself. All four syntax choices offer NFA, DFA, Moore, and Mealy output, but use different parsers.

Choose LaTeX, Typst, or Unicode for generated labels; the Examples panel offers the same choice. For example, an
alphabet complement is written as `$\Sigma \setminus \{a\}$` in LaTeX, `$Sigma without {a}$` in Typst, and
`Σ ∖ {a}` in Unicode. Existing saved diagrams are not rewritten when these defaults change.

| Syntax | Input and construction |
|---|---|
| Pyformlang `PythonRegex` (default) | Python-like character symbols, classes, `\d`, `\w`, `\s`, `.`, `\|`, `*`, `+`, `?`, and supported finite repetitions. Native `PythonRegex` constructs an ε-NFA. |
| Pyformlang textbook `Regex` | Native `Regex` uses `+` or `\|` for union, `*` for repetition, `.` or spaces for concatenation, and `epsilon` or `$` for the empty string. Adjacent characters such as `abc` can be a single symbol. |
| PyFoma-style | Native `FST.re` handles single-tape acceptors with classes, `\|`, `*`, `+`, `?`, finite bounds, and quoted literals. Its NFA output is a minimized partial DFA. |
| Formal / theory (experimental) | Each character is a symbol; `+` or `\|` is union, `*` is repetition, adjacency, `.` or space is concatenation, and `ε`, `epsilon` or `$` is the empty string. The project builds a Thompson ε-NFA. |

Deterministic outputs use project subset construction and completion. Examples: `(a|b)*abb` (PythonRegex or PyFoma), `(a+b)*.a.b.b` (textbook Regex), and `(a+b)*abb` (formal) match strings over `{a, b}` ending in `abb`.

### Caveats, unsupported features, and limits
* **Pyformlang-style (`PythonRegex`):** Supports character classes (`[...]`, `[^...]`), shortcuts (`\d`, `\w`, `\s`), `.`, `+`, `?`, `*`, and finite repetitions with a positive lower bound. Zero or open bounds such as `{0}`, `{0,2}`, and `{2,}` are rejected because the native implementation gives incorrect results; use `$`, `?`, or `*` as appropriate. Anchors, backreferences, and lookaround are not supported; `^` is literal and `$` means epsilon, not an end anchor.
* **Pyformlang textbook `Regex`:** This is a separate native class, not Python syntax; use explicit separators when a sequence of individual symbols is intended.
* **PyFoma-style (`FST.re`):** Supports basic concatenation, whitespace, `|`, `*`, `+`, `?`, finite repetition bounds, `(...)`, `[...]`, `[^...]`, backslash escapes, and `'...'` quoting for single-tape acceptors. Unlike PythonRegex, `\d` means a literal `d`, not a digit class; use `[0-9]`. Because this converter runs an unweighted acceptor path, `.` wildcards, cross-product/transducer `:` arcs, composition `@`, `$var` variables, `$^...` / `$^rewrite(...)` functions, and non-zero `<weight>` annotations are not supported.
* **Formal / theory:** Marked **experimental**. Representative cases have been tested, but do not prove correctness for all expressions; verify generated automata before relying on them.
* **Size limits:** Up to 512 input characters, 512 output states, and 2,048 output transitions. Ordinary DFA subset construction and sink completion stop at those limits; minimized DFA output instead allows an intermediate complete DFA of up to 1,024 states and 8,192 transitions, then applies the output limits. Backend-specific checks may fail earlier. The local server runs at most two regex conversions in separate workers, each with a 10-second wall-time limit; additional requests fail with a busy message. Linux workers have a 512 MiB virtual-address-space limit (or a lower inherited limit); Windows workers use a 512 MiB job committed-memory limit. Other platforms do not yet have a worker memory limit, and the Lean regex check is separate. Use trusted, reasonably sized expressions.
* **Cross-checking:** If a result looks off, compare against [CyberZHG's nfa2dfa](https://cyberzhg.github.io/toolbox/nfa2dfa).

The [regex comparison harness](tests/pynini-pyfoma-pyformlang-lean4-automata_lib/regex_matrix_harness.py) can report sample acceptance and state/transition counts with `python3 tests/pynini-pyfoma-pyformlang-lean4-automata_lib/regex_matrix_harness.py --project-matrix`. The automated matrix also checks installed optional Pynini and automata-lib backends; `FSM_TEST_LEAN=1 python3 -m unittest tests.test_lean_optional.LeanChecks.test_regex_matrix_membership_in_lean` checks sample words with Lean. Equivalent languages need not produce the same graph size; these finite samples are not a general equivalence proof.

### Intermediate compilation costs

Output limits alone do not bound backend work. In a one-off Linux test, each request ran in its own child process with a 256 MiB virtual-address-space limit, a three-second CPU limit, and a four-second parent wall timeout; numeric-library threads were limited to one for the experiment. Ordinary `(a|b)*abb` DFA conversions succeeded for PythonRegex and PyFoma. Both backends' `a{1000000}` runs were killed near the CPU limit, before returning a graph; PythonRegex `(a{200}){200}` instead hit its recursion limit. These were experimental limits, **not limits enforced by the application**, and are not portable performance guarantees.

For unminimized deterministic outputs, project subset construction stops when it would create state 513 or transition 2,049, and sink completion checks the same limits as it adds edges. Minimized DFA generation instead uses the separate 1,024-state / 8,192-transition intermediate limits before minimization. The separate Lean regex check stops its Python subset construction at its smaller 128-state limit, before launching Lean.

The local server starts a separate worker for each regex conversion, permits two conversions at once, and terminates a worker that exceeds 10 seconds of wall time (including startup). Excess requests receive an explicit busy error rather than queuing. On Linux, each worker sets `RLIMIT_AS` to at most 512 MiB before backend compilation; a lower inherited limit is preserved. On Windows, each worker joins a job with a 512 MiB total committed-memory limit; closing the job when the worker exits terminates its job descendants. If the Windows job cannot be configured, the request fails explicitly. Both platforms use single-threaded numerical-library settings. Python memory allocation failures are reported explicitly. All 20 curated PythonRegex examples succeeded under these limits in Linux and native Windows tests; Windows PyFoma was not installed for the test.

The Linux limit is per-process **virtual address space**, not a resident-memory or aggregate process-tree guarantee; Linux descendant cleanup is not yet implemented. Windows job limits measure committed memory across the job, not virtual address space. Other platforms, including macOS, have no worker memory limit yet. Direct Python calls and the separate Lean regex-check endpoint are not covered by the worker controls. Syntax-aware preflight estimates may help reject obvious blowups, but a generic repetition-text scan cannot safely account for escapes, character classes, nested expressions, or all four different dialects.

### Regex graph size

The same harness's `--size-report` compares current output and a **test-only** Pyformlang DFA minimization prototype. Counts below are states / transitions with Pyformlang 1.0.11 and PyFoma 1.1.1; deterministic outputs include a sink when needed.

| Expression | PythonRegex ε-NFA | PythonRegex DFA | Minimized complete DFA | PyFoma ε-NFA output | PyFoma DFA |
|---|---:|---:|---:|---:|---:|
| `[a-z]` | 102 / 126 | 28 / 728 | 3 / 78 | 2 / 26 | 3 / 78 |
| `(a\|b)*abb` | 14 / 16 | 5 / 10 | 4 / 8 | 4 / 8 | 4 / 8 |
| `[ab]*a[ab]{5}` | 40 / 47 | 65 / 130 | 64 / 128 | 64 / 128 | 64 / 128 |
| `z{3,6}` | 24 / 26 | 8 / 8 | 8 / 8 | 7 / 6 | 8 / 8 |

For these and the other report cases, an exhaustive product search checks equivalence of the generated acceptors over their combined token alphabets, including epsilon transitions and missing transitions. This checks the generated machines against one another, not their equivalence to the intended regex in general. PyFoma's ε-NFA output is already a minimized partial DFA; PythonRegex produces an ε-NFA, which can be smaller than its deterministic equivalent.

Choose **DFA (minimized)** in regex generation or the examples setup to opt in; the default ε-NFA and ordinary DFA are unchanged. This acceptor-only operation uses Pyformlang minimization and preserves the alphabet, one start, complete transitions and language, but changes state names and structure. For example, PythonRegex `[a-z][a-z][a-z]` exceeds the ordinary DFA transition limit but yields 5 states and 130 transitions when minimized.

The intermediate DFA has separate 1,024-state / 8,192-transition limits; normal output limits apply after minimization. Worker time and memory limits still apply, and platform/backend limitations above remain. A budget failure is reported rather than silently returning an unminimized DFA. Regex **Verify with Lean** is disabled for this choice because it does not verify minimization or sink completion. Ordinary machine validation does not prove regex equivalence.

Tests compare minimized and original languages for all four input dialects, check completeness, reachability and pairwise distinguishability, and cover empty alphabets, empty languages, and atomic multi-character symbols. These finite tests are not a general proof.

### Epsilon-free NFA evaluation

The harness's `--epsilon-free-report` measures a **test-only** adapter around Pyformlang's `remove_epsilon_transitions()`. It retains the original state IDs, start state, and alphabet. Pyformlang itself adds the start state's epsilon closure to its set of start states; the adapter keeps the original start instead, relying on the converted final states and outgoing transitions to account for epsilon closure. This avoids introducing multiple start arrows in the editor.

| Expression | Backend | ε-NFA states / transitions | ε-free NFA states / transitions |
|---|---|---:|---:|
| `(a\|b)*abb` | PythonRegex | 14 / 16 | 14 / 22 |
| `[a-z]` | PythonRegex | 102 / 126 | 102 / 376 |
| `[ab]*a[ab]{5}` | PythonRegex | 40 / 47 | 40 / 64 |
| `(a\|b)*abb` | PyFoma | 4 / 8 | 4 / 8 |

Exhaustive product searches found no language difference on the report's 20 generated machines; tests also check the four input dialects, epsilon cycles, empty-word acceptance, and an atomic multi-character symbol. These are checks on specific machines, not a proof of the adapter for all inputs. Epsilon elimination can increase transition counts substantially: PythonRegex `[a-z][a-z]` grows from 253 to 2,078 transitions, exceeding the current 2,048 output limit. PyFoma already emits a minimized partial DFA for these regexes, so this step does not change its output.

Recommendation: if implemented, offer **NFA (no ε transitions)** alongside the current default **ε-NFA** and **DFA**, rather than silently changing existing graphs. Preserve a single start state and atomic symbols, apply output limits to the resulting graph, and separately bound intermediate work. Lean's current exact construction check compares the unmodified formal ε-NFA (or its subset construction), not an ε-eliminated graph; the new option must not imply that Lean verifies this extra transformation. The option is not currently implemented.

## Automaton / Type 3 grammar → regex

In the automaton properties panel, the RLG buttons export a right-linear grammar in plain notation, Pyformlang, PyFoma, or standalone Lean. Pyformlang uses `CFG.from_text` when its parser can represent the terminals, and explicit `Production`/`Terminal` constructors otherwise. PyFoma quotes terminals to preserve multi-character symbols; its reserved literal-dot encoding prevents exporting a single terminal consisting of backslash followed by dot. Mealy grammar terminals represent input/output pairs; Moore accepting states are those outputting `accept`.

Internally, productions have the normalized forms `A → aB`, `A → B` (an epsilon transition), and `A → ε`. These forms are sufficient to recognize this supported right-linear subset as regular; other right-linear forms may be normalizable, and a grammar outside this subset is not necessarily nonregular. General CFG regularity cannot always be decided. The editor exports grammars from machines; it does not import arbitrary grammar text. Pyformlang's `CFG.to_pda()` provides a general CFG-to-PDA conversion outside this editor.

The regex buttons use state elimination on an equivalent machine. Pyformlang `PythonRegex` output uses `|` and `$` for epsilon; PyFoma uses `|` and `''`; formal theory uses `+` and `ε`; Lean uses `RegexNFA.Regex` constructors. For an empty language, Lean outputs `Regex.empty`, while the other outputs display `∅` as notation only—not a compatible input regex. Input symbols must be single characters, and conversion is capped at 48 states to keep generated expressions readable.

---

## Optional dependencies

Install the optional Python integrations together with `python3 -m pip install -r requirements-optional.txt`. This includes Lean checking. Tylax is included in the optional list as a browser-side Rust/WASM dependency, not a pip package: GitHub Pages builds it automatically, while local use requires Rust, the `wasm32-unknown-unknown` target, and `wasm-pack`; see the [Tylax setup instructions](tests/typst_latex_labels/README.md).

## Lean checking (optional)

The app works without Lean. To enable the two buttons, install Lean 4 through [`elan`](https://github.com/leanprover/elan) and PyPantograph into the Python environment that runs `src/python/server.py` (needs `git`):

```bash
python3 -m pip install -r requirements-lean.txt
```

Restart `src/python/server.py` afterwards. On Windows, WSL is recommended for the Lean toolchain. See the [PyPantograph install notes](https://github.com/stanford-centaur/PyPantograph#installation) for platform details.

- **Validate** runs the editor's JavaScript checks: start-arrow count, labels and alphabet, deterministic completeness where required, and warnings such as unreachable states. It does not call Pyformlang, PyFoma, or Lean.
- **Check with Lean** first parses and encodes the graph in Python, then asks Lean to prove encoded structural invariants. DFA/Moore/Mealy transition tables are complete and deterministic; Moore/Mealy outputs are nonempty. Extended modes check starts, endpoints, symbols, and mode-specific directions, branching roles, or outputs. Two-way DFA checking allows partial transition tables. Python parses GNFA expressions; Lean checks the encoded symbols, not parser correctness. For Markov/HMM models, Python parses the labels and Lean checks each probability is in `[0,1]` and each initial, outgoing, and (for HMMs) emission distribution sums to 1 within `1e-9`, using exact decimal arithmetic. The browser uses floating point and can disagree at the tolerance boundary. Start/accepting markers are ignored for these probabilistic models. For DFA/NFA/Moore/Mealy weights, Python parses stored decimals and Lean checks the encoded weight count and positive denominator, not the translation or any weighted cost. Invalid active stored weights block the Lean check even when weighted export is unchecked; Moore/Mealy final weights are active only for `accept` outputs. Checks are limited to 512 states, 128 alphabet symbols, 2,048 transitions, and 2,048 state/symbol pairs for ordinary deterministic machines. Lean additionally allows at most 2,048 GNFA literal occurrences or HMM emission entries. Lean numeric inputs are limited to 128 decimal digits and exponent magnitude 128; the simulator may accept larger values.
- **Verify with Lean** (formal syntax, ε-NFA/DFA only) checks that the ε‑NFA the tool built, and the DFA built from it, are *exactly* what an independent implementation written in Lean produces for that regex.

**What these checks do not show.** Agreement can expose discrepancies but is **not** a general proof of correctness; the formal-regex check does not cover the sink state added to complete a DFA. The structural check does not prove label parsing, any simulator result, an intended language, or equivalence to a regex or grammar. Grammar output is not independently proved equivalent by either button. The editor and Lean can report different errors because their checks and limits differ. Lean remains optional and does not override editor validation or its export requirements.

---

## Testing

```bash
python3 -m unittest discover -s tests -t . -v     # language correctness + a real server start; ~1 s
FSM_TEST_LEAN=1 python3 -m unittest tests.test_lean_optional -v   # Lean checks, opt-in (needs requirements-lean.txt)
scripts/clean_install_check.sh                    # fresh clone + fresh virtualenv + tests, as a new user would see it
scripts/clean_install_check.sh --lean             # the same, also installing PyPantograph and running the Lean checks
```

The clean‑install script tests the *committed* state, so commit before running it.

### Checking exported margins (optional)

`scripts/measure_margins.py` rasterises a PDF with poppler (`sudo apt install poppler-utils`) and reports how many 96‑dpi pixels of white lie between the ink and each page edge, which is how the LaTeX and Typst exports were compared:

```bash
python3 scripts/measure_margins.py export.pdf        # 300 dpi; 96.00 = one inch
```

Standalone LaTeX exports use XeLaTeX or LuaLaTeX with `fontspec` and `unicode-math` for Unicode/OpenType math; an OpenType math font must contain the requested glyph. Compile with `xelatex` or `lualatex`. Typst exports compile with `typst`. Neither compiler is needed to use the editor.

For the optional rendered paper checks, run `node tests/fixtures/paper-margins/check_exports.mjs`. It requires XeLaTeX (including IEEEtran, TikZ, and the fonts used by the fixtures), Typst with CeTZ and Charged IEEE, and Poppler. The checks compile existing two-page fixtures, measure generated first/last page clipping, and inspect sample prose and IEEE two-column output. These samples do not establish layout correctness for every document.

Entering before/after text enables flow layout. In a standalone one-column Typst export, flow with text combines a multi-page diagram into one automatically sized, potentially tall page; it does not preserve Letter/A4 page breaks. For separate physical pages, clear the prose fields and use paged export, then add prose in the host document. The tested IEEE LaTeX layout placed its two diagram pages on separate float pages; the Typst sample flowed them across two pages with prose. PDF text extraction may report clipped diagram labels more than once, so extracted text alone does not establish what is visibly rendered.

### LaTeX PDF accessibility

In **Document exports**, enable **Tagged LaTeX (PDF/UA-2)** and enter a title, language tag, and an accurate plain-text description for each editor page. For two-column layouts, describe each page's left and right columns separately, in reading order. Describe the overall machine on page 1 and explain its states, transitions, and connections across page and column boundaries. This option requires a full document, not a snippet or presentation. One-column output uses fit-to-content layout; two-column output clips to printable columns even if margin locking is off, with diagram pages separate from surrounding prose. Compile its `.tex` file with a current LuaLaTeX distribution (the checked samples used TeX Live 2026); compile two-column documents at least twice. Large LaTeX snapshots are split into consecutive `% fsm-data+:` comment lines for re-import without exceeding LuaLaTeX's line buffer. The app exports source, not a PDF, and does not check the compiler or resulting PDF.

The previous untagged sample failed PDF/UA-2 checks. Tagged single-page samples, including a DFA exported through the browser, passed machine-checkable PDF/UA-2 checks in [`pdfa11y` 0.0.16](https://github.com/speedata/pdfa11y) and veraPDF 1.30.4. A six-page browser-generated DFA and custom and IEEE two-column samples also passed `pdfa11y`; the dense, overlapping arrows in the six-page example remain visually difficult to read. These checks do **not** establish that every generated PDF is accessible: verify each PDF, review reading order and visual contrast, and make sure every description correctly communicates the machine. See the [University of Utah guidance](https://www.math.utah.edu/accessibility/latex-generated-pdfs.php).

To reproduce the sample check, put LuaLaTeX, Poppler, MuPDF's `mutool`, and `pdfa11y` on `PATH` and run `node tests/fixtures/paper-margins/check_accessibility.mjs`. Add `--pages=6`, `--clip`, `--no-prose`, `--columns=custom` or `--columns=ieee`, `--paper=a4`, `--offset-margins`, or `--verapdf` (also requires veraPDF on `PATH`) to test those cases. The script checks figure descriptions, reading order, and page associations, and returns a nonzero status for a failed validation; `--untagged` checks the old untagged baseline.

The [accessibility fixtures](tests/fixtures/accessibility/README.md) include a saved browser export, handwritten snippet and presentation prototypes, reproducible checks, and a manual screen-reader checklist. The prototypes are not supported app exports.

---

## Known limitations

- The formal‑syntax converter is marked **experimental**.
- LaTeX/Typst placement and label conversions have distribution- and content-dependent limitations; see [paper checks](#checking-exported-margins-optional) and [the label fixtures](tests/typst_latex_labels/README.md).
- Lean verification is limited to 256‑state ε‑NFAs and 128‑state DFAs.

---

## Project structure

```
fsm/
├── requirements.txt          # Pyformlang and PyFoma for regex conversion
├── requirements-lean.txt     # optional: PyPantograph
├── requirements-optional.txt # optional integrations and Tylax setup notes
├── NOTICE.md                 # third-party licenses and attributions
├── scripts/
│   ├── clean_install_check.sh
│   └── measure_margins.py
├── tests/                    # unittest suite
│   └── fixtures/paper-margins/
├── deprecated/               # archived scripts, prototypes, and render experiments
├── www/
│   ├── index.html            # UI shell, CSS variables, theme bootstrap
│   └── fsm.js                # built bundle (do not edit by hand)
└── src/
    ├── _license.js           # MIT header (Evan Wallace, 2010)
    ├── elements/             # node, link, self_link, start_link, temporary_link
    ├── export_as/            # svg.js, latex.js (TikZ), typst.js (CeTZ)
    ├── python/               # server.py, build.py, and Python backend
    └── main/                 # editor core (fsm.js), automata.js (analysis panel),
                              # pages.js (paged canvas), import_ui.js, workspace, history, theme, ui
```

### `localStorage` layout

```text
fsm_workspace = { version: 2, activeId, fsms: [{ id, name, createdAt, updatedAt }] }
fsm_data_<id> = { nodes: [...], links: [...] }
fsm_theme     = "system" | "light" | "dark"
```

---

## Credits

- Original design and implementation: [Evan Wallace](http://madebyevan.com/) — <http://madebyevan.com/fsm/>
- Multi‑FSM workspaces, undo/redo, theming, refreshed UI: [Moeein Aali](https://github.com/MoeeinAali)
- The automaton property checklist and conversion workflow were informed by [Automata Studio](https://github.com/ReyEscarlata0/automata-studio) (MIT‑licensed); this project uses its own implementation.
- Lean checking uses [PyPantograph](https://github.com/stanford-centaur/PyPantograph) from Stanford Centaur (Apache‑2.0).
- Pyformlang regex conversion uses [Pyformlang](https://github.com/Aunsiels/pyformlang)'s native `PythonRegex` and textbook `Regex` parsers and automaton constructors (MIT).
- PyFoma regex conversion uses [PyFoma](https://github.com/mhulden/pyfoma)'s `FST.re` compiler (Apache-2.0); single-tape acceptors are converted to NFA, DFA, Moore, or Mealy machines. Pyformlang exports use its finite-automaton and FST APIs (MIT).
- [CyberZHG's toolbox](https://cyberzhg.github.io/toolbox/) was used only as an external reference for expected automata; no code from it is used.
- Constructions: Pyformlang `PythonRegex` and `Regex` for their respective syntaxes, Thompson (1968) for the formal syntax.
