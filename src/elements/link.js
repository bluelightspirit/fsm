function Link(a, b) {
  this.nodeA = a;
  this.nodeB = b;
  this.text = "";
  this.labelMode = typeof labelModeDefault === "string" ? labelModeDefault : "latex";
  this.lineAngleAdjust = 0; // value to add to textAngle when link is straight line
  this.labelDx = 0; // manual label offset (Alt+drag)
  this.labelDy = 0;

  // make anchor point relative to the locations of nodeA and nodeB
  this.parallelPart = 0.5; // percentage from nodeA to nodeB
  this.perpendicularPart = 0; // pixels from line between nodeA and nodeB
  this.curvePoints = null; // optional route handles for the whole link
}

function autoCurveBidirectionalLink(link, existingLinks, radius) {
  if (link.nodeA == null || link.nodeB == null || link.nodeA === link.nodeB) return;
  var reverse = existingLinks.filter(function (other) {
    return other.nodeA === link.nodeB && other.nodeB === link.nodeA;
  });
  if (!reverse.length) return;

  function hasCurve(arrow) {
    return !!arrow.perpendicularPart || (Array.isArray(arrow.curvePoints) && arrow.curvePoints.length > 0);
  }
  function curveDirection(arrow) {
    if (Array.isArray(arrow.curvePoints) && arrow.curvePoints.length) {
      var offsets = [];
      arrow.curvePoints.forEach(function (point) {
        if (typeof point.perpendicular === "number") offsets.push(point.perpendicular);
        else {
          if (point.c1 && typeof point.c1.perpendicular === "number") offsets.push(point.c1.perpendicular);
          if (point.c2 && typeof point.c2.perpendicular === "number") offsets.push(point.c2.perpendicular);
        }
      });
      var total = offsets.reduce(function (sum, offset) { return sum + offset; }, 0);
      if (total) return Math.sign(total);
      var first = offsets.find(function (offset) { return offset !== 0; });
      if (first) return Math.sign(first);
    }
    return Math.sign(arrow.perpendicularPart || 0);
  }
  var reference = reverse.find(hasCurve) || (hasCurve(link) ? link : null);
  var direction = reference ? curveDirection(reference) || 1 : 1;
  var offset = direction * Math.max(24, (Number(radius) || 30) * 1.2);
  if (!hasCurve(link)) link.perpendicularPart = offset;
  reverse.forEach(function (arrow) {
    if (!hasCurve(arrow)) arrow.perpendicularPart = offset;
  });
}

function linkPageIndex(x, y) {
  return typeof pageIndexForPosition === "function"
    ? pageIndexForPosition(x, y)
    : Math.max(0, Math.min(pageCount - 1, Math.floor(y / pageHeightPx())));
}

function linkCanvasWidth() {
  return typeof canvasWidthPx === "function" ? canvasWidthPx() : pageWidthPx();
}

function linkCanvasHeight() {
  return typeof canvasHeightPx === "function" ? canvasHeightPx() : pageHeightPx() * pageCount;
}

Link.prototype._curvePageBreaks = function (start, end) {
  var horizontal = typeof pagesLayOutHorizontally === "function" && pagesLayOutHorizontally();
  var dimension = horizontal
    ? (typeof pageWidthPx === "function" ? pageWidthPx() : 816)
    : (typeof pageHeightPx === "function" ? pageHeightPx() : 1056);
  var startPosition = horizontal ? start.x : start.y;
  var endPosition = horizontal ? end.x : end.y;
  var lo = Math.min(startPosition, endPosition), hi = Math.max(startPosition, endPosition);
  var breaks = [0, 1];
  if (Math.abs(endPosition - startPosition) > 1e-6) {
    for (var position = (Math.floor(lo / dimension) + 1) * dimension; position < hi - 1e-6; position += dimension) {
      var t = (position - startPosition) / (endPosition - startPosition);
      if (t > 1e-6 && t < 1 - 1e-6) breaks.push(t);
    }
  }
  breaks.sort(function (a, b) { return a - b; });
  return breaks;
};

