function exampleNode(name, x, y, accepting) {
  return { text: name, x: x, y: y, isAcceptState: !!accepting, labelMode: "lean4" };
}

function exampleLink(type, nodeA, nodeB, text, options) {
  var link = {
    type: type,
    text: text,
    labelMode: "lean4",
    parallelPart: 0.5,
    perpendicularPart: 0,
  };
  if (type === "Link") {
    link.nodeA = nodeA;
    link.nodeB = nodeB;
  } else {
    link.node = nodeA;
  }
  return Object.assign(link, options || {});
}

function exampleStart(node) {
  return {
    type: "StartLink",
    node: node,
    text: "",
    labelMode: "lean4",
    deltaX: 0,
    deltaY: -60,
  };
}

function exampleData(type, alphabet, nodes, links) {
  return {
    nodes: nodes,
    links: links,
    pages: 1,
    labelModeDefault: "lean4",
    automataType: type,
    automataAlphabet: alphabet.join(", "),
  };
}

var FSM_EXAMPLES = [
  {
    name: "Even number of 1s",
    description: "A DFA over {0, 1} accepting strings with an even number of 1s.",
    data: exampleData("dfa", ["0", "1"], [
      exampleNode("q₀", 240, 280, true),
      exampleNode("q₁", 460, 280, false),
    ], [
      exampleStart(0),
      exampleLink("SelfLink", 0, 0, "0", { anchorAngle: -Math.PI / 2 }),
      exampleLink("Link", 0, 1, "1"),
      exampleLink("Link", 1, 0, "1"),
      exampleLink("SelfLink", 1, 1, "0", { anchorAngle: -Math.PI / 2 }),
    ]),
  },
  {
    name: "Strings ending in 01",
    description: "A DFA over {0, 1} accepting exactly the strings whose final two symbols are 01.",
    data: exampleData("dfa", ["0", "1"], [
      exampleNode("q₀", 180, 280, false),
      exampleNode("q₁", 390, 280, false),
      exampleNode("q₂", 600, 280, true),
    ], [
      exampleStart(0),
      exampleLink("Link", 0, 1, "0"),
      exampleLink("SelfLink", 0, 0, "1", { anchorAngle: -Math.PI / 2 }),
      exampleLink("SelfLink", 1, 1, "0", { anchorAngle: Math.PI / 2 }),
      exampleLink("Link", 1, 2, "1"),
      exampleLink("Link", 2, 1, "0"),
      exampleLink("Link", 2, 0, "1"),
    ]),
  },
  {
    name: "Contains 101",
    description: "A DFA over {0, 1} accepting strings that contain 101 as a substring.",
    data: exampleData("dfa", ["0", "1"], [
      exampleNode("q₀", 150, 320, false),
      exampleNode("q₁", 360, 210, false),
      exampleNode("q₂", 570, 320, false),
      exampleNode("q₃", 780, 320, true),
    ], [
      exampleStart(0),
      exampleLink("SelfLink", 0, 0, "0", { anchorAngle: -Math.PI / 2 }),
      exampleLink("Link", 0, 1, "1"),
      exampleLink("Link", 1, 0, "1"),
      exampleLink("Link", 1, 2, "0"),
      exampleLink("Link", 2, 0, "0"),
      exampleLink("Link", 2, 3, "1"),
      exampleLink("SelfLink", 3, 3, "0, 1", { anchorAngle: -Math.PI / 2 }),
    ]),
  },
  {
    name: "ε-NFA for a or b",
    description: "A small ε-NFA showing branching and automatic ε-closure during simulation.",
    data: exampleData("nfa", ["a", "b"], [
      exampleNode("q₀", 220, 300, false),
      exampleNode("q₁", 440, 300, false),
      exampleNode("q₂", 660, 300, true),
    ], [
      exampleStart(0),
      exampleLink("Link", 0, 1, "ε"),
      exampleLink("Link", 1, 2, "a, b"),
    ]),
  },
  {
    name: "Partial DFA: a then b",
    description: "Accepts a*b; any missing transition rejects.",
    unicodeOnly: true,
    data: exampleData("partial-dfa", ["a", "b"], [
      exampleNode("q₀", 240, 280, false), exampleNode("q₁", 500, 280, true),
    ], [exampleStart(0), exampleLink("SelfLink", 0, 0, "a", { anchorAngle: -Math.PI / 2 }),
      exampleLink("Link", 0, 1, "b")]),
  },
  {
    name: "Unambiguous NFA: a or b",
    description: "An ε branch accepts b, while a direct transition accepts a; each word has one accepting run.",
    unicodeOnly: true,
    data: exampleData("unambiguous-nfa", ["a", "b"], [
      exampleNode("q₀", 180, 280, false), exampleNode("q₁", 390, 180, false), exampleNode("q₂", 600, 280, true),
    ], [exampleStart(0), exampleLink("Link", 0, 1, "ε"),
      exampleLink("Link", 1, 2, "b"), exampleLink("Link", 0, 2, "a")]),
  },
  {
    name: "Acyclic DFA: ab",
    description: "Accepts only ab; missing transitions reject.",
    unicodeOnly: true,
    data: exampleData("acyclic-dfa", ["a", "b"], [
      exampleNode("q₀", 180, 280, false), exampleNode("q₁", 390, 280, false), exampleNode("q₂", 600, 280, true),
    ], [exampleStart(0), exampleLink("Link", 0, 1, "a"), exampleLink("Link", 1, 2, "b")]),
  },
  {
    name: "Reversible DFA: aa",
    description: "Accepts only aa; the a transitions have distinct targets.",
    unicodeOnly: true,
    data: exampleData("reversible-dfa", ["a"], [
      exampleNode("q₀", 180, 280, false), exampleNode("q₁", 390, 280, false), exampleNode("q₂", 600, 280, true),
    ], [exampleStart(0), exampleLink("Link", 0, 1, "a"), exampleLink("Link", 1, 2, "a")]),
  },
  {
    name: "Greek-symbol labels",
    description: "A DFA using direct Unicode Greek input symbols and subscripts.",
    data: exampleData("dfa", ["α", "β"], [
      exampleNode("q₀", 340, 300, true),
    ], [
      exampleStart(0),
      exampleLink("SelfLink", 0, 0, "α, β", { anchorAngle: -Math.PI / 2 }),
    ]),
  },
  {
    name: "Moore: parity of 1s",
    description: "Reports even or odd parity of 1s. Input 101 produces even, odd, odd, even, including the initial output.",
    data: exampleData("moore", ["0", "1"], [
      exampleNode("q₀ / even", 240, 280, false),
      exampleNode("q₁ / odd", 460, 280, false),
    ], [
      exampleStart(0),
      exampleLink("SelfLink", 0, 0, "0", { anchorAngle: -Math.PI / 2 }),
      exampleLink("Link", 0, 1, "1", { perpendicularPart: 36 }),
      exampleLink("Link", 1, 0, "1", { perpendicularPart: 36 }),
      exampleLink("SelfLink", 1, 1, "0", { anchorAngle: -Math.PI / 2 }),
    ]),
  },
  {
    name: "Mealy: detect 01",
    description: "Outputs 1 when the current 1 follows a 0, otherwise 0. Input 0011 produces 0010.",
    data: exampleData("mealy", ["0", "1"], [
      exampleNode("q₀", 240, 280, false),
      exampleNode("q₁", 460, 280, false),
    ], [
      exampleStart(0),
      exampleLink("SelfLink", 0, 0, "1/0", { anchorAngle: -Math.PI / 2 }),
      exampleLink("Link", 0, 1, "0/0", { perpendicularPart: 36 }),
      exampleLink("Link", 1, 0, "1/1", { perpendicularPart: 36 }),
      exampleLink("SelfLink", 1, 1, "0/0", { anchorAngle: -Math.PI / 2 }),
    ]),
  },
  {
    name: "GNFA: ends in a",
    description: "Regex-labeled transition (a|b)*a accepts bba, but not abb.",
    unicodeOnly: true,
    data: exampleData("gnfa", ["a", "b"], [
      exampleNode("q₀", 240, 280, false), exampleNode("q₁", 520, 280, true),
    ], [exampleStart(0), exampleLink("Link", 0, 1, "(a|b)*a")]),
  },
  {
    name: "Two-way DFA: ends in a",
    description: "Scans right to ⊣, moves left, and accepts when the last symbol is a.",
    unicodeOnly: true,
    data: exampleData("2dfa", ["a", "b"], [
      exampleNode("start", 120, 280, false), exampleNode("scan", 310, 280, false),
      exampleNode("last", 500, 280, false), exampleNode("accept", 690, 280, true),
    ], [
      exampleStart(0), exampleLink("Link", 0, 1, "⊢/R"),
      exampleLink("SelfLink", 1, 1, "a/R, b/R", { anchorAngle: -Math.PI / 2 }),
      exampleLink("Link", 1, 2, "⊣/L"), exampleLink("Link", 2, 3, "a/S"),
    ]),
  },
  {
    name: "Two-way NFA: contains a",
    description: "Nondeterministically accepts on an a while scanning the input.",
    unicodeOnly: true,
    data: exampleData("2nfa", ["a", "b"], [
      exampleNode("start", 180, 280, false), exampleNode("scan", 390, 280, false),
      exampleNode("accept", 600, 280, true),
    ], [
      exampleStart(0), exampleLink("Link", 0, 1, "⊢/R"),
      exampleLink("SelfLink", 1, 1, "a/R, b/R", { anchorAngle: -Math.PI / 2 }),
      exampleLink("Link", 1, 2, "a/S"),
    ]),
  },
  {
    name: "Alternating: both branches",
    description: "A universal branch accepts ab only when both successors accept.",
    unicodeOnly: true,
    data: exampleData("afa", ["a", "b"], [
      exampleNode("q₀/forall", 150, 280, false),
      exampleNode("q₁/exists", 370, 180, false), exampleNode("q₂/exists", 370, 380, false),
      exampleNode("q₃/exists", 590, 280, true),
    ], [
      exampleStart(0), exampleLink("Link", 0, 1, "a"), exampleLink("Link", 0, 2, "a"),
      exampleLink("Link", 1, 3, "b"), exampleLink("Link", 2, 3, "b"),
    ]),
  },
  {
    name: "Weighted NFA: cheapest path",
    description: "Input a has minimum cost 3.5 including the final weight. Weighted PyFoma export is enabled to show the weights.",
    data: Object.assign(exampleData("nfa", ["a"], [
      exampleNode("q₀", 240, 280, false),
      Object.assign(exampleNode("q₁", 500, 280, true), { finalWeight: "1.5" }),
    ], [exampleStart(0), exampleLink("Link", 0, 1, "a", { weight: "2" })]), { pyfomaWeighted: true }),
  },
  {
    name: "NFST: two outputs",
    description: "Input a nondeterministically produces x or y.",
    unicodeOnly: true,
    data: exampleData("nfst", ["a"], [
      exampleNode("q₀", 240, 280, false), exampleNode("q₁", 500, 280, true),
    ], [exampleStart(0), exampleLink("Link", 0, 1, "a/x, a/y")]),
  },
  {
    name: "Nondeterministic Mealy: two outputs",
    description: "Input a produces either x or y on the transition.",
    unicodeOnly: true,
    data: exampleData("nmealy", ["a"], [
      exampleNode("q₀", 240, 280, false), exampleNode("q₁", 500, 280, false),
    ], [exampleStart(0), exampleLink("Link", 0, 1, "a/x, a/y")]),
  },
  {
    name: "Nondeterministic Moore: two outputs",
    description: "Input a produces idle then either left or right.",
    unicodeOnly: true,
    data: exampleData("nmoore", ["a"], [
      exampleNode("q₀/idle", 180, 280, false),
      exampleNode("q₁/left", 470, 180, false), exampleNode("q₂/right", 470, 380, false),
    ], [exampleStart(0), exampleLink("Link", 0, 1, "a"), exampleLink("Link", 0, 2, "a")]),
  },
  {
    name: "Markov: two states",
    description: "The path A,B,A has probability 0.12.",
    unicodeOnly: true,
    data: exampleData("markov", [], [
      exampleNode("A/1", 240, 280, false), exampleNode("B/0", 500, 280, false),
    ], [
      exampleLink("SelfLink", 0, 0, "0.7", { anchorAngle: -Math.PI / 2 }),
      exampleLink("Link", 0, 1, "0.3", { perpendicularPart: 36 }),
      exampleLink("Link", 1, 0, "0.4", { perpendicularPart: 36 }),
      exampleLink("SelfLink", 1, 1, "0.6", { anchorAngle: -Math.PI / 2 }),
    ]),
  },
  {
    name: "HMM: two observations",
    description: "The observation sequence xy has probability 0.2156.",
    unicodeOnly: true,
    data: exampleData("hmm", [], [
      exampleNode("A/0.6/x:0.5|y:0.5", 240, 280, false),
      exampleNode("B/0.4/x:0.1|y:0.9", 520, 280, false),
    ], [
      exampleLink("SelfLink", 0, 0, "0.7", { anchorAngle: -Math.PI / 2 }),
      exampleLink("Link", 0, 1, "0.3", { perpendicularPart: 36 }),
      exampleLink("Link", 1, 0, "0.4", { perpendicularPart: 36 }),
      exampleLink("SelfLink", 1, 1, "0.6", { anchorAngle: -Math.PI / 2 }),
    ]),
  },
  {
    name: "Büchi: infinitely many a",
    description: "The repeating loop ab is accepted; a word with only finitely many a's is not.",
    unicodeOnly: true,
    data: exampleData("buchi", ["a", "b"], [
      exampleNode("q₀", 240, 280, false), exampleNode("q₁", 500, 280, true),
    ], [
      exampleStart(0), exampleLink("SelfLink", 0, 0, "b", { anchorAngle: -Math.PI / 2 }),
      exampleLink("Link", 0, 1, "a", { perpendicularPart: 36 }),
      exampleLink("Link", 1, 0, "b", { perpendicularPart: 36 }),
      exampleLink("SelfLink", 1, 1, "a", { anchorAngle: -Math.PI / 2 }),
    ]),
  },
  {
    name: "co-Büchi: finitely many b",
    description: "The loop a is accepted; the loop ab is rejected because b occurs infinitely often.",
    unicodeOnly: true,
    data: exampleData("cobuchi", ["a", "b"], [
      exampleNode("q₀", 240, 280, true), exampleNode("q₁", 500, 280, false),
    ], [
      exampleStart(0), exampleLink("SelfLink", 0, 0, "a", { anchorAngle: -Math.PI / 2 }),
      exampleLink("Link", 0, 1, "b", { perpendicularPart: 36 }),
      exampleLink("Link", 1, 0, "a", { perpendicularPart: 36 }),
      exampleLink("SelfLink", 1, 1, "b", { anchorAngle: -Math.PI / 2 }),
    ]),
  },
  {
    name: "Parity: finitely many b",
    description: "The loop a is accepted; the loop ab is rejected by minimum-even parity.",
    unicodeOnly: true,
    data: exampleData("parity", ["a", "b"], [
      exampleNode("q₀/2", 240, 280, false), exampleNode("q₁/1", 500, 280, false),
    ], [
      exampleStart(0), exampleLink("SelfLink", 0, 0, "a", { anchorAngle: -Math.PI / 2 }),
      exampleLink("Link", 0, 1, "b", { perpendicularPart: 36 }),
      exampleLink("Link", 1, 0, "a", { perpendicularPart: 36 }),
      exampleLink("SelfLink", 1, 1, "b", { anchorAngle: -Math.PI / 2 }),
    ]),
  },
  {
    name: "Rabin: finitely many b",
    description: "Pair 1 requires finitely many b states and infinitely many a states.",
    unicodeOnly: true,
    data: exampleData("rabin", ["a", "b"], [
      exampleNode("q₀/F1", 240, 280, false), exampleNode("q₁/E1", 500, 280, false),
    ], [
      exampleStart(0), exampleLink("SelfLink", 0, 0, "a", { anchorAngle: -Math.PI / 2 }),
      exampleLink("Link", 0, 1, "b", { perpendicularPart: 36 }),
      exampleLink("Link", 1, 0, "a", { perpendicularPart: 36 }),
      exampleLink("SelfLink", 1, 1, "b", { anchorAngle: -Math.PI / 2 }),
    ]),
  },
  {
    name: "Streett: b requires a",
    description: "If b occurs infinitely often, a must also occur infinitely often.",
    unicodeOnly: true,
    data: exampleData("streett", ["a", "b"], [
      exampleNode("q₀/F1", 240, 280, false), exampleNode("q₁/E1", 500, 280, false),
    ], [
      exampleStart(0), exampleLink("SelfLink", 0, 0, "a", { anchorAngle: -Math.PI / 2 }),
      exampleLink("Link", 0, 1, "b", { perpendicularPart: 36 }),
      exampleLink("Link", 1, 0, "a", { perpendicularPart: 36 }),
      exampleLink("SelfLink", 1, 1, "b", { anchorAngle: -Math.PI / 2 }),
    ]),
  },
];

