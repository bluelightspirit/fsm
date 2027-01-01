import sys
from pathlib import Path

PYTHON_SOURCE = Path(__file__).resolve().parents[1] / "src" / "python"
if str(PYTHON_SOURCE) not in sys.path:
    sys.path.insert(0, str(PYTHON_SOURCE))