Link.prototype._linkCenters = function () {
  var horizontal = typeof pagesLayOutHorizontally === "function" && pagesLayOutHorizontally();
  var pageW = pageWidthPx(), pageH = pageHeightPx();
  var reach = Math.max(nodeRadius, styleStateFontSize * 0.75) + 2;
  function candidates(node) {
    var out = [];
    function addAt(x, y) {
      var page = linkPageIndex(x, y);
      var margins = typeof marginsForPage === "function" ? marginsForPage(page) : pageMargins;
      var positionedNode = { x: x, y: y, text: node.text, labelMode: node.labelMode };
      var centers = typeof nodeColumnCenters === "function" ? nodeColumnCenters(positionedNode, page, margins) : [x];
      centers.forEach(function (centerX) { out.push({ x: centerX, y: y }); });
    }
    addAt(node.x, node.y);
    if (horizontal) {
      for (var hp = 0; hp + 1 < pageCount; hp++) {
        var priorMargins = marginsForPage(hp), nextMargins = marginsForPage(hp + 1);
        var nextLeft = (hp + 1) * pageW + nextMargins.left * PX_PER_INCH;
        var priorRight = (hp + 1) * pageW - priorMargins.right * PX_PER_INCH;
        var gap = (priorMargins.right + nextMargins.left) * PX_PER_INCH;
        if (Math.abs(node.x - nextLeft) <= reach) addAt(node.x - gap, node.y);
        if (Math.abs(node.x - priorRight) <= reach) addAt(node.x + gap, node.y);
      }
    } else {
      var gap = (pageMargins.top + pageMargins.bottom) * PX_PER_INCH;
      for (var p = 0; p + 1 < pageCount; p++) {
        var nextTop = (p + 1) * pageH + pageMargins.top * PX_PER_INCH;
        var priorBottom = (p + 1) * pageH - pageMargins.bottom * PX_PER_INCH;
        if (Math.abs(node.y - nextTop) <= reach) addAt(node.x, node.y - gap);
        if (Math.abs(node.y - priorBottom) <= reach) addAt(node.x, node.y + gap);
      }
    }
    return out;
  }
  function choose(node, high, toward) {
    var list = candidates(node), best = list[0];
    for (var i = 1; i < list.length; i++) {
      var position = horizontal ? list[i].x : list[i].y;
      var bestPosition = horizontal ? best.x : best.y;
      if (high ? position > bestPosition : position < bestPosition) best = list[i];
      else if (position === bestPosition) {
        if (!horizontal && toward.x > node.x && list[i].x > best.x) best = list[i];
        else if (!horizontal && toward.x < node.x && list[i].x < best.x) best = list[i];
        else if (!horizontal && toward.x === node.x && Math.abs(list[i].x - node.x) < Math.abs(best.x - node.x)) best = list[i];
        else if (horizontal && toward.y > node.y && list[i].y > best.y) best = list[i];
        else if (horizontal && toward.y < node.y && list[i].y < best.y) best = list[i];
      }
    }
    return best;
  }
  // When either state straddles a page seam, route from the fragment on the
  // source side toward the fragment on the destination side. This lets the
  // curve continue across the printable-area gap instead of ending in it.
  var forward = horizontal ? this.nodeB.x >= this.nodeA.x : this.nodeB.y >= this.nodeA.y;
  var a = choose(this.nodeA, !forward, this.nodeB), b = choose(this.nodeB, forward, this.nodeA);
  return { a: a, b: b };
};

