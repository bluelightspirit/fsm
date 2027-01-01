// Compiler-backed previews are cached by source, independently of diagram geometry.
var labelPreviewCache = new Map();
var labelPreviewQueue = [];
var labelPreviewRunning = false;
var labelPreviewFramePromise = null;
var labelPreviewTypstUnavailable = "";

function labelPreviewFrame() {
  if (!labelPreviewFramePromise) {
    labelPreviewFramePromise = new Promise(function (resolve, reject) {
      var frame = document.createElement("iframe");
      frame.setAttribute("aria-hidden", "true");
      frame.tabIndex = -1;
      frame.style.cssText = "position:fixed;left:-10000px;top:0;width:1200px;height:400px;border:0;pointer-events:none;";
      frame.onload = function () {
        if (typeof frame.contentWindow.renderLatexPreview !== "function") {
          reject(new Error("Could not load the KaTeX preview frame."));
        } else resolve(frame.contentWindow);
      };
      frame.onerror = function () { reject(new Error("Could not load the KaTeX preview frame.")); };
      frame.src = "math-preview.html";
      document.body.appendChild(frame);
    });
  }
  return labelPreviewFramePromise;
}

function labelPreviewLine(line, mode) {
  if (!String(line || "").trim() || (mode !== "latex" && mode !== "typst")) return null;
  var expression = labelPreviewExpression(line, mode);
  if (!expression.trim()) return null;
  var key = mode + "\u0000" + expression;
  var entry = labelPreviewCache.get(key);
  if (entry) { entry.lastUsed = Date.now(); return entry; }
  if (labelPreviewCache.size >= 2048) {
    labelPreviewCache.forEach(function (item, itemKey) {
      if (labelPreviewCache.size >= 2048 && item.state !== "pending" && Date.now() - item.lastUsed > 30000) {
        labelPreviewCache.delete(itemKey);
      }
    });
  }
  if (labelPreviewCache.size >= 2048) {
    return { state: "unavailable", message: "Too many labels are being previewed at once." };
  }
  entry = { state: "pending", mode: mode, expression: expression, key: key, lastUsed: Date.now() };
  labelPreviewCache.set(key, entry);
  labelPreviewQueue.push(entry);
  if (!labelPreviewRunning) {
    labelPreviewRunning = true;
    setTimeout(labelPreviewProcessQueue, 100);
  }
  return entry;
}

function labelFallbackTypstFraction(expression) {
  return /^frac\(\s*(?:[A-Za-z]|[0-9]+|[α-ωΑ-Ω])\s*,\s*(?:[A-Za-z]|[0-9]+|[α-ωΑ-Ω])\s*,?\s*\)$/.test(expression);
}

function labelPreviewFractionFallback(entry, originalError) {
  if (entry.mode !== "typst" || originalError.labelSyntaxError ||
      !labelFallbackTypstFraction(entry.expression)) return Promise.reject(originalError);
  return Promise.resolve().then(function () { return TylaxConverter.load(); }).then(function () {
    var latex = TylaxConverter.typstToLatex(entry.expression);
    return labelPreviewFrame().then(function (frame) { return frame.renderLatexPreview(latex); });
  }).then(function (image) {
    return { image: image, scale: 2,
      warning: originalError.message + " Showing a KaTeX approximation; Typst syntax has not been verified." };
  }, function (fallbackError) {
    throw new Error(originalError.message + " Browser fraction preview failed: " + fallbackError.message);
  });
}

