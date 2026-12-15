"""Ask Lean through PyPantograph to resolve the generated language theorem."""

from pathlib import Path

from pantograph import Server


PROJECT = Path(__file__).resolve().parent
THEOREM = (
    "PyformlangCslibPoc.pyformlang_epsilon_nfa_to_cslib_dfa_preserves_language"
)


with Server(imports=["Poc"], project_path=str(PROJECT)) as server:
    declaration = server.env_inspect(THEOREM)
    print(f"PyPantograph resolved {THEOREM}")
    print(declaration)
