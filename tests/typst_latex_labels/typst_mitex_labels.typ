#import "@preview/cetz:0.4.2"
#import "@preview/mitex:0.2.8": mi

#set page(width: 8.5in, height: 11in, margin: 0.5in)
#set text(size: 12pt)

#cetz.canvas({
  import cetz.draw: *
  // This is the same #mi("...") shape emitted for LaTeX-mode labels.
  content((0, 0), text[#mi("\\epsilon")])
  content((5, 0), text[#mi("\\Sigma \\setminus \\{3\\}")])
  content((0, -2), text[#mi("\\alpha_0^2")])
  content((5, -2), text[#mi("\\frac{a+b}{c}")])
  content((0, -4), text[#mi("\\sqrt{x}")])
  content((5, -4), text[#mi("\\sqrt[3]{x}")])
  line((0, 1), (5, 1), mark: (end: ">"))
  content((2.5, 1.25), text[#mi("\\epsilon")])
})