Link.prototype._visibleCirclePoint = function (node, center, toward, inset, preferredPage) {
  var radius = nodeRadius;
  if (!constrainToMargins || typeof pageHeightPx !== "function" || typeof pageWidthPx !== "function") {
    var vx = toward.x - center.x, vy = toward.y - center.y;
    var vl = Math.sqrt(vx * vx + vy * vy) || 1;
    return { x: center.x + vx / vl * radius, y: center.y + vy / vl * radius };
  }
  var horizontal = typeof pagesLayOutHorizontally === "function" && pagesLayOutHorizontally();
  var pageW = pageWidthPx(), pageH = pageHeightPx();
  var pad = Math.max(0, inset || 0) + Math.max(1, styleLineWidth || 1);
  var reach = Math.max(radius, styleStateFontSize * 0.75) + 2;
  var circleCenters = [];
  function addCircleCenters(x, y) {
    var page = linkPageIndex(x, y);
    var margins = typeof marginsForPage === "function" ? marginsForPage(page) : pageMargins;
    var positionedNode = { x: x, y: y, text: node.text, labelMode: node.labelMode };
    var centers = typeof nodeColumnCenters === "function" ? nodeColumnCenters(positionedNode, page, margins) : [x];
    centers.forEach(function (centerX) { circleCenters.push({ x: centerX, y: y }); });
  }
  addCircleCenters(node.x, node.y);
  if (horizontal) {
    for (var hp = 0; hp + 1 < pageCount; hp++) {
      var priorMargins = marginsForPage(hp), nextMargins = marginsForPage(hp + 1);
      var nextLeft = (hp + 1) * pageW + nextMargins.left * PX_PER_INCH;
      var priorRight = (hp + 1) * pageW - priorMargins.right * PX_PER_INCH;
      var gap = (priorMargins.right + nextMargins.left) * PX_PER_INCH;
      if (Math.abs(node.x - nextLeft) <= reach) addCircleCenters(node.x - gap, node.y);
      if (Math.abs(node.x - priorRight) <= reach) addCircleCenters(node.x + gap, node.y);
    }
  } else {
    var gap = (pageMargins.top + pageMargins.bottom) * PX_PER_INCH;
    for (var p = 0; p + 1 < pageCount; p++) {
      var nextTop = (p + 1) * pageH + pageMargins.top * PX_PER_INCH;
      var priorBottom = (p + 1) * pageH - pageMargins.bottom * PX_PER_INCH;
      if (Math.abs(node.y - nextTop) <= reach) addCircleCenters(node.x, node.y - gap);
      if (Math.abs(node.y - priorBottom) <= reach) addCircleCenters(node.x, node.y + gap);
    }
  }
  preferredPage = preferredPage == null
    ? linkPageIndex(node.x, node.y)
    : Math.max(0, Math.min(pageCount - 1, preferredPage));
  var best = null, bestScore = Infinity;
  // Check every rendered fragment of a split state, preferring the fragment
  // at the state's actual page position. That lets an arrow from page 2 attach
  // to the visible page 1 arc instead of being stuck on its duplicate.
  circleCenters.forEach(function (circleCenter) {
    var page = linkPageIndex(circleCenter.x, circleCenter.y);
    var origin = typeof pageOrigin === "function" ? pageOrigin(page) : { x: 0, y: page * pageH };
    var margins = typeof marginsForPage === "function" ? marginsForPage(page) : pageMargins;
    var left = origin.x + margins.left * PX_PER_INCH + pad;
    var right = origin.x + pageW - margins.right * PX_PER_INCH - pad;
    var top = origin.y + margins.top * PX_PER_INCH + pad;
    var bottom = origin.y + pageH - margins.bottom * PX_PER_INCH - pad;
    var columns = typeof printableColumnRects === "function"
      ? printableColumnRects(page, margins)
      : [];
    var column = null;
    if (columns.length === 2) {
      column = columns[0];
      if (Math.abs(columns[1].x + columns[1].width / 2 - circleCenter.x) <
          Math.abs(columns[0].x + columns[0].width / 2 - circleCenter.x)) column = columns[1];
    }
    var targetAngle = Math.atan2(toward.y - circleCenter.y, toward.x - circleCenter.x);
    for (var i = 0; i < 720; i++) {
      var angle = Math.PI * 2 * i / 720;
      var x = circleCenter.x + Math.cos(angle) * radius, y = circleCenter.y + Math.sin(angle) * radius;
      if (x < left || x > right || y < top || y > bottom) continue;
      if (column && (x < column.x + pad || x > column.x + column.width - pad)) continue;
      var delta = Math.atan2(Math.sin(angle - targetAngle), Math.cos(angle - targetAngle));
      var centerDistance = Math.hypot(circleCenter.x - center.x, circleCenter.y - center.y);
      var score = Math.abs(page - preferredPage) * 100 + centerDistance + delta * delta;
      if (score < bestScore) { bestScore = score; best = { x: x, y: y }; }
    }
  });
  if (best) return best;
  var dx = toward.x - center.x, dy = toward.y - center.y, length = Math.sqrt(dx * dx + dy * dy) || 1;
  return { x: center.x + dx / length * radius, y: center.y + dy / length * radius };
};

