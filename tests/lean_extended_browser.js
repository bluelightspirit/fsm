"use strict";

// Run only on the isolated test server; creating examples changes that origin's workspace.
if (typeof window !== "undefined") window.runLeanExtendedBrowserTests = async function () {
  if (location.hostname !== "127.0.0.1" || location.port !== "18983") {
    throw new Error("Run only on the isolated 127.0.0.1:18983 server.");
  }
  function check(condition, message) { if (!condition) throw new Error(message); }
  function waitForCheck() {
    return new Promise(function (resolve, reject) {
      var deadline = Date.now() + 60000;
      function wait() {
        if (!document.getElementById("automata-lean").disabled) return resolve();
        if (Date.now() > deadline) return reject(new Error("Lean check timed out."));
        setTimeout(wait, 50);
      }
      wait();
    });
  }
  document.getElementById("tab-example-fsms").click();
  var categories = Array.from(document.querySelectorAll("#example-fsm-list .example-category h4"), function (node) {
    return node.textContent;
  });
  ["Finite-state acceptors (FSA)", "Deterministic transducers (FST)",
    "Nondeterministic transducers (NFST)", "Probabilistic finite-state models",
    "Infinite-word acceptors", "Regex examples"].forEach(function (name) {
    check(categories.indexOf(name) >= 0, "Missing example category: " + name);
  });
  var names = ["Weighted NFA: cheapest path", "Partial DFA: a then b",
    "Unambiguous NFA: a or b", "Acyclic DFA: ab", "Reversible DFA: aa",
    "Moore: parity of 1s", "Mealy: detect 01",
    "GNFA: ends in a", "Two-way DFA: ends in a", "Two-way NFA: contains a",
    "Alternating: both branches", "NFST: two outputs", "Nondeterministic Mealy: two outputs",
    "Nondeterministic Moore: two outputs", "Büchi: infinitely many a",
    "co-Büchi: finitely many b", "Parity: finitely many b",
    "Rabin: finitely many b", "Streett: b requires a",
    "Markov: two states", "HMM: two observations"];
  var results = [];
  for (var i = 0; i < names.length; i++) {
    document.getElementById("tab-example-fsms").click();
    var button = Array.from(document.querySelectorAll("#example-fsm-list button")).find(function (entry) {
      return entry.getAttribute("aria-label") === "Add example: " + names[i];
    });
    check(button, "Missing example: " + names[i]);
    button.click();
    var model = automataBuildModel(), type = automataSelectedType();
    var report = automataAnalyze(model, type, automataAlphabet(model));
    check(report.valid, names[i] + ": " + report.errors.join("; "));
    document.getElementById("automata-lean").click();
    await waitForCheck();
    var message = document.getElementById("automata-results").textContent;
    check(message.indexOf("Lean verified") >= 0, names[i] + ": " + message);
    results.push(names[i] + ": Lean verified");
  }
  document.getElementById("tab-example-fsms").click();
  Array.from(document.querySelectorAll("#example-fsm-list button")).find(function (entry) {
    return entry.getAttribute("aria-label") === "Add example: Weighted NFA: cheapest path";
  }).click();
  document.getElementById("pyfoma-include-weights").checked = false;
  links.find(function (link) { return link instanceof Link; }).weight = "";
  draw();
  var warningReport = automataAnalyze(automataBuildModel(), "nfa", ["a"]);
  check(warningReport.valid && warningReport.warnings.join(" ").indexOf("Invalid stored weights") >= 0,
    "Invalid inactive weights must be reported without invalidating the unweighted graph");
  document.getElementById("automata-lean").click();
  await waitForCheck();
  check(document.getElementById("automata-results").textContent.indexOf("Invalid decimal weight") >= 0,
    "Lean preflight must reject invalid active weights");
  results.push("Invalid stored weight: rejected");
  nodes.length = 0;
  links.length = 0;
  var state = new Node(240, 280);
  state.text = "A/1";
  state.labelMode = "lean4";
  nodes.push(state);
  var loop = new SelfLink(state);
  loop.text = "0.999999998999999999";
  loop.labelMode = "lean4";
  links.push(loop);
  var select = document.getElementById("automata-type");
  select.value = "markov";
  select.dispatchEvent(new Event("change"));
  draw();
  check(automataAnalyze(automataBuildModel(), "markov", []).valid,
    "Browser floating-point boundary case should pass its own validation");
  document.getElementById("automata-lean").click();
  await waitForCheck();
  var failure = document.getElementById("automata-results").textContent;
  check(failure.indexOf("Lean rejected") >= 0, "Exact Lean boundary check must reject: " + failure);
  check(failure.indexOf("floating-point") >= 0, "The probability precision difference must be explained");
  results.push("Exact probability boundary: Lean rejected");
  loop.text = "1";
  draw();
  var originalFetch = window.fetch;
  window.fetch = function () {
    var promise = originalFetch.apply(this, arguments);
    return String(arguments[0]).indexOf("/api/lean/check") >= 0
      ? promise.then(function (response) {
        return new Promise(function (resolve) { setTimeout(function () { resolve(response); }, 500); });
      })
      : promise;
  };
  try {
    document.getElementById("automata-lean").click();
    loop.text = "0.5";
    draw();
    await waitForCheck();
    check(document.getElementById("automata-results").textContent.indexOf("machine changed") >= 0,
      "A stale Lean result must not certify the edited machine");
    results.push("Changed graph: stale result rejected");
  } finally {
    window.fetch = originalFetch;
  }
  return results;
};