var FSM_REGEX_EXAMPLES = [
  { name: "Literal: hello", regex: "hello", states: 10, transitions: 9 },
  { name: "gray or grey", regex: "gray|grey", states: 18, transitions: 18 },
  { name: "gr(a|e)y", regex: "gr(a|e)y", states: 12, transitions: 12 },
  { name: "gr[ae]y", regex: "gr[ae]y", states: 12, transitions: 12 },
  { name: "Vowel in bubble", regex: "b[aeiou]bble", states: 28, transitions: 31 },
  { name: "Character-class ranges", regex: "[b-chm-pP]at|ot", states: 40, transitions: 47 },
  { name: "Optional u", regex: "colou?r", states: 16, transitions: 16 },
  { name: "Nested optional groups", regex: "rege(x(es)?|xps?)", states: 30, transitions: 32 },
  { name: "Zero or more", regex: "go*gle", states: 12, transitions: 13 },
  { name: "One or more", regex: "go+gle", states: 14, transitions: 15 },
  { name: "Repeated group", regex: "g(oog)+le", states: 20, transitions: 21 },
  { name: "Exactly three z characters", regex: "z{3}", states: 6, transitions: 5 },
  { name: "Three to six z characters", regex: "z{3,6}", states: 24, transitions: 26 },
  { name: "At least three z characters", regex: "z{3}z*", states: 10, transitions: 11 },
  { name: "Escaped literal punctuation", regex: "[Bb]rainf\\*\\*k", states: 22, transitions: 22 },
  { name: "Digit", regex: "\\d", states: 38, transitions: 46 },
  { name: "US ZIP + 4", regex: "\\d{5}(-\\d{4})?", mode: "dfa", states: 93, transitions: 1023 },
  { name: "11-digit number", regex: "1\\d{10}", mode: "dfa", states: 103, transitions: 1030 },
  { name: "Integer 2 through 36", regex: "[2-9]|[12]\\d|3[0-6]", mode: "dfa", states: 28, transitions: 280 },
  { name: "Decimal with two fractional digits", regex: "\\d+(\\.\\d\\d)?", mode: "dfa", states: 43, transitions: 473 },
];

function fsmExampleDataWithLabelMode(example, labelMode) {
  var data = JSON.parse(JSON.stringify(example.data));
  if (example.unicodeOnly) labelMode = "lean4";
  data.labelModeDefault = labelMode;
  data.nodes.forEach(function (node, index) {
    if (labelMode !== "lean4") {
      var name = node.text.replace(/[₀-₉]/g, function (digit) {
        return String(digit.charCodeAt(0) - 0x2080);
      });
      node.text = automataGeneratedStateName(name, index, labelMode);
    }
    node.labelMode = labelMode;
  });
  data.links.forEach(function (link) {
    if (link.type !== "StartLink" && labelMode !== "lean4") {
      link.text = automataGeneratedTransitionLabel(link.text, labelMode, data.automataType);
    }
    link.labelMode = labelMode;
  });
  return data;
}

function fsmRegexExampleOutputMode(example, selection) {
  return selection === "nfa" || selection === "dfa" || selection === "dfa_minimized" ? selection : example.mode || "nfa";
}
