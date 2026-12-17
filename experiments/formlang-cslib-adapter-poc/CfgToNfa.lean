/-!
# Right-linear grammars and epsilon-NFAs generate the same language

Core-Lean-only (no Mathlib/CSLib), so it builds fast and is independent of the CSLib pin.

The Python test `test_cfg_back_to_machines.py` builds, for each machine, a right-linear CFG with
rules `A → a B`, `A → B` and `A → ε`, and then reads the grammar back as an epsilon-NFA
(`A → a B` is an `a`-edge, `A → B` an epsilon edge, `A → ε` makes `A` final).
This file proves that this reading is correct for *every* such grammar:

  `G.Generates w ↔ G.Accepts w`

where
* `Generates` is defined by actual derivation steps on sentential forms (terminal prefix plus at
  most one nonterminal), and
* `Accepts` is defined by runs of the epsilon-NFA on configurations (state, unread input).

It is only about right-linear grammars. A general CFG can be nonregular, so no such statement can
hold for all CFGs.
-/

namespace CfgToNfa

/-- Reflexive-transitive closure, head-style. -/
inductive Star {α : Type} (r : α → α → Prop) : α → α → Prop
  | refl (a : α) : Star r a a
  | head {a b c : α} : r a b → Star r b c → Star r a c

theorem Star.single {α : Type} {r : α → α → Prop} {a b : α} (h : r a b) : Star r a b :=
  .head h (.refl b)

/-- The three kinds of right-linear rule. -/
inductive Rule (N T : Type) where
  | step (A : N) (a : T) (B : N)   -- A → a B
  | unit (A B : N)                 -- A → B
  | fin  (A : N)                   -- A → ε

structure Grammar (N T : Type) where
  start : N
  rules : Rule N T → Prop

variable {N T : Type}

/-! ## Grammar side: derivations on sentential forms -/

/-- A sentential form: terminals produced so far, and the nonterminal still to expand (if any). -/
abbrev Form (N T : Type) := List T × Option N

inductive Derive (G : Grammar N T) : Form N T → Form N T → Prop
  | step {pre : List T} {A : N} {a : T} {B : N} :
      G.rules (.step A a B) → Derive G (pre, some A) (pre ++ [a], some B)
  | unit {pre : List T} {A B : N} :
      G.rules (.unit A B) → Derive G (pre, some A) (pre, some B)
  | fin {pre : List T} {A : N} :
      G.rules (.fin A) → Derive G (pre, some A) (pre, none)

/-- `w` is derivable from the start symbol. -/
def Grammar.Generates (G : Grammar N T) (w : List T) : Prop :=
  Star (Derive G) ([], some G.start) (w, none)

/-! ## Automaton side: the epsilon-NFA read off the grammar -/

inductive Tr (G : Grammar N T) : N → Option T → N → Prop
  | step {A : N} {a : T} {B : N} : G.rules (.step A a B) → Tr G A (some a) B
  | unit {A B : N} : G.rules (.unit A B) → Tr G A none B

/-- Accepting states: those with a rule `A → ε`. -/
def Final (G : Grammar N T) (A : N) : Prop := G.rules (.fin A)

/-- Configuration move: read one symbol, or take an epsilon edge. -/
inductive Move (G : Grammar N T) : N × List T → N × List T → Prop
  | read {A B : N} {a : T} {w : List T} : Tr G A (some a) B → Move G (A, a :: w) (B, w)
  | eps  {A B : N} {w : List T} : Tr G A none B → Move G (A, w) (B, w)

def Grammar.Accepts (G : Grammar N T) (w : List T) : Prop :=
  ∃ f, Final G f ∧ Star (Move G) (G.start, w) (f, [])

/-! ## Bridge: `Gen A w` ("A derives w") -/

inductive Gen (G : Grammar N T) : N → List T → Prop
  | fin {A : N} : G.rules (.fin A) → Gen G A []
  | unit {A B : N} {w : List T} : G.rules (.unit A B) → Gen G B w → Gen G A w
  | step {A B : N} {a : T} {w : List T} : G.rules (.step A a B) → Gen G B w → Gen G A (a :: w)