function labelPreviewProcessQueue() {
  var entry = labelPreviewQueue.shift();
  if (!entry) { labelPreviewRunning = false; return; }
  if (Date.now() - entry.lastUsed > 3000) {
    labelPreviewCache.delete(entry.key);
    setTimeout(labelPreviewProcessQueue, 0);
    return;
  }
  var work;
  if (entry.expression.length > 1024) {
    work = Promise.reject(new Error("Label preview is limited to 1024 characters."));
  } else if (entry.mode === "latex") {
    work = labelPreviewFrame().then(function (frame) {
      return frame.renderLatexPreview(entry.expression).then(function (image) {
        return { image: image, scale: 2 };
      });
    });
  } else if (labelPreviewTypstUnavailable) {
    work = Promise.reject(new Error(labelPreviewTypstUnavailable));
  } else {
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 15000);
    work = fetch("api/labels/typst", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: entry.expression }),
      signal: controller.signal,
    }).catch(function (error) {
      if (error.name === "TypeError") {
        labelPreviewTypstUnavailable = "Could not reach the local Typst preview service. Restart the server and reload.";
        throw new Error(labelPreviewTypstUnavailable);
      }
      throw error;
    }).then(function (response) {
      if (!response.ok) {
        var message = "Typst preview server returned HTTP " + response.status + ".";
        if (response.status === 404 || response.status === 405 || response.status === 501) {
          message = "Typst preview requires the local Python server (HTTP " + response.status + ").";
          labelPreviewTypstUnavailable = message;
        }
        throw new Error(message);
      }
      return response.json();
    }).then(function (result) {
      if (result.unavailable) {
        if (result.unavailable.indexOf("typst-py") >= 0) labelPreviewTypstUnavailable = result.unavailable;
        throw new Error(result.unavailable);
      }
      if (result.error) {
        var error = new Error(result.error);
        error.labelSyntaxError = true;
        throw error;
      }
      if (typeof result.svg !== "string") throw new Error("Typst preview returned no SVG.");
      return new Promise(function (resolve, reject) {
        var image = new Image();
        var url = URL.createObjectURL(new Blob([result.svg], { type: "image/svg+xml" }));
        image.onload = function () {
          URL.revokeObjectURL(url);
          if (image.width > 2048 || image.height > 512) {
            reject(new Error("The Typst label exceeds the preview dimensions (2048 × 512 pixels at the base size)."));
          } else resolve({ image: image, scale: 1 });
        };
        image.onerror = function () { URL.revokeObjectURL(url); reject(new Error("Could not load the compiled Typst SVG.")); };
        image.src = url;
      });
    }).finally(function () { clearTimeout(timeout); });
  }
  work.catch(function (error) {
    return labelPreviewFractionFallback(entry, error);
  }).then(function (result) {
    entry.state = result.warning ? "unavailable" : "ready";
    entry.image = result.image;
    entry.scale = result.scale;
    if (result.warning) entry.message = result.warning;
  }, function (error) {
    entry.state = error.labelSyntaxError || error.name === "ParseError" ? "invalid" : "unavailable";
    entry.message = error.message || String(error);
    if (entry.mode === "latex" && entry.state === "invalid") {
      entry.message = "KaTeX could not parse this math (the command may be valid LaTeX but unsupported by KaTeX): " + entry.message;
    }
  }).then(function () {
    setTimeout(labelPreviewProcessQueue, 0);
    if (typeof draw === "function" && typeof canvas !== "undefined" && canvas) draw();
  });
}

function labelCompilerCheck(text, mode, interpretLineBreaks) {
  if ((mode !== "latex" && mode !== "typst") || labelModeMismatch(text, mode)) return null;
  var lines = labelTextWithLineBreakEscapes(text, mode, interpretLineBreaks).split(/\r?\n/);
  var entries = lines.map(function (line) { return labelPreviewLine(line, mode); });
  var problem = entries.find(function (entry) { return entry && entry.state === "invalid"; });
  if (problem) return { state: "invalid", message: problem.message, entries: entries };
  problem = entries.find(function (entry) { return entry && entry.state === "unavailable"; });
  if (problem) return { state: "unavailable", message: problem.message, entries: entries };
  if (entries.some(function (entry) { return entry && entry.state === "pending"; })) {
    return { state: "pending", message: "Checking label with " + (mode === "typst" ? "Typst" : "KaTeX") + ".", entries: entries };
  }
  return { state: "ready", entries: entries };
}

function labelPreviewColoredImage(entry, color) {
  if (entry.color === color && entry.colored) return entry.colored;
  var image = entry.image;
  var colored = document.createElement("canvas");
  colored.width = image.width;
  colored.height = image.height;
  var ctx = colored.getContext("2d");
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, colored.width, colored.height);
  entry.color = color;
  entry.colored = colored;
  return colored;
}
