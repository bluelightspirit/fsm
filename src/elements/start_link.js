function StartLink(node, start) {
  this.node = node;
  this.deltaX = 0;
  this.deltaY = 0;
  this.text = "";
  this.labelMode = typeof labelModeDefault === "string" ? labelModeDefault : "latex";
  this.labelDx = 0;
  this.labelDy = 0;

  if (start) {
    this.setAnchorPoint(start.x, start.y);
  }
}

StartLink.prototype.setAnchorPoint = function (x, y) {
  this.deltaX = x - this.node.x;
  this.deltaY = y - this.node.y;

  if (Math.abs(this.deltaX) < snapToPadding) {
    this.deltaX = 0;
  }

  if (Math.abs(this.deltaY) < snapToPadding) {
    this.deltaY = 0;
  }
};

StartLink.prototype.getEndPoints = function () {
  // Imported/generated start arrows may omit their anchor offset. A zero
  // vector also makes closestPointOnCircle divide by zero, so give those
  // arrows a visible default entry from above the state.
  if (!isFinite(this.deltaX)) this.deltaX = 0;
  if (!isFinite(this.deltaY)) this.deltaY = 0;
  if (Math.sqrt(this.deltaX * this.deltaX + this.deltaY * this.deltaY) < 1e-6) {
    this.deltaX = 0;
    this.deltaY = -Math.max(50, nodeRadius * 2);
  }
  var startX = this.node.x + this.deltaX;
  var startY = this.node.y + this.deltaY;
  var end = this.node.closestPointOnCircle(startX, startY);
  return {
    startX: startX,
    startY: startY,
    endX: end.x,
    endY: end.y,
  };
};

StartLink.prototype.draw = function (c) {
  var stuff = this.getEndPoints();

  // draw the line
  c.beginPath();
  c.moveTo(stuff.startX, stuff.startY);
  c.lineTo(stuff.endX, stuff.endY);
  c.stroke();

  // draw the text at the end without the arrow
  var textAngle = Math.atan2(
    stuff.startY - stuff.endY,
    stuff.startX - stuff.endX,
  );
  drawText(
    c,
    this.text,
    stuff.startX + this.labelDx,
    stuff.startY + this.labelDy,
    textAngle,
    selectedObject == this,
    this.labelMode,
    this.interpretLineBreaks,
  );

  // draw the head of the arrow
  drawArrow(c, stuff.endX, stuff.endY, Math.atan2(-this.deltaY, -this.deltaX));
};

StartLink.prototype.containsPoint = function (x, y, extraTolerance) {
  var stuff = this.getEndPoints();
  var dx = stuff.endX - stuff.startX;
  var dy = stuff.endY - stuff.startY;
  var length = Math.sqrt(dx * dx + dy * dy);
  var percent =
    (dx * (x - stuff.startX) + dy * (y - stuff.startY)) / (length * length);
  var distance = (dx * (y - stuff.startY) - dy * (x - stuff.startX)) / length;
  return percent > 0 && percent < 1 && Math.abs(distance) < hitTargetPadding + (extraTolerance || 0);
};
