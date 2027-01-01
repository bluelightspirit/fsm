#!/usr/bin/env python3
"""Build and serve the FSM editor with one command:

    python3 src/python/server.py       # http://localhost:8000
    python3 src/python/server.py 9000  # different port

Rebuilds the browser bundle automatically whenever JavaScript under src/ changes."""

import argparse
import functools
import http.server
import os
import subprocess
import sys
import threading
import time
import json
from urllib.parse import urlparse

from lean_integration import check_with_pypantograph

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WWW = os.path.join(ROOT, "www")
BUILD_SCRIPT = os.path.join(ROOT, "src", "python", "build.py")
REGEX_WORKER = os.path.join(ROOT, "src", "python", "regex_worker.py")
TYPST_LABEL_WORKER = os.path.join(ROOT, "src", "python", "typst_label_worker.py")
REGEX_TIMEOUT_SECONDS = 10
REGEX_WORKER_SLOTS = threading.BoundedSemaphore(2)
TYPST_LABEL_SLOTS = threading.BoundedSemaphore(2)


class RegexWorkerBusy(Exception):
    pass


class RegexWorkerTimeout(Exception):
    pass


def run_typst_label_worker(payload):
    if not TYPST_LABEL_SLOTS.acquire(blocking=False):
        raise RegexWorkerBusy("Typst preview is busy; try again.")
    try:
        try:
            process = subprocess.run(
                [sys.executable, TYPST_LABEL_WORKER], input=json.dumps(payload),
                capture_output=True, text=True, timeout=10,
            )
        except subprocess.TimeoutExpired as exc:
            raise RegexWorkerTimeout("Typst label preview exceeded its 10-second time limit.") from exc
        if process.returncode:
            raise RuntimeError("Typst preview worker failed: " + process.stderr.strip()[:500])
        try:
            result = json.loads(process.stdout)
        except json.JSONDecodeError as exc:
            raise RuntimeError("Typst preview worker returned invalid JSON.") from exc
        if not isinstance(result, dict) or not any(isinstance(result.get(key), str) for key in ("svg", "error", "unavailable")):
            raise RuntimeError("Typst preview worker returned an invalid response.")
        return result
    finally:
        TYPST_LABEL_SLOTS.release()


def run_regex_worker(payload):
    if not REGEX_WORKER_SLOTS.acquire(blocking=False):
        raise RegexWorkerBusy("Regex conversion is busy; try again when another conversion finishes.")
    try:
        try:
            env = os.environ.copy()
            if sys.platform.startswith("linux") or sys.platform == "win32":
                env.update(OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1",
                           MKL_NUM_THREADS="1", NUMEXPR_NUM_THREADS="1")
            process = subprocess.run(
                [sys.executable, REGEX_WORKER], input=json.dumps(payload),
                capture_output=True, text=True, timeout=REGEX_TIMEOUT_SECONDS, env=env,
            )
        except subprocess.TimeoutExpired as exc:
            raise RegexWorkerTimeout(
                f"Regex conversion exceeded the {REGEX_TIMEOUT_SECONDS}-second time limit."
            ) from exc
        if process.returncode:
            detail = process.stderr.strip()[:500]
            raise RuntimeError(f"Regex conversion worker failed (exit {process.returncode}): {detail}")
        try:
            result = json.loads(process.stdout)
        except json.JSONDecodeError as exc:
            raise RuntimeError("Regex conversion worker returned invalid JSON.") from exc
        if not isinstance(result, dict):
            raise RuntimeError("Regex conversion worker returned an invalid response.")
        if "error" in result:
            raise ValueError(result["error"])
        if not isinstance(result.get("automaton"), dict):
            raise RuntimeError("Regex conversion worker returned no automaton.")
        return result["automaton"]
    finally:
        REGEX_WORKER_SLOTS.release()


def build():
    r = subprocess.run([sys.executable, BUILD_SCRIPT], cwd=ROOT, capture_output=True, text=True)
    out = (r.stdout + r.stderr).strip()
    print(("[build] " if r.returncode == 0 else "[build FAILED] ") + out, flush=True)
    return r.returncode == 0


def newest_mtime():
    newest = os.path.getmtime(BUILD_SCRIPT)
    for base, _dirs, files in os.walk(os.path.join(ROOT, "src")):
        for name in files:
            if name.endswith(".js"):
                newest = max(newest, os.path.getmtime(os.path.join(base, name)))
    return newest


def watch():
    last = newest_mtime()
    while True:
        time.sleep(0.7)
        try:
            now = newest_mtime()
        except OSError:
            continue  # a file vanished mid-save; try again
        if now != last:
            last = now
            build()


class Handler(http.server.SimpleHTTPRequestHandler):
    def _send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        endpoint = urlparse(self.path).path
        if endpoint not in ("/api/lean/check", "/api/automata/regex", "/api/automata/lean-regex-check", "/api/labels/typst"):
            self._send_json(404, {"error": "Not found"})
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size <= 0 or size > 512_000:
                self._send_json(413, {"error": "Request must be between 1 byte and 512 KB"})
                return
            payload = json.loads(self.rfile.read(size).decode("utf-8"))
            if endpoint == "/api/labels/typst":
                if not isinstance(payload, dict) or not isinstance(payload.get("text"), str) or len(payload["text"]) > 4096:
                    raise ValueError("A Typst math label must be a string of at most 4096 characters.")
                result = run_typst_label_worker(payload)
                self._send_json(200, result)
            elif endpoint == "/api/lean/check":
                result = check_with_pypantograph(payload)
                self._send_json(200, {"lean": result})
            elif endpoint == "/api/automata/lean-regex-check":
                from lean_regex_check import check_regex_construction_with_lean
                result = check_regex_construction_with_lean(payload)
                self._send_json(200, result)
            else:
                result = run_regex_worker(payload)
                self._send_json(200, {"automaton": result})
        except RegexWorkerBusy as exc:
            self._send_json(503, {"error": str(exc)})
        except RegexWorkerTimeout as exc:
            self._send_json(504, {"error": str(exc)})
        except (UnicodeDecodeError, json.JSONDecodeError, ValueError) as exc:
            self._send_json(400, {"error": str(exc)})
        except Exception as exc:
            self._send_json(500, {"error": str(exc)[:1000]})

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")  # no more hard refreshes
        super().end_headers()

    def log_message(self, fmt, *args):
        # only show errors (and skip the favicon 404)
        if len(args) > 1 and str(args[1]).startswith(("4", "5")) and "favicon" not in str(args[0]):
            super().log_message(fmt, *args)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("port", nargs="?", type=int, default=8000)
    ap.add_argument("--host", default="127.0.0.1", help="use 0.0.0.0 to reach it from other devices")
    args = ap.parse_args()

    build()
    threading.Thread(target=watch, daemon=True).start()

    handler = functools.partial(Handler, directory=WWW)
    server = http.server.ThreadingHTTPServer((args.host, args.port), handler)
    print(
        f"[lean] Windows-compatible launcher loaded from {os.path.join(ROOT, 'src', 'python', 'lean_integration.py')}",
        flush=True,
    )
    print("Serving http://localhost:%d  (Ctrl+C to stop; auto-rebuilds on changes)" % args.port, flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nstopped")


if __name__ == "__main__":
    main()
