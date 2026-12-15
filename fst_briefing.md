# whats the difference between pynini and pyformlang and pyfoma for fsts? also what in the world is fst archives i asked microsoft copilot

FYI: i would take this with a grain of salt. microsoft copilot seems to do barely any research into files pynini/pyformlang/etc have and makes up rankings just because, even if there's decent documentation available for both. As far as I'm aware, Pynini is WFST, PyFoma is possibly also the same at https://mhulden.github.io/pyfoma/get_started.html (wait https://verbs.colorado.edu/~mahu0110/fsmdesign/ is EVAN WALLACE BASED PYFOMA???????????? - XD. Well that might save a ton of time for FSTs......... probably will just use both pyformlang and pyfoma at some point since pyformlang seems to easy export to .dot files but pyfoma seems op for FSTs out of the box if it has an online editor on the same thing i fork on)

# FST Libraries: pyformlang vs PyFoma vs Pynini/OpenFst

This document summarizes the practical differences between the three major Python ecosystems for finite-state transducers (FSTs).

---

# Executive Summary

These tools serve different communities and purposes.

| Library | Main Audience | Primary Goal |
|----------|---------------|--------------|
| pyformlang | Formal language researchers & educators | Automata theory |
| PyFoma | Computational linguists | Morphology & rewrite rules |
| Pynini/OpenFst | NLP engineers | Large-scale weighted transducers |

There is significant overlap, but each library was designed with different priorities.

---

# pyformlang

Repository:

- https://github.com/Aunsiels/pyformlang

## Philosophy

pyformlang treats FSTs as one component of a larger formal-language ecosystem.

Its strengths include:

- DFA
- NFA
- ε-NFA
- PDA
- CFG
- Regular expressions
- Finite-state transducers

under a relatively unified API.

## Good For

- Automata theory
- Formal-language research
- Teaching
- Experimentation
- Lean export/verification pipelines
- Conversions between language formalisms

Example mindset:

```text
Regex
  ↓
ε-NFA
  ↓
DFA
  ↓
Minimization
```

or

```text
CFG
  ↔
PDA
```

## Weaknesses

Not designed for:

- Massive industrial NLP systems
- Weighted semirings
- Speech recognition pipelines
- Multi-million-state transducers

---

# PyFoma

Repositories:

- https://github.com/mhulden/pyfoma
- https://github.com/mhulden/foma

## Philosophy

PyFoma comes from the Xerox/Foma tradition of computational linguistics.

The focus is:

```text
Lexicon
  +
Morphological Rules
  ↓
Transducer
```

rather than hand-building automata structures.

## Typical Applications

- Morphological analyzers
- Morphological generators
- Spelling rules
- Rewrite systems
- Linguistic grammars

Examples:

```text
cat + PL
```

becomes

```text
cats
```

or

```text
run + PAST
```

becomes

```text
ran
```

through transducer composition.

## Strengths

- Linguistic rule notation
- Morphology workflows
- Rewrite-rule compilation
- Easier for many linguists than OpenFst

## Weaknesses

- Less attractive as a general automata toolkit
- Smaller ecosystem than OpenFst
- Less useful if morphology is not the primary goal

---

# Pynini/OpenFst

Repositories:

- https://github.com/kylebgorman/pynini
- https://github.com/mjansche/openfst

## Philosophy

Pynini is essentially a Python interface for OpenFst.

OpenFst is the dominant industrial platform for finite-state transducer engineering.

## Typical Applications

- Text normalization
- Speech recognition
- Pronunciation modeling
- Text-to-speech
- NLP grammars
- Weighted automata

## Major Strengths

### Weighted FSTs

Transitions can carry costs:

```text
a:b / cost = 0.2
```

This enables optimization and shortest-path computations.

### Scale

Suitable for:

- Very large grammars
- Millions of states
- Production NLP systems

### Advanced Algorithms

Includes highly optimized implementations of:

- Composition
- Determinization
- Minimization
- Weight pushing
- Shortest path
- Epsilon removal

## Weaknesses

- More complex
- Steeper learning curve
- Less focused on general formal-language theory

---

# Comparison Table

| Feature | pyformlang | PyFoma | Pynini/OpenFst |
|----------|------------|---------|----------------|
| DFA/NFA support | ✅ | ⚠️ | ✅ |
| PDA support | ✅ | ❌ | ❌ |
| CFG support | ✅ | ❌ | ❌ |
| FST support | ✅ | ✅ | ✅✅✅ |
| Weighted FSTs | ❌ | Limited | ✅✅✅ |
| Morphology workflows | ⚠️ | ✅✅✅ | ✅ |
| Industrial NLP | ⚠️ | ⚠️ | ✅✅✅ |
| Formal-language research | ✅✅✅ | ⚠️ | ⚠️ |
| Ease of use | ✅ | ✅ | ⚠️ |

---

# What Is an FST Archive?

In the OpenFst/Pynini ecosystem there is a concept called a **Finite-State Archive (FAR)**.

Think of it as:

```text
ZIP file
```

for compiled finite-state transducers.

Instead of storing:

```text
date.fst
money.fst
ordinal.fst
cardinal.fst
```

you store:

```text
grammar.far
```

which contains many FSTs.

## Why Use a FAR?

Large NLP grammars often contain dozens, hundreds, or thousands of individual transducers.

Examples:

- Date parser
- Currency parser
- Number parser
- Ordinal parser
- Abbreviation parser
- Tokenization grammar

A FAR stores all of them in a single indexed container.

Conceptually:

```text
FAR ≈ ZIP archive for FSTs
```

or

```text
FAR ≈ Database of compiled transducers
```

---

# Recommendations

## If Your Focus Is Automata Theory

Use:

```text
pyformlang
```

Reasons:

- Broadest formal-language coverage
- DFA/NFA/PDA/CFG/Regex/FST support
- Easy integration with theorem-proving workflows

---

## If Your Focus Is Computational Morphology

Use:

```text
PyFoma
```

Reasons:

- Rewrite rules
- Morphological lexicons
- Linguistic workflow

---

## If Your Focus Is Production NLP

Use:

```text
Pynini/OpenFst
```

Reasons:

- Weighted FSTs
- Scalability
- Industrial ecosystem
- Highly optimized algorithms

---

# Personal Ranking for Formal-Language Research

1. pyformlang
2. Pynini/OpenFst
3. PyFoma

# Personal Ranking for Morphology

1. PyFoma
2. Pynini/OpenFst
3. pyformlang

---

# Ideal Long-Term Stack

A compelling future ecosystem would combine:

```text
pyformlang
    +
OpenFst backend
    +
Lean export
    +
Verified transformations
```

This would provide:

- Rich automata theory support
- Industrial-strength FST algorithms
- Machine-checked correctness guarantees
