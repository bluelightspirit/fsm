// Workspace: manages multiple FSMs persisted in localStorage.
// Storage layout:
//   fsm_workspace = { version, activeId, fsms: [{id, name, createdAt, updatedAt}] }
//   fsm_data_<id> = { nodes: [...], links: [...] }
// Migrates legacy `fsm` key (single-FSM) into the new format on first load.

var Workspace = (function () {
  var WORKSPACE_KEY = "fsm_workspace";
  var DATA_PREFIX = "fsm_data_";
  var LEGACY_KEY = "fsm";
  var VERSION = 2;

  var meta = null;
  var listeners = [];

  function uuid() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
      try {
        return crypto.randomUUID();
      } catch (e) {}
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(
      /[xy]/g,
      function (c) {
        var r = (Math.random() * 16) | 0;
        var v = c === "x" ? r : (r & 0x3) | 0x8;
        return v.toString(16);
      },
    );
  }

  function dataKey(id) {
    return DATA_PREFIX + id;
  }

  function safeGet(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function safeSet(key, val) {
    try {
      localStorage.setItem(key, val);
      return true;
    } catch (e) {}
    return false;
  }

  function safeRemove(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {}
  }

  function loadMeta() {
    var raw = safeGet(WORKSPACE_KEY);
    if (!raw) return null;
    try {
      var obj = JSON.parse(raw);
      if (obj && obj.fsms) return obj;
    } catch (e) {}
    return null;
  }

  function saveMeta() {
    return safeSet(WORKSPACE_KEY, JSON.stringify(meta));
  }

  function readData(id) {
    var raw = safeGet(dataKey(id));
    if (!raw) return { nodes: [], links: [] };
    try {
      var obj = JSON.parse(raw);
      if (obj && obj.nodes && obj.links) return obj;
    } catch (e) {}
    return { nodes: [], links: [] };
  }

  function writeData(id, data) {
    return safeSet(dataKey(id), JSON.stringify(data));
  }

  function dataProblem(data) {
    if (!data || !Array.isArray(data.nodes) || !Array.isArray(data.links)) {
      return "Each FSM must contain nodes and links.";
    }
    function validNodeIndex(index) {
      return Number.isInteger(index) && index >= 0 && index < data.nodes.length;
    }
    for (var i = 0; i < data.nodes.length; i++) {
      var node = data.nodes[i];
      if (!node || !Number.isFinite(node.x) || !Number.isFinite(node.y)) {
        return "Each state must have finite canvas coordinates.";
      }
    }
    for (var i = 0; i < data.links.length; i++) {
      var link = data.links[i];
      if (!link || ["Link", "SelfLink", "StartLink"].indexOf(link.type) < 0) {
        return "An arrow has an unsupported type.";
      }
      if (link.type === "Link") {
        if (!validNodeIndex(link.nodeA) || !validNodeIndex(link.nodeB)) {
          return "An arrow points to a state that does not exist.";
        }
      } else if (!validNodeIndex(link.node)) {
        return "An arrow points to a state that does not exist.";
      }
      if (link.curvePoints != null && (!Array.isArray(link.curvePoints) ||
        link.curvePoints.some(function (point) {
          return !point || !Number.isFinite(point.t) || !Number.isFinite(point.perpendicular);
        }))) {
        return "An arrow has invalid curve data.";
      }
    }
    return null;
  }

  function uniqueName(name, reserved) {
    var base = String(name || "").trim() || "FSM";
    var candidate = base;
    var suffix = 2;
    while (reserved.has(candidate.toLowerCase())) {
      candidate = base + " (" + suffix++ + ")";
    }
    reserved.add(candidate.toLowerCase());
    return candidate;
  }

  function migrate() {
    var legacyRaw = safeGet(LEGACY_KEY);
    var id = uuid();
    var now = Date.now();
    meta = {
      version: VERSION,
      activeId: id,
      fsms: [{ id: id, name: "FSM 1", createdAt: now, updatedAt: now }],
    };
    if (legacyRaw) {
      try {
        var parsed = JSON.parse(legacyRaw);
        if (parsed && parsed.nodes && parsed.links) {
          writeData(id, parsed);
        }
      } catch (e) {}
    } else {
      writeData(id, { nodes: [], links: [] });
    }
    saveMeta();
    safeRemove(LEGACY_KEY);
  }

  function ensureNonEmpty() {
    if (!meta.fsms.length) {
      var id = uuid();
      var now = Date.now();
      meta.fsms.push({ id: id, name: "FSM 1", createdAt: now, updatedAt: now });
      meta.activeId = id;
      writeData(id, { nodes: [], links: [] });
    }
    // validate activeId
    var found = false;
    for (var i = 0; i < meta.fsms.length; i++) {
      if (meta.fsms[i].id === meta.activeId) {
        found = true;
        break;
      }
    }
    if (!found) meta.activeId = meta.fsms[0].id;
  }

  function findFsm(id) {
    for (var i = 0; i < meta.fsms.length; i++) {
      if (meta.fsms[i].id === id) return meta.fsms[i];
    }
    return null;
  }

  function notify() {
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i]();
      } catch (e) {}
    }
  }

  return {
    init: function () {
      meta = loadMeta();
      if (!meta) {
        migrate();
      }
      ensureNonEmpty();
      saveMeta();
    },
    list: function () {
      return meta.fsms.map(function (f) {
        return { id: f.id, name: f.name };
      });
    },
    getActiveId: function () {
      return meta.activeId;
    },
    getActive: function () {
      return findFsm(meta.activeId);
    },
    loadActive: function () {
      return readData(meta.activeId);
    },
    saveActive: function (data) {
      writeData(meta.activeId, data);
      var active = findFsm(meta.activeId);
      if (active) {
        active.updatedAt = Date.now();
        saveMeta();
      }
    },
    create: function (name) {
      var id = uuid();
      var now = Date.now();
      var fsm = {
        id: id,
        name: name || "FSM " + (meta.fsms.length + 1),
        createdAt: now,
        updatedAt: now,
      };
      meta.fsms.push(fsm);
      writeData(id, { nodes: [], links: [] });
      saveMeta();
      notify();
      return id;
    },
    createWithData: function (name, data) {
      var problem = dataProblem(data);
      if (problem) throw new Error(problem);
      var id = uuid();
      var now = Date.now();
      var fsm = {
        id: id,
        name: name || "FSM " + (meta.fsms.length + 1),
        createdAt: now,
        updatedAt: now,
      };
      if (!writeData(id, data)) throw new Error("Could not save the FSM in browser storage.");
      meta.fsms.push(fsm);
      if (!saveMeta()) {
        meta.fsms.pop();
        safeRemove(dataKey(id));
        throw new Error("Could not update the workspace in browser storage.");
      }
      notify();
      return id;
    },
    exportAll: function () {
      return {
        format: "fsm-workspace",
        version: 1,
        fsms: meta.fsms.map(function (fsm) {
          return { name: fsm.name, data: readData(fsm.id) };
        }),
      };
    },
    importAll: function (archive, mode) {
      if (!archive || archive.format !== "fsm-workspace" || archive.version !== 1 ||
        !Array.isArray(archive.fsms) || !archive.fsms.length) {
        throw new Error("This is not a supported FSM workspace JSON file.");
      }
      mode = mode || "append";
      if (mode !== "append" && mode !== "replace") {
        throw new Error("Choose whether to append or replace the workspace.");
      }
      var previousFsms = meta.fsms;
      var previousActiveId = meta.activeId;
      var reserved = new Set((mode === "append" ? meta.fsms : []).map(function (fsm) {
        return fsm.name.toLowerCase();
      }));
      var imported = archive.fsms.map(function (entry) {
        if (!entry || typeof entry.name !== "string") {
          throw new Error("Every imported FSM must have a name.");
        }
        var problem = dataProblem(entry.data);
        if (problem) throw new Error(problem);
        return {
          id: uuid(),
          name: uniqueName(entry.name, reserved),
          data: JSON.parse(JSON.stringify(entry.data)),
        };
      });
      var now = Date.now();
      var records = imported.map(function (entry) {
        return { id: entry.id, name: entry.name, createdAt: now, updatedAt: now };
      });
      var writtenIds = [];
      for (var i = 0; i < imported.length; i++) {
        if (!writeData(imported[i].id, imported[i].data)) {
          writtenIds.forEach(function (id) { safeRemove(dataKey(id)); });
          throw new Error("Could not save the imported FSMs in browser storage.");
        }
        writtenIds.push(imported[i].id);
      }
      meta.fsms = (mode === "replace" ? [] : previousFsms).concat(records);
      if (mode === "replace") meta.activeId = records[0].id;
      if (!saveMeta()) {
        meta.fsms = previousFsms;
        meta.activeId = previousActiveId;
        writtenIds.forEach(function (id) { safeRemove(dataKey(id)); });
        throw new Error("Could not update the workspace in browser storage.");
      }
      if (mode === "replace") {
        previousFsms.forEach(function (fsm) { safeRemove(dataKey(fsm.id)); });
      }
      notify();
      return records.length;
    },
    rename: function (id, name) {
      var fsm = findFsm(id);
      if (!fsm) return;
      fsm.name = name;
      fsm.updatedAt = Date.now();
      saveMeta();
      notify();
    },
    remove: function (id) {
      for (var i = 0; i < meta.fsms.length; i++) {
        if (meta.fsms[i].id === id) {
          meta.fsms.splice(i, 1);
          break;
        }
      }
      safeRemove(dataKey(id));
      if (meta.activeId === id) {
        meta.activeId = meta.fsms.length ? meta.fsms[0].id : null;
      }
      ensureNonEmpty();
      saveMeta();
      notify();
    },
    removeMany: function (ids) {
      var requested = new Set(ids || []);
      var removed = meta.fsms.filter(function (fsm) { return requested.has(fsm.id); });
      if (!removed.length) return 0;
      var remaining = meta.fsms.filter(function (fsm) { return !requested.has(fsm.id); });
      removed.forEach(function (fsm) { safeRemove(dataKey(fsm.id)); });
      meta.fsms = remaining;
      if (removed.some(function (fsm) { return fsm.id === meta.activeId; })) {
        meta.activeId = remaining.length ? remaining[0].id : null;
      }
      ensureNonEmpty();
      saveMeta();
      notify();
      return removed.length;
    },
    switchTo: function (id) {
      if (!findFsm(id)) return;
      meta.activeId = id;
      saveMeta();
      notify();
    },
    onChange: function (fn) {
      listeners.push(fn);
    },
  };
})();