Link.prototype._ensureCurvePoints = function (count, pageBreaks) {
  var centers = this._linkCenters();
  var dx = centers.b.x - centers.a.x, dy = centers.b.y - centers.a.y;
  var length = Math.sqrt(dx * dx + dy * dy) || 1;
  // Convert saved per-page cubic handles to three whole-link handles. This
  // keeps imported older links editable while dropping the page-count-based UI.
  if (Array.isArray(this.curvePoints) && this.curvePoints.length && typeof this.curvePoints[0].t !== "number") {
    var oldBreaks = pageBreaks || this._curvePageBreaks(centers.a, centers.b);
    var oldHandles = [];
    this.curvePoints.forEach(function (seg, i) {
      if (!seg || !seg.c1 || !seg.c2) return;
      [seg.c1, seg.c2].forEach(function (point) {
        var t0 = oldBreaks[i], t1 = oldBreaks[i + 1];
        var px = centers.a.x + dx * (t0 + (t1 - t0) * point.parallel) - (dy / length) * point.perpendicular;
        var py = centers.a.y + dy * (t0 + (t1 - t0) * point.parallel) + (dx / length) * point.perpendicular;
        var t = ((px - centers.a.x) * dx + (py - centers.a.y) * dy) / (length * length);
        var perp = (dx * (py - centers.a.y) - dy * (px - centers.a.x)) / length;
        oldHandles.push({ t: t, perpendicular: perp });
      });
    });
    oldHandles.sort(function (a, b) { return a.t - b.t; });
    this.curvePoints = [0.25, 0.5, 0.75].map(function (target) {
      if (!oldHandles.length) return { t: target, perpendicular: 0 };
      var best = oldHandles[0];
      oldHandles.forEach(function (point) { if (Math.abs(point.t - target) < Math.abs(best.t - target)) best = point; });
      return { t: target, perpendicular: best.perpendicular };
    });
  }
  if (!Array.isArray(this.curvePoints)) this.curvePoints = [];
  if (!this.curvePoints.length) {
    var base = this.perpendicularPart || 0;
    this.curvePoints = [0.25, 0.5, 0.75].map(function (t) { return { t: t, perpendicular: base * (1 - Math.abs(2 * t - 1)) }; });
  }
};

Link.prototype.getCurveHandles = function () {
  if (!this.perpendicularPart && !this.curvePoints) return [];
  var centers = this._linkCenters();
  this._ensureCurvePoints();
  var dx = centers.b.x - centers.a.x, dy = centers.b.y - centers.a.y;
  var length = Math.sqrt(dx * dx + dy * dy) || 1;
  return this.curvePoints.map(function (point, i) {
    return {
      x: centers.a.x + dx * point.t - (dy / length) * point.perpendicular,
      y: centers.a.y + dy * point.t + (dx / length) * point.perpendicular,
      segment: i,
    };
  });
};

