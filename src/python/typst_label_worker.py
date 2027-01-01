"""Compile a single math-only Typst label in a bounded subprocess."""
import json
import sys
import tempfile

from regex_worker import limit_linux_address_space, limit_windows_job


def math_only(text):
    quoted = False
    escaped = False
    for index, char in enumerate(text):
        if escaped:
            if not quoted and char in "#$":
                return False
            escaped = False
        elif char == "\\":
            escaped = True
        elif char == '"':
            quoted = not quoted
        elif not quoted and (char in "#$`" or text[index:index + 2] in ("//", "/*")):
            return False
    return True


def main():
    limit_linux_address_space()
    limit_windows_job()
    payload = json.load(sys.stdin)
    text = payload.get("text") if isinstance(payload, dict) else None
    if not isinstance(text, str) or len(text) > 4096:
        raise ValueError("A Typst math label must be a string of at most 4096 characters.")
    if not math_only(text):
        json.dump({"unavailable": "Typst preview supports math only; code, comments, raw text and additional math delimiters are not allowed."}, sys.stdout)
        return
    try:
        import typst
    except ModuleNotFoundError as exc:
        if exc.name != "typst":
            raise
        json.dump({"unavailable": "Typst label preview requires typst-py; install requirements-optional.txt and restart the server."}, sys.stdout)
        return
    source = (
        "#set page(width: auto, height: auto, margin: 2pt, fill: none)\n"
        "#set text(size: 18pt, fill: black, top-edge: \"bounds\", bottom-edge: \"bounds\")\n$" + text + "$"
    )
    with tempfile.TemporaryDirectory(prefix="fsm-typst-label-") as root:
        try:
            svg = typst.compile(source.encode("utf-8"), root=root, format="svg",
                                package_path=root, package_cache_path=root)
        except typst.TypstError as exc:
            json.dump({"error": str(exc)[:1000]}, sys.stdout)
            return
    if len(svg) > 1_000_000:
        raise ValueError("Compiled Typst label exceeds the preview size limit.")
    json.dump({"svg": svg.decode("utf-8")}, sys.stdout)


if __name__ == "__main__":
    main()
