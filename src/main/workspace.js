// Workspace: manages multiple FSMs persisted in localStorage.
// Storage layout:
//   fsm_workspace = { version, activeId, fsms: [{id, name, createdAt, updatedAt}] }
//   fsm_data_<id> = plain JSON or a versioned, compressed JSON snapshot
// Migrates legacy `fsm` key (single-FSM) into the new format on first load.

var Workspace = (function () {
  var WORKSPACE_KEY = "fsm_workspace";
  var DATA_PREFIX = "fsm_data_";
  var LEGACY_KEY = "fsm";
  var VERSION = 2;
  var COMPRESSED_PREFIX = "fsm-deflate-v1:";

  var meta = null;
  var listeners = [];
  var cachedJson = null;
  var cachedSnapshot = null;

  function encodeSnapshot(json) {
    if (json.length < 512) return json;
    if (json === cachedJson) return cachedSnapshot;
    if (typeof pako === "undefined") throw new Error("Storage compression is unavailable. Reload the app before saving.");
    var bytes = pako.deflate(json, { level: 1 });
    var binary = "";
    for (var i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    }
    var compressed = COMPRESSED_PREFIX + btoa(binary);
    cachedJson = json;
    cachedSnapshot = compressed.length < json.length ? compressed : json;
    return cachedSnapshot;
  }

  function decodeSnapshot(raw) {
    if (raw.indexOf(COMPRESSED_PREFIX) !== 0) return raw;
    if (typeof pako === "undefined") throw new Error("Storage decompression is unavailable. Reload the app before opening saved FSMs.");
    try {
      var binary = atob(raw.slice(COMPRESSED_PREFIX.length));
      var bytes = new Uint8Array(binary.length);
      for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return pako.inflate(bytes, { to: "string" });
    } catch (error) {
      console.error("Could not decompress a saved FSM:", error);
      throw new Error("A saved FSM could not be decompressed. Its stored data was not changed.");
    }
  }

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

  function setRequired(key, val) {
    try {
      localStorage.setItem(key, val);
    } catch (error) {
      console.error("Could not save FSM workspace data:", error);
      if (error && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED")) {
        throw new Error("Browser storage is full. Back up your workspace, then use Reduce storage use and retry.");
      }
      if (error && error.name === "SecurityError") {
        throw new Error("Browser storage is blocked. Allow site storage in your browser settings and try again.");
      }
      throw new Error("Browser storage rejected the save. Check the browser console for details.");
    }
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
    var json = decodeSnapshot(raw);
    try {
      var obj = JSON.parse(json);
      if (obj && obj.nodes && obj.links) return obj;
    } catch (error) {
      console.error("Could not read a saved FSM:", error);
    }
    throw new Error("A saved FSM is invalid. Its stored data was not changed.");
  }

  function writeData(id, data) {
    return safeSet(dataKey(id), encodeSnapshot(JSON.stringify(data)));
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
      if (!writeData(meta.activeId, data)) return false;
      var active = findFsm(meta.activeId);
      if (active) {
        active.updatedAt = Date.now();
        saveMeta();
      }
      return true;
    },
    create: function (name) {
      return this.createWithData(name, { nodes: [], links: [] });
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
      setRequired(dataKey(id), encodeSnapshot(JSON.stringify(data)));
      meta.fsms.push(fsm);
      try {
        setRequired(WORKSPACE_KEY, JSON.stringify(meta));
      } catch (error) {
        meta.fsms.pop();
        safeRemove(dataKey(id));
        throw error;
      }
      notify();
      return id;
    },
    compact: function () {
      var count = 0, saved = 0;
      for (var i = 0; i < meta.fsms.length; i++) {
        var key = dataKey(meta.fsms[i].id);
        var raw = localStorage.getItem(key);
        if (!raw || raw.indexOf(COMPRESSED_PREFIX) === 0) continue;
        var json = decodeSnapshot(raw);
        var data = JSON.parse(json);
        var problem = dataProblem(data);
        if (problem) throw new Error("Storage reduction stopped: " + problem);
        var compressed = encodeSnapshot(json);
        if (compressed.length >= raw.length) continue;
        if (decodeSnapshot(compressed) !== json) throw new Error("Storage reduction verification failed; the FSM was not changed.");
        if (localStorage.getItem(key) !== raw) throw new Error("An FSM changed in another tab; storage reduction stopped.");
        localStorage.setItem(key, compressed);
        count++;
        saved += raw.length - compressed.length;
      }
      return { count: count, saved: saved };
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
      try {
        for (var i = 0; i < imported.length; i++) {
          setRequired(dataKey(imported[i].id), encodeSnapshot(JSON.stringify(imported[i].data)));
          writtenIds.push(imported[i].id);
        }
      } catch (error) {
        writtenIds.forEach(function (id) { safeRemove(dataKey(id)); });
        throw error;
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
