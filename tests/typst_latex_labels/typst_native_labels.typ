#import "@preview/cetz:0.4.2"

#set page(width: 8.5in, height: 11in, margin: 0.5in)
#set text(size: 12pt)

#cetz.canvas({
  import cetz.draw: *
  content((0, 0), text($epsilon$))
  content((5, 0), text($Sigma without {3}$))
  content((0, -2), text($alpha_0^2$))
  content((5, -2), text($frac(a + b, c)$))
  content((0, -4), text($sqrt(x)$))
  content((5, -4), text($root(3, x)$))
  line((0, 1), (5, 1), mark: (end: ">"))
  content((2.5, 1.25), text($epsilon$))
})
