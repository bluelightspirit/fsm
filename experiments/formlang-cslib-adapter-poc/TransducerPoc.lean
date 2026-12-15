/- Generated from the DFA and Pyformlang FSTs for '(a|b)*abb'. -/
import Cslib.Computability.Automata.NA.EpsilonTransducer

open Cslib.Automata

namespace PyformlangTransducerPoc

abbrev State := Fin 5
abbrev Symbol := Fin 2
abbrev MooreState := Fin 6

def start : State := (⟨0, by decide⟩ : State)
def mooreStart : MooreState := (⟨5, by decide⟩ : MooreState)

def mealyRows : List (State × (Option Symbol × Option Bool) × State) :=
  [((⟨0, by decide⟩ : Fin 5), (some (⟨0, by decide⟩ : Fin 2), some false), (⟨3, by decide⟩ : Fin 5)), ((⟨0, by decide⟩ : Fin 5), (some (⟨1, by decide⟩ : Fin 2), some false), (⟨2, by decide⟩ : Fin 5)), ((⟨1, by decide⟩ : Fin 5), (some (⟨0, by decide⟩ : Fin 2), some false), (⟨3, by decide⟩ : Fin 5)), ((⟨1, by decide⟩ : Fin 5), (some (⟨1, by decide⟩ : Fin 2), some true), (⟨4, by decide⟩ : Fin 5)), ((⟨2, by decide⟩ : Fin 5), (some (⟨0, by decide⟩ : Fin 2), some false), (⟨3, by decide⟩ : Fin 5)), ((⟨2, by decide⟩ : Fin 5), (some (⟨1, by decide⟩ : Fin 2), some false), (⟨2, by decide⟩ : Fin 5)), ((⟨3, by decide⟩ : Fin 5), (some (⟨0, by decide⟩ : Fin 2), some false), (⟨3, by decide⟩ : Fin 5)), ((⟨3, by decide⟩ : Fin 5), (some (⟨1, by decide⟩ : Fin 2), some false), (⟨1, by decide⟩ : Fin 5)), ((⟨4, by decide⟩ : Fin 5), (some (⟨0, by decide⟩ : Fin 2), some false), (⟨3, by decide⟩ : Fin 5)), ((⟨4, by decide⟩ : Fin 5), (some (⟨1, by decide⟩ : Fin 2), some false), (⟨2, by decide⟩ : Fin 5))]

def mooreRows : List (MooreState × (Option Symbol × Option Bool) × MooreState) :=
  [((⟨5, by decide⟩ : Fin 6), (none, some false), (⟨0, by decide⟩ : Fin 6)), ((⟨0, by decide⟩ : Fin 6), (some (⟨0, by decide⟩ : Fin 2), some false), (⟨3, by decide⟩ : Fin 6)), ((⟨0, by decide⟩ : Fin 6), (some (⟨1, by decide⟩ : Fin 2), some false), (⟨2, by decide⟩ : Fin 6)), ((⟨1, by decide⟩ : Fin 6), (some (⟨0, by decide⟩ : Fin 2), some false), (⟨3, by decide⟩ : Fin 6)), ((⟨1, by decide⟩ : Fin 6), (some (⟨1, by decide⟩ : Fin 2), some true), (⟨4, by decide⟩ : Fin 6)), ((⟨2, by decide⟩ : Fin 6), (some (⟨0, by decide⟩ : Fin 2), some false), (⟨3, by decide⟩ : Fin 6)), ((⟨2, by decide⟩ : Fin 6), (some (⟨1, by decide⟩ : Fin 2), some false), (⟨2, by decide⟩ : Fin 6)), ((⟨3, by decide⟩ : Fin 6), (some (⟨0, by decide⟩ : Fin 2), some false), (⟨3, by decide⟩ : Fin 6)), ((⟨3, by decide⟩ : Fin 6), (some (⟨1, by decide⟩ : Fin 2), some false), (⟨1, by decide⟩ : Fin 6)), ((⟨4, by decide⟩ : Fin 6), (some (⟨0, by decide⟩ : Fin 2), some false), (⟨3, by decide⟩ : Fin 6)), ((⟨4, by decide⟩ : Fin 6), (some (⟨1, by decide⟩ : Fin 2), some false), (⟨2, by decide⟩ : Fin 6))]

def mealyTransducer : NA.εTransducer State (Option Symbol) (Option Bool) where
  toNA := {
    toLTS := { Tr := fun state label target => (state, label, target) ∈ mealyRows }
    start := { state | state = start }
  }
  accept := Set.univ

def mooreTransducer : NA.εTransducer MooreState (Option Symbol) (Option Bool) where
  toNA := {
    toLTS := { Tr := fun state label target => (state, label, target) ∈ mooreRows }
    start := { state | state = mooreStart }
  }
  accept := Set.univ

