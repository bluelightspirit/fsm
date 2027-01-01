// Serialization helpers for the active FSM.
// Reads/writes the active FSM via Workspace.

function serializeState() {
  var data = {
    nodes: [],
    links: [],
    style: getStyle(),
    pages: pageCount,
    pageSize: pageSizeKey,
    pageLayout: pagesLayOutHorizontally() ? "horizontal" : "vertical",
    margins: typeof pageBaseMarginsForSave === "function" ? pageBaseMarginsForSave() : pageMarginsForExport(),
    marginSettings: typeof pageMarginSettingsForSave === "function" ? pageMarginSettingsForSave() : null,
    constrainToMargins: constrainToMargins,
    labelModeDefault: typeof labelModeDefault === "string" ? labelModeDefault : "latex",
    pyfomaWeighted: !!(typeof document !== "undefined" && document.getElementById("pyfoma-include-weights") && document.getElementById("pyfoma-include-weights").checked),
    sourceRegex: typeof sourceRegex === "string" ? sourceRegex : "",
    sourceRegexSyntax: typeof sourceRegexSyntax === "string" ? sourceRegexSyntax : "",
    caption: {
      showAlphabet: typeof captionShowAlphabet !== "undefined" ? !!captionShowAlphabet : false,
      showLanguage: typeof captionShowLanguage !== "undefined" ? !!captionShowLanguage : false,
      alphabetText: typeof captionAlphabetText === "string" ? captionAlphabetText : "",
      languageText: typeof captionLanguageText === "string" ? captionLanguageText : "",
      x: typeof captionX === "number" && isFinite(captionX) ? captionX : null,
      y: typeof captionY === "number" && isFinite(captionY) ? captionY : null,
      alphabetX: typeof captionAlphabetX === "number" && isFinite(captionAlphabetX) ? captionAlphabetX : null,
      alphabetY: typeof captionAlphabetY === "number" && isFinite(captionAlphabetY) ? captionAlphabetY : null,
      languageX: typeof captionLanguageX === "number" && isFinite(captionLanguageX) ? captionLanguageX : null,
      languageY: typeof captionLanguageY === "number" && isFinite(captionLanguageY) ? captionLanguageY : null,
    },
  };
  var typeEl = typeof document !== "undefined" ? document.getElementById("automata-type") : null;
  var alphaEl = typeof document !== "undefined" ? document.getElementById("automata-alphabet") : null;
  if (typeEl) data.automataType = typeEl.value;
  if (alphaEl) data.automataAlphabet = alphaEl.value;
  for (var i = 0; i < nodes.length; i++) {
    var node = nodes[i];
    data.nodes.push({
      x: node.x,
      y: node.y,
      text: node.text,
      isAcceptState: node.isAcceptState,
      labelMode: node.labelMode || "latex",
      interpretLineBreaks: node.interpretLineBreaks !== false,
      finalWeight: node.finalWeight == null ? "0" : String(node.finalWeight),
    });
  }
  for (var i = 0; i < links.length; i++) {
    var link = links[i];
    var backupLink = null;
    if (link instanceof SelfLink) {
      backupLink = {
        type: "SelfLink",
        node: nodes.indexOf(link.node),
        text: link.text,
        labelMode: link.labelMode || "latex",
        interpretLineBreaks: link.interpretLineBreaks !== false,
        labelDx: link.labelDx,
        labelDy: link.labelDy,
        anchorAngle: link.anchorAngle,
        weight: link.weight == null ? "0" : String(link.weight),
      };
    } else if (link instanceof StartLink) {
      backupLink = {
        type: "StartLink",
        node: nodes.indexOf(link.node),
        text: link.text,
        labelMode: link.labelMode || "latex",
        interpretLineBreaks: link.interpretLineBreaks !== false,
        labelDx: link.labelDx,
        labelDy: link.labelDy,
        deltaX: link.deltaX,
        deltaY: link.deltaY,
        weight: link.weight == null ? "0" : String(link.weight),
      };
    } else if (link instanceof Link) {
      backupLink = {
        type: "Link",
        nodeA: nodes.indexOf(link.nodeA),
        nodeB: nodes.indexOf(link.nodeB),
        text: link.text,
        labelMode: link.labelMode || "latex",
        interpretLineBreaks: link.interpretLineBreaks !== false,
        labelDx: link.labelDx,
        labelDy: link.labelDy,
        lineAngleAdjust: link.lineAngleAdjust,
        parallelPart: link.parallelPart,
        perpendicularPart: link.perpendicularPart,
        curvePoints: link.curvePoints,
        weight: link.weight == null ? "0" : String(link.weight),
      };
    }
    if (backupLink) data.links.push(backupLink);
  }
  return data;
}