Link.prototype.addCurveHandle = function (x, y) {
  var centers = this._linkCenters();
  var dx = centers.b.x - centers.a.x, dy = centers.b.y - centers.a.y;
  var length2 = dx * dx + dy * dy || 1;
  var t = Math.max(0, Math.min(1, ((x - centers.a.x) * dx + (y - centers.a.y) * dy) / length2));
  var perpendicular = (dx * (y - centers.a.y) - dy * (x - centers.a.x)) / Math.sqrt(length2);
  var point = { t: t, perpendicular: perpendicular };

  if (this.curvePoints || this.perpendicularPart) this._ensureCurvePoints();
  var handles = this.getCurveHandles();
  if (handles.some(function (handle) {
    return Math.hypot(handle.x - x, handle.y - y) <= 12;
  })) return -1;

  if (!this.curvePoints) {
    this.curvePoints = [point];
    return 0;
  }
  var index = 0;
  while (index < this.curvePoints.length && this.curvePoints[index].t <= t) index++;
  this.curvePoints.splice(index, 0, point);
  return index;
};

Link.prototype.removeCurveHandle = function (handleIndex) {
  if (!Array.isArray(this.curvePoints) || handleIndex < 0 || handleIndex >= this.curvePoints.length) return false;
  this.curvePoints.splice(handleIndex, 1);
  if (!this.curvePoints.length) {
    this.curvePoints = null;
    this.perpendicularPart = 0;
  }
  return true;
};

Link.prototype.moveCurveHandle = function (handleIndex, x, y) {
  var handles = this.getCurveHandles();
  var handle = handles[handleIndex];
  if (!handle) return;
  var centers = this._linkCenters();
  var dx = centers.b.x - centers.a.x, dy = centers.b.y - centers.a.y;
  var length2 = dx * dx + dy * dy || 1;
  if (typeof pageHeightPx === "function") {
    x = Math.max(2, Math.min(linkCanvasWidth() - 2, x));
    y = Math.max(2, Math.min(linkCanvasHeight() - 2, y));
  }
  var parallel = ((x - centers.a.x) * dx + (y - centers.a.y) * dy) / length2;
  var perpendicular = (dx * (y - centers.a.y) - dy * (x - centers.a.x)) / Math.sqrt(length2);
  var spec = this.curvePoints[handle.segment];
  spec.t = Math.max(-0.5, Math.min(1.5, parallel));
  var routeLimit = Math.max(pageWidthPx(), pageHeightPx());
  spec.perpendicular = Math.max(-routeLimit, Math.min(routeLimit, perpendicular));
  this.perpendicularPart = Math.abs(spec.perpendicular) > 0.5 ? this.perpendicularPart || 1 : this.perpendicularPart;
};

Link.prototype.getAnchorPoint = function () {
  var dx = this.nodeB.x - this.nodeA.x;
  var dy = this.nodeB.y - this.nodeA.y;
  var scale = Math.sqrt(dx * dx + dy * dy);
  if (scale < 1e-6) return { x: this.nodeA.x, y: this.nodeA.y };
  var x =
    this.nodeA.x +
    dx * this.parallelPart -
    (dy * this.perpendicularPart) / scale;
  var y =
    this.nodeA.y +
    dy * this.parallelPart +
    (dx * this.perpendicularPart) / scale;
  var padding = Math.max(2, styleLineWidth || 1);
  var maxX = typeof pageWidthPx === "function" ? linkCanvasWidth() - padding : Infinity;
  var maxY = typeof pageHeightPx === "function" && typeof pageCount !== "undefined"
    ? linkCanvasHeight() - padding
    : Infinity;
  return {
    x: Math.max(padding, Math.min(maxX, x)),
    y: Math.max(padding, Math.min(maxY, y)),
  };
};