def step (state : State) (symbol : Symbol) : State :=
  match state.val, symbol.val with
  | 0, 0 => (⟨3, by decide⟩ : State)
  | 0, 1 => (⟨2, by decide⟩ : State)
  | 1, 0 => (⟨3, by decide⟩ : State)
  | 1, 1 => (⟨4, by decide⟩ : State)
  | 2, 0 => (⟨3, by decide⟩ : State)
  | 2, 1 => (⟨2, by decide⟩ : State)
  | 3, 0 => (⟨3, by decide⟩ : State)
  | 3, 1 => (⟨1, by decide⟩ : State)
  | 4, 0 => (⟨3, by decide⟩ : State)
  | 4, 1 => (⟨2, by decide⟩ : State)
  | _, _ => state

def stateOutput (state : State) : Bool :=
  match state.val with
  | 0 => false
  | 1 => false
  | 2 => false
  | 3 => false
  | 4 => true
  | _ => false

def runState (state : State) (input : List Symbol) : State :=
  input.foldl step state

def mealyTrace : State → List Symbol → List Bool
  | _, [] => []
  | state, symbol :: rest =>
      stateOutput (step state symbol) :: mealyTrace (step state symbol) rest

def mooreTrace : State → List Symbol → List Bool
  | state, [] => [stateOutput state]
  | state, symbol :: rest =>
      stateOutput state :: mooreTrace (step state symbol) rest

theorem mealy_last_output_is_dfa_output (state : State) (input : List Symbol)
    (nonempty : input ≠ []) :
    (mealyTrace state input).getLast? = some (stateOutput (runState state input)) := by
  induction input generalizing state with
  | nil => contradiction
  | cons symbol rest ih =>
      cases rest with
      | nil => simp [mealyTrace, runState]
      | cons next rest =>
          have tail := ih (step state symbol) (by simp)
          simpa [mealyTrace, runState] using tail

theorem moore_last_output_is_dfa_output (state : State) (input : List Symbol) :
    (mooreTrace state input).getLast? = some (stateOutput (runState state input)) := by
  induction input generalizing state with
  | nil => simp [mooreTrace, runState]
  | cons symbol rest ih =>
      cases rest with
      | nil => simp [mooreTrace, runState]
      | cons next rest =>
          have tail := ih (step state symbol)
          simpa [mooreTrace, runState] using tail

example : mealyTrace start [(⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol)] = [false, false, true] := by decide
example : mooreTrace start [(⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol)] = [false, false, false, true] := by decide
example : mealyTrace start [(⟨0, by decide⟩ : Symbol), (⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol)] = [false, false, false, true] := by decide
example : mooreTrace start [(⟨0, by decide⟩ : Symbol), (⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol)] = [false, false, false, false, true] := by decide
example : mealyTrace start [(⟨1, by decide⟩ : Symbol), (⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol)] = [false, false, false, true] := by decide
example : mooreTrace start [(⟨1, by decide⟩ : Symbol), (⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol)] = [false, false, false, false, true] := by decide
example : mealyTrace start [(⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol)] = [false, false, false, false, false, false, true] := by decide
example : mooreTrace start [(⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol)] = [false, false, false, false, false, false, false, true] := by decide
example : mealyTrace start [(⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol)] = [false, false, false, false, true] := by decide
example : mooreTrace start [(⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol)] = [false, false, false, false, false, true] := by decide
example : mealyTrace start [] = [] := by decide
example : mooreTrace start [] = [false] := by decide
example : mealyTrace start [(⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol)] = [false, false] := by decide
example : mooreTrace start [(⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol)] = [false, false, false] := by decide
example : mealyTrace start [(⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨0, by decide⟩ : Symbol)] = [false, false, false] := by decide
example : mooreTrace start [(⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨0, by decide⟩ : Symbol)] = [false, false, false, false] := by decide
example : mealyTrace start [(⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨0, by decide⟩ : Symbol)] = [false, false, true, false] := by decide
example : mooreTrace start [(⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨0, by decide⟩ : Symbol)] = [false, false, false, true, false] := by decide
example : mealyTrace start [(⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol)] = [false, false, true, false] := by decide
example : mooreTrace start [(⟨0, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : Symbol)] = [false, false, false, true, false] := by decide
example : mealyTrace start [(⟨1, by decide⟩ : Symbol), (⟨0, by decide⟩ : Symbol), (⟨0, by decide⟩ : Symbol)] = [false, false, false] := by decide
example : mooreTrace start [(⟨1, by decide⟩ : Symbol), (⟨0, by decide⟩ : Symbol), (⟨0, by decide⟩ : Symbol)] = [false, false, false, false] := by decide

end PyformlangTransducerPoc
