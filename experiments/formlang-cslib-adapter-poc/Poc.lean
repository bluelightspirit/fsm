/- Generated from Pyformlang PythonRegex('(a|b)*abb') for a CSLib adapter experiment. -/
import Cslib.Computability.Automata.EpsilonNA.ToNA
import Cslib.Computability.Automata.NA.ToDA

open Cslib.Automata
open Cslib.Automata.Acceptor

namespace PyformlangCslibPoc

abbrev State := Fin 14
abbrev Symbol := Fin 2

def transitions : List (State × Option Symbol × State) :=
  [((⟨0, by decide⟩ : State), none, (⟨6, by decide⟩ : State)), ((⟨0, by decide⟩ : State), none, (⟨8, by decide⟩ : State)), ((⟨2, by decide⟩ : State), none, (⟨3, by decide⟩ : State)), ((⟨3, by decide⟩ : State), some (⟨1, by decide⟩ : Symbol), (⟨4, by decide⟩ : State)), ((⟨4, by decide⟩ : State), none, (⟨5, by decide⟩ : State)), ((⟨5, by decide⟩ : State), some (⟨1, by decide⟩ : Symbol), (⟨1, by decide⟩ : State)), ((⟨6, by decide⟩ : State), none, (⟨7, by decide⟩ : State)), ((⟨7, by decide⟩ : State), some (⟨0, by decide⟩ : Symbol), (⟨2, by decide⟩ : State)), ((⟨8, by decide⟩ : State), none, (⟨10, by decide⟩ : State)), ((⟨8, by decide⟩ : State), none, (⟨12, by decide⟩ : State)), ((⟨9, by decide⟩ : State), none, (⟨6, by decide⟩ : State)), ((⟨9, by decide⟩ : State), none, (⟨8, by decide⟩ : State)), ((⟨10, by decide⟩ : State), some (⟨0, by decide⟩ : Symbol), (⟨11, by decide⟩ : State)), ((⟨11, by decide⟩ : State), none, (⟨9, by decide⟩ : State)), ((⟨12, by decide⟩ : State), some (⟨1, by decide⟩ : Symbol), (⟨13, by decide⟩ : State)), ((⟨13, by decide⟩ : State), none, (⟨9, by decide⟩ : State))]

def source : εNA.FinAcc State Symbol where
  toNA := {
    toLTS := { Tr := fun state symbol target => (state, symbol, target) ∈ transitions }
    start := { state | state ∈ [(⟨0, by decide⟩ : State)] }
  }
  accept := { state | state ∈ [(⟨1, by decide⟩ : State)] }

def withoutEpsilon : NA.FinAcc State Symbol := source.toNAFinAcc

def subsetDFA : DA.FinAcc (Set State) Symbol := withoutEpsilon.toDAFinAcc

theorem pyformlang_epsilon_nfa_to_cslib_dfa_preserves_language :
    Acceptor.language subsetDFA = Acceptor.language source := by
  calc
    Acceptor.language subsetDFA = Acceptor.language withoutEpsilon :=
      NA.FinAcc.toDAFinAcc_language_eq
    _ = Acceptor.language source :=
      εNA.FinAcc.toNAFinAcc_language_eq

end PyformlangCslibPoc