Link.prototype.setAnchorPoint = function (x, y) {
  var previousPerpendicular = this.perpendicularPart;
  var dx = this.nodeB.x - this.nodeA.x;
  var dy = this.nodeB.y - this.nodeA.y;
  var scale = Math.sqrt(dx * dx + dy * dy);
  if (scale < 1e-6) return;
  if (typeof pageWidthPx === "function" && typeof pageHeightPx === "function") {
    x = Math.max(2, Math.min(linkCanvasWidth() - 2, x));
    y = Math.max(2, Math.min(linkCanvasHeight() - 2, y));
  }
  this.parallelPart =
    (dx * (x - this.nodeA.x) + dy * (y - this.nodeA.y)) / (scale * scale);
  this.perpendicularPart =
    (dx * (y - this.nodeA.y) - dy * (x - this.nodeA.x)) / scale;
  // Dragging the curve itself moves every page segment with the legacy anchor.
  // Keep the whole-link handles moving with the legacy curve anchor.
  if (Array.isArray(this.curvePoints) && this.curvePoints.length) {
    var delta = this.perpendicularPart - previousPerpendicular;
    this.curvePoints.forEach(function (point) { if (point && typeof point.perpendicular === "number") point.perpendicular += delta; });
  }
  // snap to a straight line
  if (
    this.parallelPart > 0 &&
    this.parallelPart < 1 &&
    Math.abs(this.perpendicularPart) < snapToPadding
  ) {
    this.lineAngleAdjust = (this.perpendicularPart < 0) * Math.PI;
    this.perpendicularPart = 0;
  }
};

Link.prototype.getEndPointsAndCircle = function () {
  if (this.perpendicularPart == 0 && !this.curvePoints) {
    var centers = this._linkCenters();
    var sourcePage = linkPageIndex(centers.a.x, centers.a.y);
    var targetPage = linkPageIndex(centers.b.x, centers.b.y);
    var start = this._visibleCirclePoint(this.nodeA, centers.a, centers.b, 0, sourcePage);
    var end = this._visibleCirclePoint(this.nodeB, centers.b, centers.a, styleArrowSize || 0, targetPage);
    return {
      hasCircle: false,
      startX: start.x,
      startY: start.y,
      endX: end.x,
      endY: end.y,
    };
  }
  var anchor = this.getAnchorPoint();
  // A quadratic curve uses the dragged anchor as its control point. Unlike a
  // circumcircle through the anchor, the curve stays inside the convex hull
  // of its endpoints and control point, so it cannot balloon off the paper.
  var centers = this._linkCenters();
  var a = centers.a, b = centers.b;
  var handles = this.getCurveHandles();
  var first = handles[0] || anchor, last = handles[handles.length - 1] || anchor;
  var ax = first.x - a.x, ay = first.y - a.y;
  var bx = b.x - last.x, by = b.y - last.y;
  var al = Math.sqrt(ax * ax + ay * ay), bl = Math.sqrt(bx * bx + by * by);
  if (al < 1e-6) { ax = b.x - a.x; ay = b.y - a.y; al = Math.sqrt(ax * ax + ay * ay) || 1; }
  if (bl < 1e-6) { bx = b.x - a.x; by = b.y - a.y; bl = Math.sqrt(bx * bx + by * by) || 1; }
  var sourcePage = linkPageIndex(a.x, a.y);
  var start = this._visibleCirclePoint(this.nodeA, a, { x: a.x + ax, y: a.y + ay }, 0, sourcePage);
  // The final route handle selects which visible copy of a split destination
  // receives the arrowhead. Dragging that handle across a page break switches
  // between the page fragments instead of locking the tip to the source page.
  var targetPage = linkPageIndex(last.x, last.y);
  var end = this._visibleCirclePoint(this.nodeB, b, { x: b.x - bx, y: b.y - by }, styleArrowSize || 0, targetPage);
  var startX = start.x, startY = start.y;
  var endX = end.x, endY = end.y;
  // The three route handles shape one continuous curve. Page clipping cuts
  // that curve at printable boundaries, so the number of pages never adds dots.
  this._ensureCurvePoints();
  handles = this.getCurveHandles();
  var route = [{ x: startX, y: startY }].concat(handles, [{ x: endX, y: endY }]);
  var segments = [];
  for (var si = 0; si < route.length - 1; si++) {
    var previous = route[Math.max(0, si - 1)], current = route[si];
    var next = route[si + 1], following = route[Math.min(route.length - 1, si + 2)];
    segments.push({
      startX: current.x, startY: current.y,
      endX: next.x, endY: next.y,
      control1X: current.x + (next.x - previous.x) / 6,
      control1Y: current.y + (next.y - previous.y) / 6,
      control2X: next.x - (following.x - current.x) / 6,
      control2Y: next.y - (following.y - current.y) / 6,
    });
  }
  return {
    hasCircle: false,
    hasCurve: true,
    startX: startX,
    startY: startY,
    endX: endX,
    endY: endY,
    controlX: anchor.x,
    controlY: anchor.y,
    segments: segments,
  };
};