function deserializeState(data) {
  nodes.length = 0;
  links.length = 0;
  selectedObject = null;
  if (typeof selectedCaption !== "undefined") selectedCaption = null;
  if (typeof selectedNodes !== "undefined") selectedNodes = [];
  if (typeof selectedLinks !== "undefined") selectedLinks = [];
  labelModeDefault = normalizeLabelMode(data && data.labelModeDefault);
  sourceRegex = data && typeof data.sourceRegex === "string" ? data.sourceRegex : null;
  sourceRegexSyntax = data && typeof data.sourceRegexSyntax === "string" ? data.sourceRegexSyntax : null;
  var pyfomaWeightSetting = typeof document !== "undefined" ? document.getElementById("pyfoma-include-weights") : null;
  if (pyfomaWeightSetting) pyfomaWeightSetting.checked = !!(data && data.pyfomaWeighted);
  if (!data || !data.nodes) return;
  applyStyle(data.style, false);
  setPageSize(data.pageSize || "letter", false);
  setPageCount(data.pages || 1);
  setPageMargins(data.margins || PAGE_MARGIN_PRESETS.apa, false);
  if (typeof restorePageMarginSettings === "function") {
    restorePageMarginSettings(data.marginSettings || (data.margins && data.margins.mode ? data.margins : {}));
  }
  setConstrainToMargins(data.constrainToMargins !== false, false);
  if (data.caption && typeof data.caption === "object") {
    captionShowAlphabet = !!data.caption.showAlphabet;
    captionShowLanguage = !!data.caption.showLanguage;
    captionAlphabetText = typeof data.caption.alphabetText === "string" ? data.caption.alphabetText : "";
    captionLanguageText = typeof data.caption.languageText === "string" ? data.caption.languageText : "";
    captionX = typeof data.caption.x === "number" && isFinite(data.caption.x) ? data.caption.x : null;
    captionY = typeof data.caption.y === "number" && isFinite(data.caption.y) ? data.caption.y : null;
    captionAlphabetX = typeof data.caption.alphabetX === "number" && isFinite(data.caption.alphabetX) ? data.caption.alphabetX : null;
    captionAlphabetY = typeof data.caption.alphabetY === "number" && isFinite(data.caption.alphabetY) ? data.caption.alphabetY : null;
    captionLanguageX = typeof data.caption.languageX === "number" && isFinite(data.caption.languageX) ? data.caption.languageX : null;
    captionLanguageY = typeof data.caption.languageY === "number" && isFinite(data.caption.languageY) ? data.caption.languageY : null;
  } else {
    captionShowAlphabet = false;
    captionShowLanguage = false;
    captionAlphabetText = "";
    captionLanguageText = "";
    captionX = null;
    captionY = null;
    captionAlphabetX = captionAlphabetY = captionLanguageX = captionLanguageY = null;
  }
  if (typeof syncCaptionUI === "function") syncCaptionUI();
  if (typeof syncPagesUI === "function") syncPagesUI();
  if (typeof syncStyleInputs === "function") syncStyleInputs();
  for (var i = 0; i < data.nodes.length; i++) {
    var bn = data.nodes[i];
    var node = new Node(bn.x, bn.y);
    node.isAcceptState = !!bn.isAcceptState;
    node.text = bn.text || "";
    node.labelMode = normalizeLabelMode(bn.labelMode || labelModeDefault);
    node.interpretLineBreaks = bn.interpretLineBreaks !== false;
    node.finalWeight = bn.finalWeight == null ? "0" : String(bn.finalWeight);
    nodes.push(node);
  }
  for (var i = 0; i < data.links.length; i++) {
    var bl = data.links[i];
    var link = null;
    if (bl.type === "SelfLink") {
      link = new SelfLink(nodes[bl.node]);
      link.anchorAngle = bl.anchorAngle;
      link.weight = bl.weight == null ? "0" : String(bl.weight);
      link.text = bl.text;
      link.labelMode = normalizeLabelMode(bl.labelMode || labelModeDefault);
      link.interpretLineBreaks = bl.interpretLineBreaks !== false;
      link.labelDx = bl.labelDx || 0;
      link.labelDy = bl.labelDy || 0;
    } else if (bl.type === "StartLink") {
      link = new StartLink(nodes[bl.node]);
      link.deltaX = bl.deltaX;
      link.deltaY = bl.deltaY;
      link.weight = bl.weight == null ? "0" : String(bl.weight);
      link.text = bl.text;
      link.labelMode = normalizeLabelMode(bl.labelMode || labelModeDefault);
      link.interpretLineBreaks = bl.interpretLineBreaks !== false;
      link.labelDx = bl.labelDx || 0;
      link.labelDy = bl.labelDy || 0;
    } else if (bl.type === "Link") {
      link = new Link(nodes[bl.nodeA], nodes[bl.nodeB]);
      link.parallelPart = bl.parallelPart;
      link.perpendicularPart = bl.perpendicularPart;
      link.curvePoints = Array.isArray(bl.curvePoints) ? bl.curvePoints : null;
      link.text = bl.text;
      link.labelMode = normalizeLabelMode(bl.labelMode || labelModeDefault);
      link.interpretLineBreaks = bl.interpretLineBreaks !== false;
      link.labelDx = bl.labelDx || 0;
      link.labelDy = bl.labelDy || 0;
      // Older/imported/generated links may omit this optional angle offset.
      // Keep the constructor's zero default so label placement never receives NaN.
      link.lineAngleAdjust = Number(bl.lineAngleAdjust) || 0;
      link.weight = bl.weight == null ? "0" : String(bl.weight);
    }
    if (link) links.push(link);
  }
  if ((data.pageSize === "letter-landscape" || data.pageSize === "a4-landscape") && data.pageLayout !== "horizontal") {
    function moveLegacyLandscapePoint(point) {
      var page = Math.max(0, Math.min(pageCount - 1, Math.floor(point.y / pageHeightPx())));
      point.x += page * pageWidthPx();
      point.y -= page * pageHeightPx();
    }
    nodes.forEach(moveLegacyLandscapePoint);
    [["captionX", "captionY"], ["captionAlphabetX", "captionAlphabetY"], ["captionLanguageX", "captionLanguageY"]].forEach(function (pair) {
      if (typeof window[pair[0]] !== "number" || typeof window[pair[1]] !== "number") return;
      var point = { x: window[pair[0]], y: window[pair[1]] };
      moveLegacyLandscapePoint(point);
      window[pair[0]] = point.x;
      window[pair[1]] = point.y;
    });
  }
  if (constrainToMargins) nodes.forEach(function (node) { constrainNodeToMargins(node); });
  if (typeof document !== "undefined" && data) {
    var activeWs = typeof Workspace !== "undefined" ? Workspace.getActiveId() : null;
    if (typeof data.automataType === "string") {
      var typeEl = document.getElementById("automata-type");
      if (typeEl) typeEl.value = data.automataType;
      try { if (activeWs) localStorage.setItem("fsm-automata-type-" + activeWs, data.automataType); } catch (e) {}
    }
    if (typeof data.automataAlphabet === "string") {
      var alphaEl = document.getElementById("automata-alphabet");
      if (alphaEl) alphaEl.value = data.automataAlphabet;
      try { if (activeWs) localStorage.setItem("fsm-automata-alphabet-" + activeWs, data.automataAlphabet); } catch (e) {}
    }
  }
  if (typeof automataPanelSignature !== "undefined") automataPanelSignature = "";
  if (typeof draw === "function") draw();
}

