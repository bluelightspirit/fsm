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
)


with Server(imports=["Poc", "TransducerPoc"], project_path=str(PROJECT)) as server:
    for theorem in (THEOREM, *TRANSDUCER_THEOREMS):
        declaration = server.env_inspect(theorem)
        print(f"PyPantograph resolved {theorem}")
        print(declaration)