Link.prototype.draw = function (c) {
  var label = typeof automataDisplayTransitionLabel === "function" ? automataDisplayTransitionLabel(this) : this.text;
  var stuff = this.getEndPointsAndCircle();
  // draw arc
  c.beginPath();
  if (stuff.hasCircle) {
    c.arc(
      stuff.circleX,
      stuff.circleY,
      stuff.circleRadius,
      stuff.startAngle,
      stuff.endAngle,
      stuff.isReversed,
    );
  } else if (stuff.hasCurve) {
    c.moveTo(stuff.startX, stuff.startY);
    for (var si = 0; si < stuff.segments.length; si++) {
      var segment = stuff.segments[si];
      c.bezierCurveTo(segment.control1X, segment.control1Y, segment.control2X, segment.control2Y, segment.endX, segment.endY);
    }
  } else {
    c.moveTo(stuff.startX, stuff.startY);
    c.lineTo(stuff.endX, stuff.endY);
  }
  c.stroke();
  // draw the head of the arrow
  if (stuff.hasCurve) {
    var finalSegment = stuff.segments[stuff.segments.length - 1];
    var tangentX = stuff.endX - finalSegment.control2X;
    var tangentY = stuff.endY - finalSegment.control2Y;
    drawArrow(c, stuff.endX, stuff.endY, Math.atan2(tangentY, tangentX));
  } else if (stuff.hasCircle) {
    drawArrow(
      c,
      stuff.endX,
      stuff.endY,
      stuff.endAngle - stuff.reverseScale * (Math.PI / 2),
    );
  } else {
    drawArrow(
      c,
      stuff.endX,
      stuff.endY,
      Math.atan2(stuff.endY - stuff.startY, stuff.endX - stuff.startX),
    );
  }
  // draw the text
  if (stuff.hasCurve) {
    var middle = stuff.segments[Math.floor(stuff.segments.length / 2)];
    var textX = (middle.startX + 3 * middle.control1X + 3 * middle.control2X + middle.endX) / 8;
    var textY = (middle.startY + 3 * middle.control1Y + 3 * middle.control2Y + middle.endY) / 8;
    var textAngle = Math.atan2(stuff.endY - stuff.startY, stuff.endX - stuff.startX);
    drawText(c, label, textX + this.labelDx, textY + this.labelDy, textAngle, selectedObject == this, this.labelMode, this.interpretLineBreaks, this.text);
  } else if (stuff.hasCircle) {
    var startAngle = stuff.startAngle;
    var endAngle = stuff.endAngle;
    if (endAngle < startAngle) {
      endAngle += Math.PI * 2;
    }
    var textAngle = (startAngle + endAngle) / 2 + stuff.isReversed * Math.PI;
    var textX = stuff.circleX + stuff.circleRadius * Math.cos(textAngle);
    var textY = stuff.circleY + stuff.circleRadius * Math.sin(textAngle);
    drawText(
      c,
      label,
      textX + this.labelDx,
      textY + this.labelDy,
      textAngle,
      selectedObject == this,
      this.labelMode,
      this.interpretLineBreaks,
      this.text,
    );
  } else {
    var textX = (stuff.startX + stuff.endX) / 2;
    var textY = (stuff.startY + stuff.endY) / 2;
    var textAngle = Math.atan2(
      stuff.endX - stuff.startX,
      stuff.startY - stuff.endY,
    );
    drawText(
      c,
      label,
      textX + this.labelDx,
      textY + this.labelDy,
      textAngle + this.lineAngleAdjust,
      selectedObject == this,
      this.labelMode,
      this.interpretLineBreaks,
      this.text,
    );
  }
  if (stuff.hasCurve && (c.canvas !== canvas ? includeCurveHandlesInExports : false)) this.drawCurveHandles(c);
};

