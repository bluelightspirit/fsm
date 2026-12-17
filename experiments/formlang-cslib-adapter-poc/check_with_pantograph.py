"""Ask Lean through PyPantograph to resolve the generated language theorem."""

from pathlib import Path

from pantograph import Server


PROJECT = Path(__file__).resolve().parent
THEOREM = (
    "PyformlangCslibPoc.pyformlang_epsilon_nfa_to_cslib_dfa_preserves_language"
)


TRANSDUCER_THEOREMS = (
    "PyformlangTransducerPoc.mealyTransducer",
    "PyformlangTransducerPoc.mooreTransducer",
    "PyformlangTransducerPoc.mealy_last_output_is_dfa_output",
    "PyformlangTransducerPoc.moore_last_output_is_dfa_output",
    "CfgToNfa.generates_iff_accepts",
    "CfgToNfa.generates_iff_gen",
    "CfgToNfa.accepts_iff_gen",
    "CfgToNfaExample.generates_iff_run",
    "CfgToNfaExample.accepts_iff_run",
    "CfgToCslib.generates_iff_accepts_ena",
    "CfgToCslib.generates_iff_mem_dfa_language",
    "CfgToCslib.listGrammar_generates_iff",
    "CfgGrammarsPoc.M0.grammar_language_poc_dfa",
    "CfgGrammarsPoc.M2.grammar_language_dfa",
)


with Server(imports=["Poc", "TransducerPoc", "CfgToNfa", "CfgToNfaExample", "CfgToCslib", "CfgGrammarsPoc"], project_path=str(PROJECT)) as server:
    for theorem in (THEOREM, *TRANSDUCER_THEOREMS):
        declaration = server.env_inspect(theorem)
        print(f"PyPantograph resolved {theorem}")
        print(declaration)