function snapshotJSON() {
  return JSON.stringify(serializeState());
}

function loadSnapshotJSON(json) {
  if (!json) return;
  try {
    deserializeState(JSON.parse(json));
  } catch (e) {}
}

var backupFailureReported = false;
function saveBackup(reportFailure) {
  if (typeof localStorage === "undefined" || !JSON || !Workspace.getActiveId()) return true;
  var saved = false;
  var failure = null;
  try {
    saved = Workspace.saveActive(serializeState());
  } catch (error) {
    failure = error;
  }
  if (!saved && (reportFailure || !backupFailureReported)) {
    backupFailureReported = true;
    console.error("Could not save the active FSM in browser storage.", failure || "");
    if (typeof showToast === "function") {
      showToast("Changes could not be saved. Export the current diagram. " +
        (failure ? failure.message : "Then reduce storage use."), "error", 10000);
    }
  } else if (saved) {
    backupFailureReported = false;
  }
  return saved;
}

function restoreBackup() {
  if (typeof localStorage === "undefined" || !JSON) return;
  if (!Workspace.getActiveId()) return;
  deserializeState(Workspace.loadActive());
}

// History commit helpers — defined here so other files can call them after mutations.
var __historyTimer = null;

function commitHistory() {
  if (__historyTimer) {
    clearTimeout(__historyTimer);
    __historyTimer = null;
  }
  saveBackup();
  History.push(snapshotJSON());
}

function commitHistoryDebounced() {
  if (__historyTimer) clearTimeout(__historyTimer);
  saveBackup(); // persist data immediately; only history push is debounced
  __historyTimer = setTimeout(function () {
    History.push(snapshotJSON());
    __historyTimer = null;
  }, 400);
}

function flushHistory() {
  if (__historyTimer) {
    clearTimeout(__historyTimer);
    __historyTimer = null;
    History.push(snapshotJSON());
  }
}