Link.prototype.drawCurveHandles = function (c) {
  var handles = this.getCurveHandles();
  c.save(); c.fillStyle = "white"; c.strokeStyle = "black"; c.lineWidth = 2;
  for (var i = 0; i < handles.length; i++) {
    if (typeof c.drawCurveHandle === "function") c.drawCurveHandle(handles[i].x, handles[i].y, 6);
    else { c.beginPath(); c.arc(handles[i].x, handles[i].y, 6, 0, Math.PI * 2); c.fill(); c.stroke(); }
  }
  c.restore();
};

Link.prototype.containsPoint = function (x, y, extraTolerance) {
  var tolerance = hitTargetPadding + (extraTolerance || 0);
  var stuff = this.getEndPointsAndCircle();
  if (stuff.hasCircle) {
    var dx = x - stuff.circleX;
    var dy = y - stuff.circleY;
    var distance = Math.sqrt(dx * dx + dy * dy) - stuff.circleRadius;
    if (Math.abs(distance) < tolerance) {
      var angle = Math.atan2(dy, dx);
      var startAngle = stuff.startAngle;
      var endAngle = stuff.endAngle;
      if (stuff.isReversed) {
        var temp = startAngle;
        startAngle = endAngle;
        endAngle = temp;
      }
      if (endAngle < startAngle) {
        endAngle += Math.PI * 2;
      }
      if (angle < startAngle) {
        angle += Math.PI * 2;
      } else if (angle > endAngle) {
        angle -= Math.PI * 2;
      }
      return angle > startAngle && angle < endAngle;
    }
  } else if (stuff.hasCurve) {
    for (var si = 0; si < stuff.segments.length; si++) {
      var seg = stuff.segments[si], previous = { x: seg.startX, y: seg.startY };
      for (var i = 1; i <= 24; i++) {
        var t = i / 24, u = 1 - t;
        var current = {
          x: u * u * u * seg.startX + 3 * u * u * t * seg.control1X + 3 * u * t * t * seg.control2X + t * t * t * seg.endX,
          y: u * u * u * seg.startY + 3 * u * u * t * seg.control1Y + 3 * u * t * t * seg.control2Y + t * t * t * seg.endY,
        };
        var dx = current.x - previous.x, dy = current.y - previous.y;
        var length2 = dx * dx + dy * dy;
        var percent = length2 ? Math.max(0, Math.min(1, ((x - previous.x) * dx + (y - previous.y) * dy) / length2)) : 0;
        var distanceX = x - (previous.x + percent * dx), distanceY = y - (previous.y + percent * dy);
        if (Math.sqrt(distanceX * distanceX + distanceY * distanceY) < tolerance) return true;
        previous = current;
      }
    }
  } else {
    var dx = stuff.endX - stuff.startX;
    var dy = stuff.endY - stuff.startY;
    var length = Math.sqrt(dx * dx + dy * dy);
    var percent =
      (dx * (x - stuff.startX) + dy * (y - stuff.startY)) / (length * length);
    var distance = (dx * (y - stuff.startY) - dy * (x - stuff.startX)) / length;
    return percent > 0 && percent < 1 && Math.abs(distance) < tolerance;
  }
  return false;
};

Link.prototype.getCurveHandleAt = function (x, y) {
  if (!showCurveHandles || this !== selectedObject || (!this.perpendicularPart && !this.curvePoints)) return -1;
  var handles = this.getCurveHandles();
  for (var i = handles.length - 1; i >= 0; i--) {
    var dx = handles[i].x - x, dy = handles[i].y - y;
    if (dx * dx + dy * dy <= 12 * 12) return i;
  }
  return -1;
};
