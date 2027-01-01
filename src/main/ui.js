// UI wiring: sidebar (FSM list), toolbar buttons, keyboard shortcuts beyond editor.
// Called from window.onload in fsm.js after Workspace.init() and History.reset().

function wireUI() {
  var sidebarList = document.getElementById("fsm-list");
  var exampleList = document.getElementById("example-fsm-list");
  var yourFsmsTab = document.getElementById("tab-your-fsms");
  var examplesTab = document.getElementById("tab-example-fsms");
  var yourFsmsPanel = document.getElementById("your-fsms-panel");
  var exampleFsmsPanel = document.getElementById("example-fsms-panel");
  var exampleLabelMode = document.getElementById("example-label-mode");
  var exampleRegexOutput = document.getElementById("example-regex-output");
  var exampleRegexInput = document.getElementById("example-regex-input");
  var exampleRegexSyntax = document.getElementById("example-regex-syntax");
  var exampleRegexGenerate = document.getElementById("example-regex-generate");
  var newBtn = document.getElementById("btn-new-fsm");
  var selectAllBtn = document.getElementById("btn-select-all-fsms");
  var deleteSelectedBtn = document.getElementById("btn-delete-selected-fsms");
  var exportWorkspaceBtn = document.getElementById("btn-export-workspace");
  var importWorkspaceBtn = document.getElementById("btn-import-workspace");
  var compactWorkspaceBtn = document.getElementById("btn-compact-workspace");
  var importWorkspaceFile = document.getElementById("workspace-import-file");
  var undoBtn = document.getElementById("btn-undo");
  var redoBtn = document.getElementById("btn-redo");
  var clearBtn = document.getElementById("btn-clear");
  var pngBtn = document.getElementById("btn-png");
  var webpBtn = document.getElementById("btn-webp");
  var svgBtn = document.getElementById("btn-svg");
  var latexBtn = document.getElementById("btn-latex");
  var titleEl = document.getElementById("current-fsm-name");
  var themeBtn = document.getElementById("btn-theme");
  var selectedFsmIds = new Set();
  var activeSidebarTab = "your";
  var allLabelModes;

  function switchToFsm(id) {
    selectedFsmIds.clear();
    setSidebarTab("your");
    if (id === Workspace.getActiveId()) {
      renderSidebar();
      return;
    }
    flushHistory();
    if (!saveBackup(true)) return;
    Workspace.switchTo(id);
    restoreBackup();
    History.reset(snapshotJSON());
    draw();
    updateTitle();
  }

  function setSidebarTab(tab) {
    activeSidebarTab = tab === "examples" ? "examples" : "your";
    var showingExamples = activeSidebarTab === "examples";
    yourFsmsTab.setAttribute("aria-selected", String(!showingExamples));
    examplesTab.setAttribute("aria-selected", String(showingExamples));
    yourFsmsPanel.hidden = showingExamples;
    exampleFsmsPanel.hidden = !showingExamples;
    newBtn.hidden = showingExamples;
  }

  function promptRename(fsm) {
    var newName = prompt("Rename FSM:", fsm.name);
    if (newName == null) return;
    newName = newName.trim();
    if (!newName) return;
    Workspace.rename(fsm.id, newName);
    updateTitle();
  }

  function deleteFsms(fsms) {
    var ids = fsms.map(function (fsm) { return fsm.id; });
    if (!ids.length) return;
    // Avoid window.confirm here: browsers suppress repeated native dialogs after
    // several deletions, which made the delete buttons appear to stop working.
    var dialog = document.getElementById("delete-fsm-dialog");
    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.id = "delete-fsm-dialog";
      dialog.innerHTML =
        '<p class="delete-fsm-message"></p>' +
        '<div class="delete-fsm-actions"><button type="button" data-action="cancel">Cancel</button>' +
        '<button type="button" data-action="delete">Delete FSM</button></div>';
      document.body.appendChild(dialog);
      dialog.querySelector('[data-action="cancel"]').onclick = function () {
        dialog.close("cancel");
      };
      dialog.querySelector('[data-action="delete"]').onclick = function () {
        dialog.close("delete");
      };
    }
    var deletingAll = ids.length === Workspace.list().length;
    dialog.querySelector(".delete-fsm-message").textContent = ids.length === 1
      ? 'Delete “' + fsms[0].name + '”? This cannot be undone.'
      : "Delete " + ids.length + " selected FSMs? This cannot be undone." +
        (deletingAll ? " An empty FSM will remain in the workspace." : "");
    dialog.querySelector('[data-action="delete"]').textContent =
      ids.length === 1 ? "Delete FSM" : "Delete " + ids.length + " FSMs";
    dialog.onclose = function () {
      if (dialog.returnValue !== "delete") return;
      // The sidebar may have changed while the confirmation was open.
      var existingIds = new Set(Workspace.list().map(function (item) { return item.id; }));
      var idsToRemove = ids.filter(function (id) { return existingIds.has(id); });
      if (!idsToRemove.length) return;
      var activeWasRemoved = idsToRemove.indexOf(Workspace.getActiveId()) >= 0;
      Workspace.removeMany(idsToRemove);
      selectedFsmIds.clear();
      renderSidebar();
      if (activeWasRemoved) {
        restoreBackup();
        History.reset(snapshotJSON());
        draw();
      }
      showToast("Deleted " + idsToRemove.length + (idsToRemove.length === 1 ? " FSM" : " FSMs"));
      updateTitle();
    };
    dialog.showModal();
  }

  function deleteFsm(fsm) {
    deleteFsms([fsm]);
  }

  function toggleFsmSelection(id) {
    if (selectedFsmIds.has(id)) selectedFsmIds.delete(id);
    else selectedFsmIds.add(id);
    renderSidebar();
  }

  function createExample(example) {
    flushHistory();
    if (!saveBackup(true)) return;
    try {
      var data = fsmExampleDataWithLabelMode(example, exampleLabelMode ? exampleLabelMode.value : "lean4");
      var id = Workspace.createWithData(example.name, data);
      selectedFsmIds.clear();
      setSidebarTab("your");
      Workspace.switchTo(id);
      restoreBackup();
      History.reset(snapshotJSON());
      draw();
      updateTitle();
      showToast("Added example: " + example.name);
    } catch (error) {
      showToast(error.message, "error", 10000);
    }
  }

  function generateRegexExample(example, button) {
    var regexInput = document.getElementById("automata-regex");
    if (!regexInput || typeof automataGenerateRegex !== "function") {
      showToast("Regex examples are unavailable.", "error");
      return;
    }
    var selectedOutput = exampleRegexOutput ? exampleRegexOutput.value : "suggested";
    var suggestedOutput = example.mode || "nfa";
    var outputMode = fsmRegexExampleOutputMode(example, selectedOutput);
    if (outputMode === suggestedOutput && (example.states > 64 || example.transitions > 256) &&
      !confirm("This example may create a large diagram (" + example.states + " states and " +
        example.transitions + " transitions). Continue?")) return;
    selectedFsmIds.clear();
    setSidebarTab("your");
    automataGenerateRegex("Example: " + example.name, {
      regex: example.regex,
      mode: outputMode,
      syntax: "python",
      labelMode: exampleLabelMode ? exampleLabelMode.value : "lean4",
      button: button,
      onError: function (error) { showToast(error.message, "error"); },
    });
  }

  function generateCustomRegex() {
    var expression = exampleRegexInput ? exampleRegexInput.value.trim() : "";
    if (!expression) {
      showToast("Enter a regular expression first.", "error");
      return;
    }
    if (typeof automataGenerateRegex !== "function") {
      showToast("Regex generation is unavailable.", "error");
      return;
    }
    var selectedOutput = exampleRegexOutput ? exampleRegexOutput.value : "suggested";
    selectedFsmIds.clear();
    setSidebarTab("your");
    automataGenerateRegex(null, {
      regex: expression,
      mode: fsmRegexExampleOutputMode({}, selectedOutput),
      syntax: exampleRegexSyntax ? exampleRegexSyntax.value : "python",
      labelMode: exampleLabelMode ? exampleLabelMode.value : "lean4",
      button: exampleRegexGenerate,
      onError: function (error) { showToast(error.message, "error"); },
    });
  }

  function renderSidebar() {
    var fsms = Workspace.list();
    var activeId = Workspace.getActiveId();
    var existingIds = new Set(fsms.map(function (fsm) { return fsm.id; }));
    selectedFsmIds.forEach(function (id) {
      if (!existingIds.has(id)) selectedFsmIds.delete(id);
    });

    // rebuild list
    while (sidebarList.firstChild)
      sidebarList.removeChild(sidebarList.firstChild);

    fsms.forEach(function (fsm) {
      var li = document.createElement("li");
      var selected = selectedFsmIds.has(fsm.id);
      li.className = (fsm.id === activeId ? "active " : "") + (selected ? "multi-selected" : "");
      li.onclick = function (event) {
        if (event.ctrlKey || event.metaKey) {
          toggleFsmSelection(fsm.id);
          return;
        }
        switchToFsm(fsm.id);
      };

      var name = document.createElement("button");
      name.type = "button";
      name.className = "name";
      name.textContent = fsm.name;
      name.title = fsm.name;
      name.setAttribute("aria-pressed", String(selected));
      if (fsm.id === activeId) name.setAttribute("aria-current", "true");
      name.ondblclick = function (e) {
        e.stopPropagation();
        promptRename(fsm);
      };

      var renameBtn = document.createElement("button");
      renameBtn.className = "icon";
      renameBtn.title = "Rename";
      renameBtn.textContent = "✎"; // pencil
      renameBtn.onclick = function (e) {
        e.stopPropagation();
        promptRename(fsm);
      };

      var delBtn = document.createElement("button");
      delBtn.className = "icon";
      delBtn.title = "Delete";
      delBtn.textContent = "×"; // ×
      delBtn.onclick = function (e) {
        e.stopPropagation();
        deleteFsm(fsm);
      };

      li.appendChild(name);
      li.appendChild(renameBtn);
      li.appendChild(delBtn);
      sidebarList.appendChild(li);
    });

    var allSelected = fsms.length > 0 && selectedFsmIds.size === fsms.length;
    selectAllBtn.textContent = allSelected ? "Clear selection" : "Select all";
    deleteSelectedBtn.disabled = selectedFsmIds.size === 0;
    deleteSelectedBtn.textContent = selectedFsmIds.size
      ? "Delete selected (" + selectedFsmIds.size + ")"
      : "Delete selected";

    while (exampleList.firstChild) exampleList.removeChild(exampleList.firstChild);
    function exampleHeading(label) {
      var li = document.createElement("li"), heading = document.createElement("h4");
      li.className = "example-category";
      heading.textContent = label;
      li.appendChild(heading);
      exampleList.appendChild(li);
    }
    function addMachineExample(example) {
      var li = document.createElement("li");
      var name = document.createElement("span");
      name.className = "name";
      name.textContent = example.name;
      name.title = example.description || example.name;
      var useBtn = document.createElement("button");
      useBtn.className = "icon";
      useBtn.style.opacity = "0.75";
      useBtn.title = "Add an editable copy to Your FSMs";
      useBtn.setAttribute("aria-label", "Add example: " + example.name);
      useBtn.textContent = "+";
      useBtn.onclick = function () { createExample(example); };
      li.appendChild(name);
      li.appendChild(useBtn);
      exampleList.appendChild(li);
    }
    var examples = typeof FSM_EXAMPLES === "undefined" ? [] : FSM_EXAMPLES;
    [
      ["Finite-state acceptors (FSA)", ["dfa", "nfa", "partial-dfa", "unambiguous-nfa", "acyclic-dfa", "reversible-dfa", "gnfa", "2dfa", "2nfa", "afa"]],
      ["Deterministic transducers (FST)", ["moore", "mealy"]],
      ["Nondeterministic transducers (NFST)", ["nfst", "nmealy", "nmoore"]],
      ["Probabilistic finite-state models", ["markov", "hmm"]],
      ["Infinite-word acceptors", ["buchi", "cobuchi", "parity", "rabin", "streett"]],
    ].forEach(function (group) {
      var matching = examples.filter(function (example) { return group[1].indexOf(example.data.automataType) >= 0; });
      if (!matching.length) return;
      exampleHeading(group[0]);
      matching.forEach(addMachineExample);
    });
    exampleHeading("Regex examples");
    (typeof FSM_REGEX_EXAMPLES === "undefined" ? [] : FSM_REGEX_EXAMPLES).forEach(function (example) {
      var li = document.createElement("li");
      var name = document.createElement("span");
      name.className = "name";
      name.textContent = example.name;
      name.title = example.regex;
      var useBtn = document.createElement("button");
      useBtn.className = "icon";
      useBtn.style.opacity = "0.75";
      useBtn.title = "Generate an FSM from this Pyformlang PythonRegex";
      useBtn.setAttribute("aria-label", "Generate regex example: " + example.name);
      useBtn.textContent = "+";
      useBtn.onclick = function () { generateRegexExample(example, useBtn); };
      li.appendChild(name);
      li.appendChild(useBtn);
      exampleList.appendChild(li);
    });
  }

  function updateTitle() {
    var active = Workspace.getActive();
    if (titleEl && active) titleEl.textContent = active.name;
  }

  function updateToolbar() {
    undoBtn.disabled = !History.canUndo();
    redoBtn.disabled = !History.canRedo();
  }

  var pendingWorkspaceArchive = null;
  var selectedImportMode = "append";
  var workspaceImportDialog = null;
  var workspaceReplaceDialog = null;

  function ensureWorkspaceImportDialogs() {
    if (workspaceImportDialog) return;
    workspaceImportDialog = document.createElement("dialog");
    workspaceImportDialog.id = "workspace-import-dialog";
    workspaceImportDialog.innerHTML =
      '<p class="workspace-import-message"></p>' +
      '<div class="workspace-import-options" role="group" aria-label="Import behavior">' +
      '<button type="button" data-mode="append" aria-pressed="true"><span>Append FSMs</span><span class="workspace-import-check" aria-hidden="true">✓</span><small>Keep existing FSMs and add imported ones.</small></button>' +
      '<button type="button" data-mode="replace" aria-pressed="false"><span>Replace workspace</span><span class="workspace-import-check" aria-hidden="true" hidden>✓</span><small>Remove existing FSMs and use only the imported ones.</small></button></div>' +
      '<p class="workspace-import-warning" hidden></p>' +
      '<div class="delete-fsm-actions"><button type="button" data-action="cancel">Cancel</button>' +
      '<button type="button" data-action="import">Append FSMs</button></div>';
    document.body.appendChild(workspaceImportDialog);

    workspaceReplaceDialog = document.createElement("dialog");
    workspaceReplaceDialog.id = "workspace-replace-dialog";
    workspaceReplaceDialog.innerHTML =
      '<p class="delete-fsm-message"></p>' +
      '<div class="delete-fsm-actions"><button type="button" data-action="cancel">Go back</button>' +
      '<button type="button" data-action="replace">Replace workspace</button></div>';
    document.body.appendChild(workspaceReplaceDialog);

    workspaceImportDialog.querySelectorAll("[data-mode]").forEach(function (button) {
      button.onclick = function () {
        selectedImportMode = button.getAttribute("data-mode");
        workspaceImportDialog.querySelectorAll("[data-mode]").forEach(function (option) {
          var selected = option === button;
          option.setAttribute("aria-pressed", String(selected));
          option.querySelector(".workspace-import-check").hidden = !selected;
        });
        var warning = workspaceImportDialog.querySelector(".workspace-import-warning");
        warning.hidden = selectedImportMode !== "replace";
        var currentCount = Workspace.list().length;
        warning.textContent = "Replacing permanently removes " + currentCount +
          (currentCount === 1 ? " current FSM. " : " current FSMs. ") + "This cannot be undone.";
        workspaceImportDialog.querySelector('[data-action="import"]').textContent =
          selectedImportMode === "replace" ? "Review replacement…" : "Append FSMs";
      };
    });
    workspaceImportDialog.querySelector('[data-action="cancel"]').onclick = function () {
      pendingWorkspaceArchive = null;
      workspaceImportDialog.close("cancel");
    };
    workspaceImportDialog.addEventListener("close", function () {
      if (!workspaceImportDialog.returnValue || workspaceImportDialog.returnValue === "cancel") {
        pendingWorkspaceArchive = null;
      }
    });
    workspaceReplaceDialog.querySelector('[data-action="cancel"]').onclick = function () {
      workspaceReplaceDialog.close("cancel");
    };
    workspaceReplaceDialog.querySelector('[data-action="replace"]').onclick = function () {
      performWorkspaceImport("replace");
    };
    workspaceImportDialog.querySelector('[data-action="import"]').onclick = function () {
      if (selectedImportMode === "replace") {
        var importedCount = pendingWorkspaceArchive && Array.isArray(pendingWorkspaceArchive.fsms)
          ? pendingWorkspaceArchive.fsms.length
          : 0;
        var currentCount = Workspace.list().length;
        workspaceReplaceDialog.querySelector(".delete-fsm-message").textContent =
          "Replace " + currentCount + (currentCount === 1 ? " current FSM" : " current FSMs") +
          " with " + importedCount + (importedCount === 1 ? " imported FSM" : " imported FSMs") +
          "? This cannot be undone.";
        workspaceReplaceDialog.returnValue = "";
        workspaceReplaceDialog.showModal();
      } else {
        performWorkspaceImport("append");
      }
    };
  }

  function performWorkspaceImport(mode) {
    try {
      if (!pendingWorkspaceArchive) throw new Error("Choose a workspace JSON file first.");
      var count = Workspace.importAll(pendingWorkspaceArchive, mode);
      pendingWorkspaceArchive = null;
      selectedFsmIds.clear();
      setSidebarTab("your");
      if (workspaceReplaceDialog.open) workspaceReplaceDialog.close("imported");
      if (workspaceImportDialog.open) workspaceImportDialog.close("imported");
      if (mode === "replace") {
        restoreBackup();
        History.reset(snapshotJSON());
        draw();
        updateTitle();
      }
      showToast(mode === "replace"
        ? "Replaced workspace with " + count + (count === 1 ? " FSM" : " FSMs")
        : "Imported " + count + (count === 1 ? " FSM; existing FSMs were kept." : " FSMs; existing FSMs were kept."));
    } catch (error) {
      showToast(error.message, "error");
    }
  }

  function openWorkspaceImportDialog(file, archive) {
    ensureWorkspaceImportDialogs();
    pendingWorkspaceArchive = archive;
    selectedImportMode = "append";
    var importedCount = Array.isArray(archive.fsms) ? archive.fsms.length : 0;
    workspaceImportDialog.querySelector(".workspace-import-message").textContent =
      "Import " + importedCount + (importedCount === 1 ? " FSM" : " FSMs") +
      " from “" + file.name + "”. Choose what to do with your current workspace.";
    workspaceImportDialog.querySelectorAll("[data-mode]").forEach(function (button) {
      var selected = button.getAttribute("data-mode") === "append";
      button.setAttribute("aria-pressed", String(selected));
      button.querySelector(".workspace-import-check").hidden = !selected;
    });
    workspaceImportDialog.querySelector(".workspace-import-warning").hidden = true;
    workspaceImportDialog.querySelector('[data-action="import"]').textContent = "Append FSMs";
    workspaceImportDialog.returnValue = "";
    workspaceImportDialog.showModal();
  }

  newBtn.onclick = function () {
    flushHistory();
    if (!saveBackup(true)) return;
    try {
      var id = Workspace.create();
      selectedFsmIds.clear();
      setSidebarTab("your");
      Workspace.switchTo(id);
      restoreBackup();
      History.reset(snapshotJSON());
      draw();
      updateTitle();
    } catch (error) {
      showToast(error.message, "error", 10000);
    }
  };

  compactWorkspaceBtn.onclick = function () {
    if (!confirm("Back up your workspace first and close other tabs of this site. Reduce storage use without deleting FSMs?")) return;
    try {
      var result = Workspace.compact();
      showToast("Reduced storage use for " + result.count + " FSMs.", "", 10000);
    } catch (error) {
      console.error("Could not reduce workspace storage:", error);
      showToast("Storage reduction stopped. FSMs already reduced remain reduced; none were deleted. " + error.message, "error", 10000);
    }
  };

  yourFsmsTab.onclick = function () {
    setSidebarTab("your");
  };
  examplesTab.onclick = function () {
    setSidebarTab("examples");
  };
  if (exampleLabelMode) {
    var regexLabelMode = document.getElementById("automata-regex-label-mode");
    if (regexLabelMode) regexLabelMode.value = exampleLabelMode.value;
    exampleLabelMode.addEventListener("change", function () {
      var regexLabelMode = document.getElementById("automata-regex-label-mode");
      if (regexLabelMode) regexLabelMode.value = exampleLabelMode.value;
    });
  }
  if (exampleRegexGenerate) {
    exampleRegexGenerate.onclick = generateCustomRegex;
  }
  if (exampleRegexInput) {
    exampleRegexInput.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        generateCustomRegex();
      }
    });
  }
  selectAllBtn.onclick = function () {
    var fsms = Workspace.list();
    if (fsms.length && selectedFsmIds.size === fsms.length) {
      selectedFsmIds.clear();
    } else {
      fsms.forEach(function (fsm) { selectedFsmIds.add(fsm.id); });
    }
    renderSidebar();
  };
  deleteSelectedBtn.onclick = function () {
    var selected = Workspace.list().filter(function (fsm) { return selectedFsmIds.has(fsm.id); });
    deleteFsms(selected);
  };
  exportWorkspaceBtn.onclick = function () {
    try {
      var archive = Workspace.exportAll();
      if (!downloadBlob("fsm-workspace.json", JSON.stringify(archive, null, 2), "application/json;charset=utf-8")) {
        throw new Error("The workspace file could not be downloaded.");
      }
      showToast("Exported " + archive.fsms.length + (archive.fsms.length === 1 ? " FSM" : " FSMs"));
    } catch (error) {
      showToast(error.message, "error");
    }
  };
  importWorkspaceBtn.onclick = function () {
    importWorkspaceFile.click();
  };
  importWorkspaceFile.onchange = function () {
    var file = importWorkspaceFile.files && importWorkspaceFile.files[0];
    importWorkspaceFile.value = "";
    if (!file) return;
    if (!/\.json$/i.test(file.name)) {
      showToast("Choose a workspace .json file.", "error");
      return;
    }
    file.text().then(function (text) {
      var archive;
      try {
        archive = JSON.parse(text);
      } catch (error) {
        throw new Error("The workspace file is not valid JSON.");
      }
      openWorkspaceImportDialog(file, archive);
    }).catch(function (error) {
      showToast(error.message || "Could not read the workspace file.", "error");
    });
  };

  undoBtn.onclick = function () {
    performUndo();
  };
  redoBtn.onclick = function () {
    performRedo();
  };
  clearBtn.onclick = function () {
    clearAll();
  };

  function bindExport(btn, fn) {
    if (!btn) return;
    btn.onclick = function (e) {
      e.preventDefault();
      fn();
    };
  }
  bindExport(pngBtn, saveAsPNG);
  bindExport(webpBtn, saveAsWebP);
  ["avif", "jpg", "gif", "ico", "bmp", "jxl", "tiff", "apng"].forEach(function (format) {
    bindExport(document.getElementById("btn-" + format), function () { saveAsAdditionalRaster(format); });
  });
  bindExport(svgBtn, saveAsSVG);
  bindExport(latexBtn, saveAsLaTeX);
  bindExport(document.getElementById("btn-pandoc-image"), function () { saveAsPandocMarkdown("image"); });
  bindExport(document.getElementById("btn-pandoc-tikz"), function () { saveAsPandocMarkdown("tikz"); });
  bindExport(document.getElementById("btn-pyfoma"), saveAsPyFoma);
  bindExport(document.getElementById("btn-pyformlang"), saveAsPyformlang);
  bindExport(document.getElementById("btn-xstate"), function () { saveAsLibraryMachine("xstate"); });
  bindExport(document.getElementById("btn-pynini"), function () { saveAsLibraryMachine("pynini"); });
  bindExport(document.getElementById("btn-automatalib"), function () { saveAsLibraryMachine("automatalib"); });
  bindExport(document.getElementById("btn-lean4"), saveAsLean4);
  bindExport(document.getElementById("btn-smt2"), saveAsSmt2);
  bindExport(document.getElementById("btn-jff"), saveAsJff);
  bindExport(document.getElementById("btn-dot-pyfoma"), function () { saveAsDOT("pyfoma"); });
  bindExport(document.getElementById("btn-dot-pyformlang"), function () { saveAsDOT("pyformlang"); });
  bindExport(document.getElementById("btn-dot-pynini"), function () { saveAsDOT("pynini"); });
  bindExport(document.getElementById("btn-dot-automatalib"), function () { saveAsDOT("automatalib"); });
  if (typeof wireStyleUI === "function") wireStyleUI();
  if (typeof wireNamesUI === "function") wireNamesUI();
  allLabelModes = document.getElementById("select-all-label-mode");
  if (typeof wireExportOptionsUI === "function") wireExportOptionsUI();
  if (typeof wireImportUI === "function") wireImportUI();
  if (typeof wirePagesUI === "function") wirePagesUI();
  if (typeof wireAutomataUI === "function") wireAutomataUI();
  if (typeof addCreditLine === "function") addCreditLine();
  bindExport(document.getElementById("btn-typst"), saveAsTypst);

  if (allLabelModes) {
    allLabelModes.onchange = function () {
      if (this.value === "latex" || this.value === "typst" || this.value === "lean4") setAllLabelModes(this.value);
    };
    updateLabelModeButton();
  }

  function updateThemeButton() {
    if (!themeBtn) return;
    var mode = Theme.get();
    var label =
      mode === "system" ? "Auto" : mode === "light" ? "Light" : "Dark";
    var icon = mode === "system" ? "◐" : mode === "light" ? "☀" : "☾";
    themeBtn.textContent = icon + " " + label;
    themeBtn.setAttribute(
      "aria-label",
      "Theme: " + label + " (click to change)",
    );
    themeBtn.title = "Theme: " + label + " (click to cycle)";
  }

  if (themeBtn && typeof Theme !== "undefined") {
    themeBtn.onclick = function () {
      Theme.cycle();
    };
    Theme.onChange(function () {
      updateThemeButton();
      if (typeof syncStyleInputs === "function") syncStyleInputs();
      draw(); // re-render canvas with new theme colors
    });
    updateThemeButton();
  }

  Workspace.onChange(function () {
    renderSidebar();
    updateTitle();
  });
  History.onChange(updateToolbar);

  setSidebarTab("your");
  renderSidebar();
  updateTitle();
  updateToolbar();
}
