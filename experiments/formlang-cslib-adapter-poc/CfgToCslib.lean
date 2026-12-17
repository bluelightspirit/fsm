import CfgToNfa
import Cslib.Computability.Automata.EpsilonNA.ToNA
import Cslib.Computability.Automata.NA.ToDA

/-!
# Bridge: right-linear grammars <-> CSLib `εNA.FinAcc`

`CfgToNfa.lean` proves that a right-linear grammar and the epsilon-NFA read off from it have the
same language, using a self-contained NFA semantics. This file connects that to CSLib:

* `ofEna M` is the right-linear grammar of a CSLib `εNA.FinAcc` `M`. Nonterminals are
  `Option State`; `none` is a fresh start symbol with `S → q` for every start state `q`
  (this is exactly the grammar shape built by `machine_to_right_linear_cfg` in Python).
* `generates_iff_accepts_ena`: `(ofEna M).Generates w ↔ Acceptor.Accepts M w`, where `Accepts`
  is CSLib's own acceptance (`∃ s ∈ start, ∃ s' ∈ accept, SMTr s (w.map some) s'`).
* `generates_iff_mem_dfa_language`: composed with CSLib's `toNAFinAcc` / `toDAFinAcc` language
  lemmas, the grammar's language equals the language of the CSLib subset-construction DFA.
* `mkEna`, `rulesOf`, `listGrammar`, `listGrammar_generates_iff`: the finite, list-based form the
  Python exporter targets (see `generate_cfg_lean.py`).
-/

open Cslib Cslib.Automata
open CfgToNfa

deriving instance DecidableEq for CfgToNfa.Rule

namespace CfgToCslib

variable {S Sym : Type}

/-- The right-linear grammar of a CSLib epsilon-NFA. `none` is the fresh start symbol. -/
def ofEna (M : εNA.FinAcc S Sym) : Grammar (Option S) Sym where
  start := none
  rules
    | .step (some s) a (some t) => M.Tr s (some a) t
    | .unit (some s) (some t)   => M.Tr s none t
    | .unit none (some s)       => s ∈ M.start
    | .fin (some s)             => s ∈ M.accept
    | _                         => False

/-- One epsilon edge of `M` is an epsilon move of the grammar's NFA. -/
private theorem move_eps (M : εNA.FinAcc S Sym) {s t : S} (w : List Sym) (h : M.Tr s none t) :
    Move (ofEna M) (some s, w) (some t, w) :=
  Move.eps (Tr.unit (G := ofEna M) (A := some s) (B := some t) h)

/-- One `a`-edge of `M` is a read move of the grammar's NFA. -/
private theorem move_read (M : εNA.FinAcc S Sym) {s t : S} {a : Sym} (w : List Sym)
    (h : M.Tr s (some a) t) : Move (ofEna M) (some s, a :: w) (some t, w) :=
  Move.read (Tr.step (G := ofEna M) (A := some s) (B := some t) h)

/-- The fresh start symbol moves to any start state of `M` by an epsilon move. -/
private theorem move_start (M : εNA.FinAcc S Sym) {s : S} (w : List Sym) (h : s ∈ M.start) :
    Move (ofEna M) (none, w) (some s, w) :=
  Move.eps (Tr.unit (G := ofEna M) (A := none) (B := some s) h)

private theorem star_trans {α : Type} {r : α → α → Prop} {a b c : α}
    (h₁ : Star r a b) (h₂ : Star r b c) : Star r a c := by
  induction h₁ with
  | refl => exact h₂
  | head h _ ih => exact .head h (ih h₂)

/-- Transitions out of a `some` state stay in `some` states and are transitions of `M`. -/
private theorem tr_from_some (M : εNA.FinAcc S Sym) {s : S} {o : Option Sym} {B : Option S}
    (h : Tr (ofEna M) (some s) o B) : ∃ t, B = some t ∧ M.Tr s o t := by
  cases h with
  | step hr =>
    cases B with
    | none => exact absurd hr (by intro h; exact h)
    | some t => exact ⟨t, rfl, hr⟩
  | unit hr =>
    cases B with
    | none => exact absurd hr (by intro h; exact h)
    | some t => exact ⟨t, rfl, hr⟩

/-- From the fresh start symbol the only moves are epsilon moves to a start state. -/
private theorem tr_from_none (M : εNA.FinAcc S Sym) {o : Option Sym} {B : Option S}
    (h : Tr (ofEna M) none o B) : o = none ∧ ∃ t, B = some t ∧ t ∈ M.start := by
  cases h with
  | step hr => exact absurd hr (by intro h; exact h)
  | unit hr =>
    cases B with
    | none => exact absurd hr (by intro h; exact h)
    | some t => exact ⟨rfl, t, rfl, hr⟩

