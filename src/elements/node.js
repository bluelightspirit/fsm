function Node(x, y) {
  this.x = x;
  this.y = y;
  this.mouseOffsetX = 0;
  this.mouseOffsetY = 0;
  this.isAcceptState = false;
  this.text = "";
  this.labelMode = typeof labelModeDefault === "string" ? labelModeDefault : "latex";
}

Node.prototype.setMouseStart = function (x, y) {
  this.mouseOffsetX = this.x - x;
  this.mouseOffsetY = this.y - y;
};

Node.prototype.setAnchorPoint = function (x, y) {
  this.x = x + this.mouseOffsetX;
  this.y = y + this.mouseOffsetY;
};

Node.prototype.draw = function (c) {
  var simulationIndex = typeof nodes !== "undefined" ? nodes.indexOf(this) : -1;
  if (simulationIndex >= 0 && typeof automataSimulationActiveStateIds !== "undefined" &&
    automataSimulationActiveStateIds.has(simulationIndex)) {
    var accent = "#2563eb";
    if (typeof getComputedStyle === "function" && typeof document !== "undefined") {
      accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || accent;
    }
    c.save();
    c.strokeStyle = accent;
    c.lineWidth = Math.max(2, c.lineWidth || 1);
    c.beginPath();
    c.arc(this.x, this.y, nodeRadius + 4, 0, 2 * Math.PI, false);
    c.stroke();
    c.restore();
  }

  // draw the circle
  c.beginPath();
  c.arc(this.x, this.y, nodeRadius, 0, 2 * Math.PI, false);
  c.stroke();

  // draw the text
  var label = typeof automataDisplayStateLabel === "function" ? automataDisplayStateLabel(this) : this.text;
  drawText(c, label, this.x, this.y, null, selectedObject == this, this.labelMode, this.interpretLineBreaks, this.text);

  // draw a double circle for an accept state
  if (this.isAcceptState) {
    c.beginPath();
    c.arc(this.x, this.y, nodeRadius - 6, 0, 2 * Math.PI, false);
    c.stroke();
  }
};

Node.prototype.closestPointOnCircle = function (x, y) {
  var dx = x - this.x;
  var dy = y - this.y;
  var scale = Math.sqrt(dx * dx + dy * dy);
  return {
    x: this.x + (dx * nodeRadius) / scale,
    y: this.y + (dy * nodeRadius) / scale,
  };
};

Node.prototype.containsPoint = function (x, y, extraTolerance) {
  var radius = nodeRadius + (extraTolerance || 0);
  return (
    (x - this.x) * (x - this.x) + (y - this.y) * (y - this.y) < radius * radius
  );
};
