"""Starts the real server on a free port and exercises it over HTTP.
Standard library only. Run:  python3 -m unittest discover -s tests -t . -v"""
import json
import importlib.util
import os
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from unittest.mock import patch

from tests.helpers import ROOT, accepts
import server


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def post(port, path, payload):
    request = urllib.request.Request(
        f"http://127.0.0.1:{port}{path}", data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return response.status, json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        return err.code, json.loads(err.read().decode("utf-8"))


class ServerSmoke(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.port = free_port()
        cls.log = tempfile.TemporaryFile("w+")
        cls.proc = subprocess.Popen([sys.executable, "src/python/server.py", str(cls.port)],
                                    cwd=ROOT, stdout=cls.log, stderr=subprocess.STDOUT, text=True)
        deadline = time.time() + 40
        while time.time() < deadline:
            if cls.proc.poll() is not None:
                cls.log.seek(0)
                raise RuntimeError("server exited early:\n" + cls.log.read())
            try:
                urllib.request.urlopen(f"http://127.0.0.1:{cls.port}/", timeout=1).close()
                return
            except Exception:
                time.sleep(0.25)
        cls.proc.terminate()
        raise RuntimeError("server did not start within 40 s")

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate()
        try:
            cls.proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            cls.proc.kill()
        cls.log.close()

    def test_pages_are_served(self):
        for path in ("/", "/fsm.js"):
            with urllib.request.urlopen(f"http://127.0.0.1:{self.port}{path}", timeout=10) as response:
                self.assertEqual(response.status, 200, path)
                self.assertGreater(len(response.read()), 1000, path)

    def test_regex_endpoint_formal_dfa(self):
        status, body = post(self.port, "/api/automata/regex", {"regex": "(a+b)*abb", "mode": "dfa", "syntax": "theory"})
        self.assertEqual(status, 200, body)
        auto = body["automaton"]
        self.assertTrue(accepts(auto, "babb"))
        self.assertFalse(accepts(auto, "abba"))
        self.assertTrue(auto["experimental"])

    def test_regex_endpoint_python_style(self):
        status, body = post(self.port, "/api/automata/regex", {"regex": "colou?r", "mode": "nfa", "syntax": "python"})
        self.assertEqual(status, 200, body)
        self.assertTrue(accepts(body["automaton"], "colour"))
        self.assertFalse(body["automaton"]["experimental"])

    def test_regex_endpoint_minimized_dfa(self):
        status, body = post(self.port, "/api/automata/regex",
                            {"regex": "[a-z][a-z][a-z]", "mode": "dfa_minimized", "syntax": "python"})
        self.assertEqual(status, 200, body)
        machine = body["automaton"]
        self.assertEqual(machine["type"], "dfa")
        self.assertEqual((len(machine["nodes"]), len(machine["edges"])), (5, 130))
        self.assertTrue(accepts(machine, "abc"))
        self.assertFalse(accepts(machine, "ab"))

    def test_regex_endpoint_native_pyformlang_textbook_regex(self):
        status, body = post(
            self.port,
            "/api/automata/regex",
            {"regex": "(a+b)*.a.b.b", "mode": "dfa", "syntax": "pyformlang"},
        )
        self.assertEqual(status, 200, body)
        self.assertEqual(body["automaton"]["alphabet"], ["a", "b"])
        self.assertTrue(accepts(body["automaton"], "babb"))
        self.assertFalse(accepts(body["automaton"], "abba"))

    def test_regex_endpoint_pyfoma(self):
        status, body = post(
            self.port, "/api/automata/regex",
            {"regex": "(a|b)*abb", "mode": "dfa", "syntax": "pyfoma"},
        )
        self.assertEqual(status, 200, body)
        self.assertTrue(accepts(body["automaton"], "babb"))
        self.assertFalse(accepts(body["automaton"], "abba"))

    def test_regex_endpoint_handles_a_larger_ordinary_example(self):
        status, body = post(
            self.port, "/api/automata/regex",
            {"regex": r"\d{5}(-\d{4})?", "mode": "dfa", "syntax": "python"},
        )
        self.assertEqual(status, 200, body)
        self.assertTrue(accepts(body["automaton"], "22192-1234"))

    def test_bad_regex_is_a_400_with_a_message(self):
        status, body = post(self.port, "/api/automata/regex", {"regex": "a|", "mode": "nfa", "syntax": "theory"})
        self.assertEqual(status, 400)
        self.assertIn("error", body)

    def test_subset_limit_returns_an_error_and_server_remains_usable(self):
        pattern = "(a+b)*a" + "(a+b)" * 9
        status, body = post(self.port, "/api/automata/regex", {"regex": pattern, "mode": "dfa", "syntax": "theory"})
        self.assertEqual(status, 400)
        self.assertIn("produced 513 states; the limit is 512", body["error"])
        status, body = post(self.port, "/api/automata/regex", {"regex": "a", "mode": "dfa", "syntax": "theory"})
        self.assertEqual(status, 200, body)

    def test_unknown_endpoint_is_404(self):
        status, _ = post(self.port, "/api/nope", {})
        self.assertEqual(status, 404)

    def test_typst_label_endpoint_checks_payload(self):
        status, body = post(self.port, "/api/labels/typst", {"text": "q_(12)"})
        self.assertEqual(status, 200, body)
        if importlib.util.find_spec("typst"):
            self.assertIn("<svg", body["svg"])
        else:
            self.assertIn("typst-py", body["unavailable"])
        status, body = post(self.port, "/api/labels/typst", {"text": 12})
        self.assertEqual(status, 400, body)


class RegexWorkerTests(unittest.TestCase):
    @unittest.skipUnless(sys.platform.startswith("linux"), "Linux address-space limit")
    def test_linux_worker_enforces_memory_limit_and_reports_failure(self):
        code = """
import io, resource, sys
sys.path.insert(0, "src/python")
import regex_worker
if sys.argv[1] == "lower":
    resource.setrlimit(resource.RLIMIT_AS, (128 * 1024 * 1024, 128 * 1024 * 1024))
def allocate(_payload):
    soft, hard = resource.getrlimit(resource.RLIMIT_AS)
    assert soft == hard and soft <= regex_worker.LINUX_ADDRESS_SPACE_LIMIT
    if sys.argv[1] == "lower":
        assert soft <= 128 * 1024 * 1024
    return bytearray(soft + 1)
regex_worker.regex_to_automaton = allocate
sys.stdin = io.StringIO("{}")
regex_worker.main()
"""
        for mode in ("default", "lower"):
            with self.subTest(inherited_limit=mode):
                process = subprocess.run(
                    [sys.executable, "-c", code, mode], cwd=ROOT, capture_output=True,
                    text=True, timeout=5, check=True,
                )
                self.assertIn("memory", json.loads(process.stdout)["error"])

    @unittest.skipUnless(sys.platform == "win32", "Windows job memory limit")
    def test_windows_worker_enforces_job_memory_limit_and_reports_failure(self):
        code = """
import io, sys
sys.path.insert(0, "src/python")
import regex_worker
def allocate(_payload):
    return bytearray(regex_worker.WINDOWS_JOB_MEMORY_LIMIT * 2)
regex_worker.regex_to_automaton = allocate
sys.stdin = io.StringIO("{}")
regex_worker.main()
"""
        process = subprocess.run(
            [sys.executable, "-c", code], cwd=ROOT, capture_output=True,
            text=True, timeout=5, check=True,
        )
        self.assertIn("memory", json.loads(process.stdout)["error"])

    @unittest.skipUnless(sys.platform == "win32", "Windows job process cleanup")
    def test_windows_timeout_stops_worker_descendants(self):
        with tempfile.TemporaryDirectory() as directory:
            worker = os.path.join(directory, "parent.py")
            started = os.path.join(directory, "started")
            finished = os.path.join(directory, "finished")
            child_code = f"import pathlib,time; time.sleep(2); pathlib.Path({finished!r}).touch()"
            with open(worker, "w", encoding="utf-8") as file:
                file.write(
                    "import pathlib, subprocess, sys, time\n"
                    f"sys.path.insert(0, {os.path.join(ROOT, 'src', 'python')!r})\n"
                    "from regex_worker import limit_windows_job\n"
                    "limit_windows_job()\n"
                    f"subprocess.Popen([sys.executable, '-c', {child_code!r}])\n"
                    f"pathlib.Path({started!r}).touch()\n"
                    "time.sleep(10)\n"
                )
            with patch.object(server, "REGEX_WORKER", worker), \
                 patch.object(server, "REGEX_TIMEOUT_SECONDS", 1):
                with self.assertRaises(server.RegexWorkerTimeout):
                    server.run_regex_worker({"regex": "a"})
                self.assertTrue(os.path.exists(started))
                time.sleep(2)
                self.assertFalse(os.path.exists(finished))

    def test_timeout_stops_worker_and_releases_capacity(self):
        with tempfile.TemporaryDirectory() as directory:
            worker = os.path.join(directory, "slow_worker.py")
            started = os.path.join(directory, "started")
            finished = os.path.join(directory, "finished")
            with open(worker, "w", encoding="utf-8") as file:
                file.write(
                    "import pathlib, time\n"
                    f"pathlib.Path({started!r}).touch()\n"
                    "time.sleep(1.2)\n"
                    f"pathlib.Path({finished!r}).touch()\n"
                )
            slots = threading.BoundedSemaphore(1)
            with patch.object(server, "REGEX_WORKER", worker), \
                 patch.object(server, "REGEX_TIMEOUT_SECONDS", 0.5), \
                 patch.object(server, "REGEX_WORKER_SLOTS", slots):
                with self.assertRaises(server.RegexWorkerTimeout):
                    server.run_regex_worker({"regex": "a"})
                self.assertTrue(os.path.exists(started))
                self.assertTrue(slots.acquire(blocking=False))
                slots.release()
                time.sleep(1)
                self.assertFalse(os.path.exists(finished))

    def test_busy_rejects_without_starting_another_worker(self):
        slots = threading.BoundedSemaphore(1)
        slots.acquire()
        try:
            with patch.object(server, "REGEX_WORKER_SLOTS", slots), \
                 patch.object(server.subprocess, "run") as run:
                with self.assertRaises(server.RegexWorkerBusy):
                    server.run_regex_worker({"regex": "a"})
                run.assert_not_called()
        finally:
            slots.release()

    def test_worker_failures_are_explicit_and_release_capacity(self):
        slots = threading.BoundedSemaphore(1)
        for result, message in (
            (subprocess.CompletedProcess([], 2, "", "test error"), "test error"),
            (subprocess.CompletedProcess([], 0, "not json", ""), "invalid JSON"),
            (subprocess.CompletedProcess([], 0, "{}", ""), "no automaton"),
        ):
            with self.subTest(message=message), \
                 patch.object(server, "REGEX_WORKER_SLOTS", slots), \
                 patch.object(server.subprocess, "run", return_value=result):
                with self.assertRaisesRegex(RuntimeError, message):
                    server.run_regex_worker({"regex": "a"})
                self.assertTrue(slots.acquire(blocking=False))
                slots.release()

    def test_busy_and_timeout_have_distinct_http_errors(self):
        httpd = server.http.server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        thread = threading.Thread(target=httpd.serve_forever)
        thread.start()
        try:
            for error, status in (
                (server.RegexWorkerBusy("busy"), 503),
                (server.RegexWorkerTimeout("timeout"), 504),
            ):
                with self.subTest(status=status), patch.object(server, "run_regex_worker", side_effect=error):
                    actual, body = post(httpd.server_port, "/api/automata/regex", {"regex": "a"})
                    self.assertEqual(actual, status)
                    self.assertEqual(body["error"], str(error))
        finally:
            httpd.shutdown()
            thread.join()
            httpd.server_close()


class TypstLabelWorkerTests(unittest.TestCase):
    @unittest.skipUnless(importlib.util.find_spec("typst"), "optional typst-py dependency")
    def test_compiles_math_and_reports_compiler_errors(self):
        for expression in ("q_(12)", "q_{0}", "frac(a,b)", '"#"'):
            with self.subTest(expression=expression):
                result = server.run_typst_label_worker({"text": expression})
                self.assertIn("<svg", result["svg"])
        self.assertIn("delimiter", server.run_typst_label_worker({"text": "frac("})["error"])
        self.assertIn("unknown variable", server.run_typst_label_worker({"text": r"\Sigma"})["error"])
        self.assertIn("<svg", server.run_typst_label_worker({"text": "Sigma"})["svg"])
        for expression in ('#read("/etc/passwd")', '//"\n#read("/etc/passwd")', r'\" #read("x")', '`" #read("x")'):
            with self.subTest(expression=expression):
                self.assertIn("math only", server.run_typst_label_worker({"text": expression})["unavailable"])

    def test_missing_dependency_is_reported_explicitly(self):
        process = subprocess.run(
            [sys.executable, "-S", server.TYPST_LABEL_WORKER], input='{"text":"q_0"}',
            capture_output=True, text=True, timeout=10, check=True,
        )
        self.assertIn("typst-py", json.loads(process.stdout)["unavailable"])

    @unittest.skipUnless(importlib.util.find_spec("typst"), "optional typst-py dependency")
    def test_preview_bounds_include_subscripts_and_fractions(self):
        def height(expression):
            svg = server.run_typst_label_worker({"text": expression})["svg"]
            return float(ET.fromstring(svg).attrib["viewBox"].split()[3])

        self.assertGreater(height("q_0"), height("q"))
        self.assertGreater(height("frac(a,b)"), height("x"))
        self.assertGreater(height("x^2"), height("x"))

    def test_busy_and_timeout_are_reported(self):
        slots = threading.BoundedSemaphore(1)
        slots.acquire()
        try:
            with patch.object(server, "TYPST_LABEL_SLOTS", slots):
                with self.assertRaises(server.RegexWorkerBusy):
                    server.run_typst_label_worker({"text": "q_0"})
        finally:
            slots.release()
        with patch.object(server.subprocess, "run", side_effect=subprocess.TimeoutExpired("typst", 10)):
            with self.assertRaises(server.RegexWorkerTimeout):
                server.run_typst_label_worker({"text": "q_0"})


if __name__ == "__main__":
    unittest.main()
