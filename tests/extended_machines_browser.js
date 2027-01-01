"use strict";

// Run only on the isolated test server described in README.md; this modifies its workspace.
if (typeof window !== "undefined") window.runExtendedMachineBrowserTests = function () {
  if (location.hostname !== "127.0.0.1" || location.port !== "18983") {
    throw new Error("Run this test only on the isolated 127.0.0.1:18983 test server.");
  }
  function check(condition, message) { if (!condition) throw new Error(message); }
  var grid = document.querySelector(".automata-type-grid");
  check(grid.scrollWidth <= grid.clientWidth + 1, "automaton type cards must fit without overflowing");
  Array.from(grid.children).forEach(function (card) {
    check(card.scrollWidth <= card.clientWidth + 1, "automaton type card content must fit");
  });
  var select = document.getElementById("automata-type");
  var optionValues = Array.from(select.options, function (option) { return option.value; });
  check(["moore", "mealy"].every(function (type) {
    return optionValues.indexOf(type) >= 0 && optionValues.indexOf(type) < optionValues.indexOf("dfa") &&
      optionValues.indexOf(type) < optionValues.indexOf("nfa");
  }), "Moore and Mealy must precede DFA and NFA");
  check(select.querySelector('option[value="dfa"]').defaultSelected, "DFA must remain the default machine type");
  var note = document.getElementById(select.getAttribute("aria-describedby"));
  check(note && /less testing/.test(note.textContent) && /verification/.test(note.textContent),
    "machine support explanation must be visible and associated with the selector");
  check(getComputedStyle(note).display !== "none", "machine support explanation must be visible");
  var originalTheme = document.documentElement.getAttribute("data-theme");
  ["light", "dark"].forEach(function (theme) {
    document.documentElement.setAttribute("data-theme", theme);
    select.value = "dfa";
    select.dispatchEvent(new Event("change"));
    var baseBackground = getComputedStyle(select).backgroundColor;
    Array.from(select.options).forEach(function (option) {
      var limited = ["dfa", "nfa", "moore", "mealy"].indexOf(option.value) < 0;
      check(option.classList.contains("limited-machine-option") === limited, option.value + ": option tint");
      check((option.textContent.indexOf("(limited)") >= 0) === limited, option.value + ": option support label");
      select.value = option.value;
      select.dispatchEvent(new Event("change"));
      check(select.classList.contains("limited-machine") === limited, option.value + ": selected tint");
      var background = getComputedStyle(select).backgroundColor;
      check((background !== baseBackground) === limited, theme + " " + option.value + ": background tint");
      Array.from(select.options).forEach(function (item) {
        var optionLimited = ["dfa", "nfa", "moore", "mealy"].indexOf(item.value) < 0;
        check((getComputedStyle(item).backgroundColor !== baseBackground) === optionLimited,
          theme + " " + option.value + ": " + item.value + " option background");
      });
    });
  });
  if (originalTheme === null) document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", originalTheme);
  function run(type, names, edges, input, loop, expected) {
    nodes.length = 0;
    links.length = 0;
    names.forEach(function (name, index) {
      var node = new Node(120 + index * 150, 150);
      node.text = name;
      node.labelMode = "lean4";
      node.isAcceptState = index === 1;
      nodes.push(node);
    });
    if (["partial-dfa", "unambiguous-nfa", "acyclic-dfa", "reversible-dfa", "gnfa", "2dfa", "2nfa", "afa", "nfst", "nmealy", "nmoore", "buchi", "cobuchi", "parity", "rabin", "streett"].indexOf(type) >= 0) links.push(new StartLink(nodes[0]));
    edges.forEach(function (entry) {
      var edge = entry[0] === entry[1] ? new SelfLink(nodes[entry[0]]) : new Link(nodes[entry[0]], nodes[entry[1]]);
      edge.text = entry[2];
      edge.labelMode = "lean4";
      links.push(edge);
    });
    var select = document.getElementById("automata-type");
    select.value = type;
    select.dispatchEvent(new Event("change"));
    check(Workspace.loadActive().automataType === type, type + ": selection must persist");
    var alphabet = document.getElementById("automata-alphabet");
    alphabet.value = "";
    alphabet.dispatchEvent(new Event("input"));
    check(Workspace.loadActive().automataAlphabet === "", type + ": alphabet must persist");
    draw();
    var snapshot = JSON.parse(snapshotJSON());
    deserializeState(snapshot);
    refreshAutomataPanel(true);
    document.getElementById("extended-machine-input").value = input;
    document.getElementById("extended-machine-loop").value = loop;
    document.getElementById("extended-machine-run").click();
    var result = document.getElementById("extended-machine-result").textContent;
    check(result.indexOf(expected) >= 0, type + ": " + result);
    check(document.getElementById("automata-type").value === type, type + ": snapshot type");
    ["automata-convert", "automata-to-grammar", "automata-to-regex-python",
      "btn-pyfoma", "btn-pynini", "btn-automatalib", "btn-dot-pyfoma"].forEach(function (id) {
      check(document.getElementById(id).disabled, type + ": " + id + " must be disabled");
    });
    check(!document.getElementById("automata-lean").disabled, type + ": Lean check should be available");
    var loopVisible = getComputedStyle(document.getElementById("extended-machine-loop-label")).display !== "none";
    check(loopVisible === automataIsOmegaType(type), type + ": loop input visibility");
    return type + ": " + result;
  }
  var transitions = [[0, 0, "0.7"], [0, 1, "0.3"], [1, 0, "0.4"], [1, 1, "0.6"]];
  var results = [
    run("partial-dfa", ["q0", "q1"], [[0, 1, "a"]], "a", "", "Accepted"),
    run("unambiguous-nfa", ["q0", "q1"], [[0, 0, "a"], [0, 1, "b"]], "ab", "", "Accepted"),
    run("acyclic-dfa", ["q0", "q1"], [[0, 1, "a"]], "a", "", "Accepted"),
    run("reversible-dfa", ["q0", "q1"], [[0, 1, "a"]], "a", "", "Accepted"),
    run("gnfa", ["q0", "q1"], [[0, 1, "(a|b)*a"]], "bba", "", "Accepted"),
    run("gnfa", ["q0", "q1"], [[0, 1, "\\*"]], "*", "", "Accepted"),
    run("2dfa", ["q0", "q1"], [[0, 0, "⊢/R"], [0, 0, "a/R"], [0, 1, "⊣/S"]], "aa", "", "Accepted"),
    run("2nfa", ["q0", "q1"], [[0, 0, "⊢/R"], [0, 0, "a/R"], [0, 1, "⊣/S"]], "aa", "", "Accepted"),
    run("afa", ["q0/forall", "q1/exists"], [[0, 1, "a"]], "a", "", "Accepted"),
    run("nfst", ["q0", "q1"], [[0, 1, "a/x"]], "a", "", '["x"]'),
    run("nmealy", ["q0", "q1"], [[0, 0, "a/x"], [0, 1, "a/y"]], "a", "", '["y"]'),
    run("nmoore", ["q0/idle", "q1/ready"], [[0, 1, "a"]], "a", "", '["idle","ready"]'),
    run("buchi", ["q0", "q1"], [[0, 1, "a"], [1, 0, "b"]], "", "ab", "Accepted"),
    run("cobuchi", ["q0", "q1"], [[0, 1, "a"], [1, 1, "a"]], "", "a", "Accepted"),
    run("parity", ["q0/1", "q1/2"], [[0, 1, "a"], [1, 1, "a"]], "", "a", "Accepted"),
    run("rabin", ["q0/-", "q1/F1"], [[0, 1, "a"], [1, 1, "a"]], "", "a", "Accepted"),
    run("streett", ["q0/E1", "q1/F1"], [[0, 1, "a"], [1, 1, "a"]], "", "a", "Accepted"),
    run("markov", ["A/0.6", "B/0.4"], transitions, "A,B,A", "", "0.072"),
    run("hmm", ["A/0.6/x:0.5|y:0.5", "B/0.4/x:0.1|y:0.9"], transitions, "xy", "", "0.2156")
  ];
  var select = document.getElementById("automata-type");
  select.value = "nfa";
  select.dispatchEvent(new Event("change"));
  var weightToggle = document.getElementById("pyfoma-include-weights");
  weightToggle.checked = false;
  weightToggle.dispatchEvent(new Event("change"));
  check(!document.getElementById("automata-convert").disabled, "ordinary machine conversions should be restored");
  check(document.getElementById("extended-machine-panel").hidden, "extended panel should be hidden");
  nodes.length = 0;
  links.length = 0;
  var start = new Node(120, 150), final = new Node(270, 150);
  start.text = "q0"; final.text = "q1";
  start.labelMode = final.labelMode = "lean4";
  final.isAcceptState = true;
  final.finalWeight = "1.5";
  nodes.push(start, final);
  links.push(new StartLink(start));
  var edge = new Link(start, final);
  edge.text = "a"; edge.labelMode = "lean4"; edge.weight = "2";
  links.push(edge);
  draw();
  document.getElementById("automata-simulation-input").value = "a";
  document.getElementById("automata-weighted-run").click();
  var weighted = document.getElementById("automata-weighted-result").textContent;
  check(weighted.indexOf("3.5") >= 0, "weighted simulation: " + weighted);
  results.push("weighted: " + weighted);
  var cycle = new SelfLink(start);
  cycle.text = "ε"; cycle.labelMode = "lean4"; cycle.weight = "-1e-400";
  links.push(cycle);
  draw();
  document.getElementById("automata-weighted-run").click();
  check(document.getElementById("automata-weighted-result").textContent.indexOf("Unbounded") >= 0,
    "weighted simulation must report a tiny negative epsilon cycle");
  cycle.weight = "invalid";
  draw();
  document.getElementById("automata-weighted-run").click();
  check(document.getElementById("automata-weighted-result").textContent.indexOf("invalid") >= 0,
    "weighted simulation must report invalid weights");
  document.getElementById("tab-example-fsms").click();
  var weightedExample = Array.from(document.querySelectorAll("#example-fsm-list button")).find(function (entry) {
    return entry.getAttribute("aria-label") === "Add example: Weighted NFA: cheapest path";
  });
  check(weightedExample, "weighted NFA example must exist");
  weightedExample.click();
  check(document.getElementById("pyfoma-include-weights").checked, "weighted example must enable weighted export");
  check(Workspace.loadActive().pyfomaWeighted, "weighted example setting must persist");
  check(automataDisplayTransitionLabel(links.find(function (link) { return link instanceof Link; })) === "a/2",
    "weighted example must display transition weight");
  check(automataDisplayStateLabel(nodes[1]) === "q₁/1.5", "weighted example must display final weight");
  var sourceWorkspace = Workspace.getActiveId();
  document.getElementById("automata-convert-target").value = "dfa";
  document.getElementById("automata-convert").click();
  check(Workspace.getActiveId() === sourceWorkspace && automataSelectedType() === "nfa",
    "weighted conversion must not mislabel or replace the source");
  check(document.getElementById("automata-results").textContent.indexOf("cannot preserve non-zero weights") >= 0,
    "weighted conversion must explain why it was rejected");
  links.find(function (link) { return link instanceof Link; }).weight = "0";
  nodes[1].finalWeight = "0";
  draw();
  document.getElementById("automata-convert").click();
  check(Workspace.getActiveId() !== sourceWorkspace && automataSelectedType() === "dfa",
    "zero-weight conversion must open a new DFA workspace");
  results.push("weighted example: visible weights and export enabled");
  return results;
};