/-- NFA run to an accepting state ⇒ `Gen`. -/
theorem gen_of_run (G : Grammar N T) {c d : N × List T} (h : Star (Move G) c d) :
    ∀ A w f, c = (A, w) → d = (f, []) → Final G f → Gen G A w := by
  induction h with
  | refl c =>
    intro A w f hc hd hf
    cases hc
    have := Prod.mk.inj hd
    obtain ⟨h1, h2⟩ := this
    subst h1; subst h2
    exact .fin hf
  | head hm _ ih =>
    intro A w f hc hd hf
    cases hm with
    | read ht =>
      cases hc
      cases ht with
      | step hr => exact .step hr (ih _ _ f rfl hd hf)
    | eps ht =>
      cases hc
      cases ht with
      | unit hr => exact .unit hr (ih _ _ f rfl hd hf)

/-- `Gen` ⇒ NFA run to an accepting state. -/
theorem run_of_gen (G : Grammar N T) {A : N} {w : List T} (h : Gen G A w) :
    ∃ f, Final G f ∧ Star (Move G) (A, w) (f, []) := by
  induction h with
  | fin hr => exact ⟨_, hr, .refl _⟩
  | unit hr _ ih =>
    obtain ⟨f, hf, hs⟩ := ih
    exact ⟨f, hf, .head (.eps (.unit hr)) hs⟩
  | step hr _ ih =>
    obtain ⟨f, hf, hs⟩ := ih
    exact ⟨f, hf, .head (.read (.step hr)) hs⟩

/-- `Gen` ⇒ derivation (for every already-produced prefix). -/
theorem derive_of_gen (G : Grammar N T) {A : N} {w : List T} (h : Gen G A w) :
    ∀ pre : List T, Star (Derive G) (pre, some A) (pre ++ w, none) := by
  induction h with
  | fin hr =>
    intro pre
    simpa using Star.single (Derive.fin hr)
  | unit hr _ ih =>
    intro pre
    exact .head (Derive.unit hr) (ih pre)
  | @step A B a w hr _ ih =>
    intro pre
    have := ih (pre ++ [a])
    simpa using Star.head (Derive.step (pre := pre) hr) this

/-- Nothing derives from a form with no nonterminal. -/
theorem star_none (G : Grammar N T) {x y : Form N T} (h : Star (Derive G) x y) :
    ∀ p, x = (p, none) → y = (p, none) := by
  induction h with
  | refl => intro p hx; exact hx
  | head hd _ _ =>
    intro p hx
    cases hd <;> cases hx

/-- Derivation ⇒ `Gen`. -/
theorem gen_of_derive (G : Grammar N T) {x y : Form N T} (h : Star (Derive G) x y) :
    ∀ pre A v, x = (pre, some A) → y = (v, none) → ∃ w, v = pre ++ w ∧ Gen G A w := by
  induction h with
  | refl =>
    intro pre A v hx hy
    rw [hx] at hy
    cases hy
  | head hd _ ih =>
    intro pre A v hx hy
    cases hd with
    | step hr =>
      cases hx
      obtain ⟨w, hv, hg⟩ := ih _ _ v rfl hy
      exact ⟨_ :: w, by simpa using hv, .step hr hg⟩
    | unit hr =>
      cases hx
      obtain ⟨w, hv, hg⟩ := ih _ _ v rfl hy
      exact ⟨w, hv, .unit hr hg⟩
    | fin hr =>
      cases hx
      have := star_none G ‹_› _ rfl
      rw [hy] at this
      have h2 := (Prod.mk.inj this).1
      exact ⟨[], by simpa using h2, .fin hr⟩

theorem generates_iff_gen (G : Grammar N T) (w : List T) :
    G.Generates w ↔ Gen G G.start w := by
  constructor
  · intro h
    obtain ⟨w', hv, hg⟩ := gen_of_derive G h [] G.start w rfl rfl
    simpa [hv] using hg
  · intro h
    have := derive_of_gen G h []
    simpa [Grammar.Generates] using this

theorem accepts_iff_gen (G : Grammar N T) (w : List T) :
    G.Accepts w ↔ Gen G G.start w := by
  constructor
  · rintro ⟨f, hf, hs⟩
    exact gen_of_run G hs G.start w f rfl rfl hf
  · intro h
    exact run_of_gen G h

/-- **Main theorem.** A right-linear grammar and the epsilon-NFA read off from it have the same
language. -/
theorem generates_iff_accepts (G : Grammar N T) (w : List T) :
    G.Generates w ↔ G.Accepts w :=
  (generates_iff_gen G w).trans (accepts_iff_gen G w).symm

end CfgToNfa