/-- A CSLib saturated τ-path is a chain of epsilon moves of the grammar's NFA. -/
private theorem star_of_τSTr (M : εNA.FinAcc S Sym) {s t : S} (h : M.τSTr s t) (w : List Sym) :
    Star (Move (ofEna M)) (some s, w) (some t, w) := by
  induction h with
  | refl => exact .refl _
  | tail _ hbc ih =>
    exact star_trans ih (.head (move_eps M w hbc) (.refl _))

/-- CSLib acceptance run ⇒ run of the grammar's NFA. -/
private theorem star_of_smtr (M : εNA.FinAcc S Sym) {s t : S} {μs : List (Option Sym)}
    (h : M.SMTr s μs t) :
    ∀ xs : List Sym, μs = xs.map some → Star (Move (ofEna M)) (some s, xs) (some t, []) := by
  induction h with
  | τ hs =>
    intro xs hxs
    cases xs with
    | cons x xs => cases hxs
    | nil =>
      exact star_of_τSTr M ((LTS.sTr_τSTr_iff _).1 hs) []
  | stepL hs _ ih =>
    intro xs hxs
    cases xs with
    | nil => cases hxs
    | cons x xs =>
      cases hxs
      cases hs with
      | tr h1 h2 h3 =>
        exact star_trans (star_of_τSTr M h1 (x :: xs))
          (.head (move_read M xs h2)
            (star_trans (star_of_τSTr M h3 xs) (ih xs rfl)))

