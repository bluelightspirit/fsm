import CfgToNfa

/-!
# Example: the right-linear grammar of the `(a|b)*abb` DFA

Four nonterminals `q0..q3` (DFA states), rules `q → s δ(q,s)` for each state/symbol, and `q3 → ε`.
We prove the grammar's language is exactly the words on which the DFA ends in `q3`, then check the
same 11 sample words as the Python tests (5 accepted, 6 rejected) by `decide`.
-/

namespace CfgToNfaExample
open CfgToNfa

inductive Q | q0 | q1 | q2 | q3
  deriving DecidableEq

inductive Sym | a | b
  deriving DecidableEq

def δ : Q → Sym → Q
  | .q0, .a => .q1 | .q0, .b => .q0
  | .q1, .a => .q1 | .q1, .b => .q2
  | .q2, .a => .q1 | .q2, .b => .q3
  | .q3, .a => .q1 | .q3, .b => .q0

/-- Rules `q → s δ(q,s)` and `q3 → ε`. -/
inductive AbbRule : Rule Q Sym → Prop
  | step (q : Q) (s : Sym) : AbbRule (.step q s (δ q s))
  | fin : AbbRule (.fin .q3)

def abbGrammar : Grammar Q Sym := ⟨.q0, AbbRule⟩

def run : Q → List Sym → Q
  | q, [] => q
  | q, s :: w => run (δ q s) w

theorem gen_iff_run (q : Q) (w : List Sym) :
    Gen abbGrammar q w ↔ run q w = .q3 := by
  induction w generalizing q with
  | nil =>
    constructor
    · intro h
      cases h with
      | fin hr => cases hr; rfl
      | unit hr _ => cases hr
    · intro h
      simp only [run] at h
      subst h
      exact .fin .fin
  | cons s w ih =>
    constructor
    · intro h
      cases h with
      | unit hr _ => cases hr
      | step hr hg =>
        cases hr
        exact (ih _).1 hg
    · intro h
      exact .step (.step q s) ((ih _).2 h)

/-- The grammar's language is exactly the DFA's. -/
theorem generates_iff_run (w : List Sym) :
    abbGrammar.Generates w ↔ run .q0 w = .q3 :=
  (generates_iff_gen abbGrammar w).trans (gen_iff_run _ w)

/-- Same, for the epsilon-NFA read off from the grammar. -/
theorem accepts_iff_run (w : List Sym) :
    abbGrammar.Accepts w ↔ run .q0 w = .q3 :=
  (generates_iff_accepts abbGrammar w).symm.trans (generates_iff_run w)

section samples
open Sym
-- accepted
example : abbGrammar.Accepts [a, b, b] := (accepts_iff_run _).2 (by decide)
example : abbGrammar.Accepts [a, a, b, b] := (accepts_iff_run _).2 (by decide)
example : abbGrammar.Accepts [b, a, b, b] := (accepts_iff_run _).2 (by decide)
example : abbGrammar.Accepts [a, b, a, b, a, b, b] := (accepts_iff_run _).2 (by decide)
example : abbGrammar.Accepts [b, b, a, b, b] := (accepts_iff_run _).2 (by decide)
-- rejected
example : ¬ abbGrammar.Accepts [] := fun h => absurd ((accepts_iff_run _).1 h) (by decide)
example : ¬ abbGrammar.Accepts [a, b] := fun h => absurd ((accepts_iff_run _).1 h) (by decide)
example : ¬ abbGrammar.Accepts [a, b, a] := fun h => absurd ((accepts_iff_run _).1 h) (by decide)
example : ¬ abbGrammar.Accepts [a, b, b, a] := fun h => absurd ((accepts_iff_run _).1 h) (by decide)
example : ¬ abbGrammar.Accepts [a, b, b, b] := fun h => absurd ((accepts_iff_run _).1 h) (by decide)
example : ¬ abbGrammar.Accepts [b, a, a] := fun h => absurd ((accepts_iff_run _).1 h) (by decide)
end samples

#print axioms CfgToNfa.generates_iff_accepts
#print axioms generates_iff_run
#print axioms accepts_iff_run

end CfgToNfaExample
