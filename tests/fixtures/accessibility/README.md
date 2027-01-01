# Accessibility test cases

These are reproducible samples, not proof that generated PDFs are accessible.
The app does not currently export tagged snippets or presentations.

## Preserved samples

- `browser-even.tex`: an actual tagged LaTeX export of the built-in “Even number
  of 1s” example. Its opposite transitions overlap, and its start arrow
  overlaps a loop; inspect these visual limitations as well as the description.
- `snippet-host.tex`: a **handwritten** tagged article containing a TikZ
  diagram between two pieces of text. It is not an FSM snippet export.
- `slides-host.tex`: a **handwritten** two-slide `ltx-talk` prototype, not an
  FSM presentation export. The loop label on slide 2 was moved away from the
  page edge after it was visibly clipped.

## Automated checks

Install a current LuaLaTeX with tagging support, TikZ, `unicode-math`,
Poppler (`pdfinfo`, `pdftotext`), MuPDF (`mutool`), and
[`pdfa11y`](https://github.com/speedata/pdfa11y). From the repository root:

```sh
node tests/fixtures/accessibility/check_samples.mjs --keep
```

This compiles the browser and snippet samples twice, checks title, tagging,
figure descriptions and page associations, and runs strict PDF/UA-2 checks.
`--keep` prints the temporary output directory containing the PDFs; omit it
to remove the generated files. The browser sample is a saved snapshot, not a
test that regenerates the current browser export.

To include the presentation prototype, install a compatible `ltx-talk` and its
font and package dependencies, then run:

```sh
node tests/fixtures/accessibility/check_samples.mjs --slides --keep
```

The slide check also tests whether the extracted bounding box of the second
slide's `b` label is within the page; this is not a substitute for inspecting
rendered output. The previously tested prototype used `ltx-talk` 0.6.17 and
TeX Live 2026.

The following existing tests generate fresh output from the exporter rather
than using the saved browser snapshot. They check figure descriptions and
page associations; the two-column case also checks structure-tree ordering of
the figures relative to surrounding prose and rendered column placement:

```sh
node tests/fixtures/paper-margins/check_accessibility.mjs --pages=2 --clip --paper=a4
node tests/fixtures/paper-margins/check_accessibility.mjs --pages=2 --columns=custom --offset-margins
node --test tests/test_presentation_export.js
```

The last command checks, among other things, that tagged snippets and tagged
presentation exports are rejected. None of these commands tests actual
screen-reader speech or proves PDF/UA conformance.

## Manual checks

1. Generate the PDFs with `--keep` above. Open `browser-even.pdf` in a PDF
   viewer with a screen reader enabled. On Windows, Narrator can be toggled
   with **Windows+Ctrl+Enter**; use a PDF viewer that supports Narrator, such
   as Microsoft Edge. A screenshot or simply opening the PDF does not test
   speech.
2. Navigate to the diagram using the reader's PDF navigation. Check whether
   it announces the figure description beginning “A two-state DFA over 0 and
   1 accepts exactly the strings with an even number of ones.” Check that it
   conveys both states, the initial and accepting state, the loops and the
   transitions. Record the viewer, screen reader, versions, navigation used,
   spoken result, and any omissions.
3. Repeat with `snippet-host.pdf` and, if compiled, `slides-host.pdf`. Check
   the order of the surrounding prose and figure, and the descriptions on
   both slides. These two files are prototypes, not app exports.
4. Inspect the PDF visually at ordinary and enlarged zoom: labels, arrowheads,
   overlap, clipping and contrast. Test more than the default black-on-white
   appearance for user-created diagrams.
5. In an isolated editor workspace, use **Tab** to focus **Tagged LaTeX
   (PDF/UA-2)**, press **Space**, then use **Tab** through the title, language,
   and diagram-description fields. Check their names and focus indicators.
   Repeat with a screen reader and record what it announces; this limited path
   is not a complete keyboard accessibility audit.

The figure description is embedded in the PDF's tag structure, not printed on
the page. Automated checkers cannot determine whether it is accurate, useful,
or actually announced by a particular screen reader and viewer.

On 2027-01-01, a user reported hearing “item has no primary option” with a blue
box around q0 when attempting the browser sample. The description was not
confirmed as announced. On navigating down, the user reported hearing
individual labels such as “italic small q0” instead; the viewer, navigation
method, and screen reader version still need to be recorded and investigated.