/-- Run of the grammar's NFA from a `some` state ⇒ CSLib acceptance run. -/
private theorem smtr_of_star (M : εNA.FinAcc S Sym) {c d : Option S × List Sym}
    (h : Star (Move (ofEna M)) c d) :
    ∀ (s t : S) (xs : List Sym), c = (some s, xs) → d = (some t, []) →
      M.SMTr s (xs.map some) t := by
  induction h with
  | refl =>
    intro s t xs hc hd
    rw [hc] at hd
    have h1 := (Prod.mk.inj hd).1
    have h2 := (Prod.mk.inj hd).2
    cases h1; cases h2
    exact LTS.SMTr.refl _ _
  | head hm _ ih =>
    intro s t xs hc hd
    cases hm with
    | read ht =>
      cases hc
      obtain ⟨t', hB, hTr⟩ := tr_from_some M ht
      cases hB
      have := ih t' t _ rfl hd
      exact LTS.SMTr.stepL (LTS.STr.single hTr) this
    | eps ht =>
      cases hc
      obtain ⟨t', hB, hTr⟩ := tr_from_some M ht
      cases hB
      have h1 : M.SMTr _ [] t' := LTS.SMTr.τ (LTS.STr.single hTr)
      have := LTS.SMTr.comp h1 (ih t' t _ rfl hd)
      simpa using this

/-- **Bridge theorem.** The grammar of a CSLib epsilon-NFA generates exactly the words that CSLib's
`εNA.FinAcc` accepts. -/
theorem generates_iff_accepts_ena (M : εNA.FinAcc S Sym) (w : List Sym) :
    (ofEna M).Generates w ↔ Acceptor.Accepts M w := by
  refine (generates_iff_accepts (ofEna M) w).trans ?_
  constructor
  · rintro ⟨f, hf, hs⟩
    cases hs with
    | refl => exact absurd hf (by intro h; exact h)
    | head hm hrest =>
      cases hm with
      | read ht =>
        obtain ⟨h1, _⟩ := tr_from_none M ht
        cases h1
      | eps ht =>
        obtain ⟨_, s, hB, hs0⟩ := tr_from_none M ht
        cases hB
        cases f with
        | none => exact absurd hf (by intro h; exact h)
        | some f' =>
          exact ⟨s, hs0, f', hf, smtr_of_star M hrest s f' w rfl rfl⟩
  · rintro ⟨s, hs, s', hs', h⟩
    exact ⟨some s', hs', .head (move_start M w hs) (star_of_smtr M h w rfl)⟩

theorem generates_iff_mem_language (M : εNA.FinAcc S Sym) (w : List Sym) :
    (ofEna M).Generates w ↔ w ∈ Acceptor.language M :=
  (generates_iff_accepts_ena M w).trans Iff.rfl

/-- The grammar's language equals the language of CSLib's subset-construction DFA. -/
theorem generates_iff_mem_dfa_language (M : εNA.FinAcc S Sym) (w : List Sym) :
    (ofEna M).Generates w ↔ w ∈ Acceptor.language M.toNAFinAcc.toDAFinAcc := by
  have h : Acceptor.language M.toNAFinAcc.toDAFinAcc = Acceptor.language M :=
    NA.FinAcc.toDAFinAcc_language_eq.trans εNA.FinAcc.toNAFinAcc_language_eq
  rw [h]
  exact generates_iff_mem_language M w

/-! ## List-based machines and grammars (the form the Python exporter emits) -/

/-- The epsilon-NFA with the given transition list, start states and accepting states
(same shape as `PyformlangCslibPoc.source`). -/
def mkEna (trs : List (S × Option Sym × S)) (st acc : List S) : εNA.FinAcc S Sym where
  toNA := {
    toLTS := { Tr := fun s a t => (s, a, t) ∈ trs }
    start := { s | s ∈ st }
  }
  accept := { s | s ∈ acc }

/-- The right-linear rules of `mkEna trs st acc`, as a list. -/
def rulesOf (trs : List (S × Option Sym × S)) (st acc : List S) : List (Rule (Option S) Sym) :=
  trs.map (fun e => match e.2.1 with
      | some a => Rule.step (some e.1) a (some e.2.2)
      | none => Rule.unit (some e.1) (some e.2.2))
    ++ st.map (fun s => Rule.unit none (some s))
    ++ acc.map (fun s => Rule.fin (some s))

def listGrammar {N T : Type} (rs : List (Rule N T)) (start : N) : Grammar N T :=
  ⟨start, fun r => r ∈ rs⟩

theorem mem_rulesOf_iff (trs : List (S × Option Sym × S)) (st acc : List S) (r : Rule (Option S) Sym) :
    r ∈ rulesOf trs st acc ↔ (ofEna (mkEna trs st acc)).rules r := by
  simp only [rulesOf, List.mem_append, List.mem_map]
  constructor
  · rintro ((⟨⟨s', o, t'⟩, he, hf⟩ | ⟨s', hs', hf⟩) | ⟨s', hs', hf⟩)
    · cases o
      · subst hf; exact he
      · subst hf; exact he
    · subst hf; exact hs'
    · subst hf; exact hs'
  · intro h
    cases r with
    | step A a B =>
      cases A with
      | none => exact False.elim h
      | some s =>
        cases B with
        | none => exact False.elim h
        | some t => exact Or.inl (Or.inl ⟨(s, some a, t), h, rfl⟩)
    | unit A B =>
      cases A with
      | none =>
        cases B with
        | none => exact False.elim h
        | some t => exact Or.inl (Or.inr ⟨t, h, rfl⟩)
      | some s =>
        cases B with
        | none => exact False.elim h
        | some t => exact Or.inl (Or.inl ⟨(s, none, t), h, rfl⟩)
    | fin A =>
      cases A with
      | none => exact False.elim h
      | some s => exact Or.inr ⟨s, h, rfl⟩

/-- Two grammars with the same start symbol and rule sets have the same language. -/
theorem generates_congr {N T : Type} {G H : Grammar N T} (hs : G.start = H.start)
    (hr : ∀ r, G.rules r ↔ H.rules r) : G = H := by
  cases G with
  | mk s1 r1 =>
    cases H with
    | mk s2 r2 =>
      simp only at hs
      subst hs
      have : r1 = r2 := funext fun r => propext (hr r)
      subst this
      rfl

/-- **Python link, generic part.** If a rule list `rs` has the same members as `rulesOf trs st acc`,
then the grammar `listGrammar rs none` generates exactly the language of `mkEna trs st acc`. -/
theorem listGrammar_generates_iff (trs : List (S × Option Sym × S)) (st acc : List S)
    (rs : List (Rule (Option S) Sym))
    (hsub : ∀ r ∈ rs, r ∈ rulesOf trs st acc) (hsup : ∀ r ∈ rulesOf trs st acc, r ∈ rs)
    (w : List Sym) :
    (listGrammar rs none).Generates w ↔ w ∈ Acceptor.language (mkEna trs st acc) := by
  have hG : listGrammar rs none = ofEna (mkEna trs st acc) :=
    generates_congr rfl fun r =>
      ⟨fun h => (mem_rulesOf_iff trs st acc r).1 (hsub r h),
       fun h => hsup r ((mem_rulesOf_iff trs st acc r).2 h)⟩
  rw [hG]
  exact generates_iff_mem_language _ w

theorem listGrammar_generates_iff_dfa (trs : List (S × Option Sym × S)) (st acc : List S)
    (rs : List (Rule (Option S) Sym))
    (hsub : ∀ r ∈ rs, r ∈ rulesOf trs st acc) (hsup : ∀ r ∈ rulesOf trs st acc, r ∈ rs)
    (w : List Sym) :
    (listGrammar rs none).Generates w ↔
      w ∈ Acceptor.language (mkEna trs st acc).toNAFinAcc.toDAFinAcc := by
  have hG : listGrammar rs none = ofEna (mkEna trs st acc) :=
    generates_congr rfl fun r =>
      ⟨fun h => (mem_rulesOf_iff trs st acc r).1 (hsub r h),
       fun h => hsup r ((mem_rulesOf_iff trs st acc r).2 h)⟩
  rw [hG]
  exact generates_iff_mem_dfa_language _ w

end CfgToCslib
