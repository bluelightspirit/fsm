"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const context = { labelModeDefault: "latex" };
vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, "../src/elements/link.js"), "utf8"),
  context,
  { filename: "src/elements/link.js" },
);

test("new opposite arrows curve apart while unrelated arrows remain unchanged", () => {
  const a = { x: 100, y: 100 }, b = { x: 300, y: 100 }, c = { x: 400, y: 200 };
  const forward = new context.Link(a, b), reverse = new context.Link(b, a), unrelated = new context.Link(b, c);
  context.autoCurveBidirectionalLink(forward, [unrelated], 30);
  assert.equal(forward.perpendicularPart, 0);
  context.autoCurveBidirectionalLink(reverse, [forward, unrelated], 30);
  assert.equal(forward.perpendicularPart, 36);
  assert.equal(reverse.perpendicularPart, 36);
  assert.equal(unrelated.perpendicularPart, 0);
  forward._linkCenters = () => ({ a, b });
  reverse._linkCenters = () => ({ a: b, b: a });
  assert.ok(forward.getCurveHandles()[1].y > 100);
  assert.ok(reverse.getCurveHandles()[1].y < 100);
});

test("automatic curves preserve manual routes and use the opposite side", () => {
  const a = {}, b = {};
  const forward = new context.Link(a, b), reverse = new context.Link(b, a);
  forward.curvePoints = [{ t: 0.5, perpendicular: -60 }];
  const manual = forward.curvePoints;
  context.autoCurveBidirectionalLink(reverse, [forward], 30);
  assert.equal(forward.curvePoints, manual);
  assert.equal(forward.curvePoints[0].perpendicular, -60);
  assert.equal(forward.perpendicularPart, 0);
  assert.equal(reverse.perpendicularPart, -36);

  const straight = { nodeA: 0, nodeB: 1, perpendicularPart: 0, curvePoints: null };
  const routed = { nodeA: 1, nodeB: 0, perpendicularPart: -75, curvePoints: null };
  context.autoCurveBidirectionalLink(routed, [straight], 30);
  assert.equal(routed.perpendicularPart, -75);
  assert.equal(straight.perpendicularPart, -36);
});

test("shift-click and shift-drag create arrows with other arrow types present", () => {
  class Node {
    constructor(x) { this.x = x; this.y = 0; }
  }
  class SelfLink { setAnchorPoint() {} }
  class StartLink {}
  const canvas = {};
  const c = {
    document: { getElementById: () => canvas },
    Workspace: { init() {} },
    History: { reset() {} },
    snapshotJSON: () => "{}",
    restoreBackup() {},
    Node, SelfLink, StartLink,
  };
  c.window = c;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src/elements/link.js"), "utf8"), c);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src/main/fsm.js"), "utf8"), c);
  c.draw = () => {};
  c.flushHistory = () => {};
  c.commitHistory = () => {};
  c.resetCaret = () => {};
  c.releaseCanvasControlFocus = () => {};
  c.crossBrowserRelativeMousePos = (event) => ({ x: event.x, y: 0 });
  c.captionHitAtPoint = () => null;
  c.constrainToMargins = () => {};
  c.updateCanvasCursor = () => {};
  c.showCurveHandles = true;
  c.window.onload();

  const a = new Node(100), b = new Node(300);
  c.nodes.push(a, b);
  const forward = new c.Link(a, b);
  c.links.push(forward, new StartLink());
  c.selectObject = (x) => x === a.x || x === a.x + 20 ? a : x === b.x ? b : null;
  canvas.onmousedown({ x: b.x, shiftKey: true });
  canvas.onmouseup({ x: b.x });
  assert.equal(c.links.length, 2);
  canvas.onmousedown({ x: a.x });
  assert.equal(c.links.length, 3);
  assert.equal(c.links[2].nodeA, b);
  assert.equal(c.links[2].nodeB, a);
  assert.equal(forward.perpendicularPart, 36);
  assert.equal(c.links[2].perpendicularPart, 36);
  c.selectedObject = null;
  assert.doesNotThrow(() => canvas.onmousedown({ x: 500 }));
  canvas.onmouseup({ x: 500 });
  canvas.onmousedown({ x: a.x, shiftKey: true });
  canvas.onmousemove({ x: a.x + 20 });
  canvas.onmouseup({ x: a.x });
  assert.ok(c.links[3] instanceof SelfLink);
});

test("transition routes support adding and removing any number of handles", () => {
  const link = new context.Link({}, {});
  link._linkCenters = () => ({ a: { x: 100, y: 100 }, b: { x: 300, y: 100 } });

  assert.equal(link.addCurveHandle(200, 120), 0);
  assert.equal(link.curvePoints.length, 1);
  assert.equal(link.curvePoints[0].t, 0.5);
  assert.equal(link.curvePoints[0].perpendicular, 20);
  assert.equal(link.addCurveHandle(200, 120), -1);

  assert.equal(link.addCurveHandle(250, 150), 1);
  assert.equal(link.curvePoints.length, 2);
  assert.equal(link.curvePoints[1].t, 0.75);

  assert.equal(link.removeCurveHandle(0), true);
  assert.equal(link.curvePoints.length, 1);
  assert.equal(link.removeCurveHandle(0), true);
  assert.equal(link.curvePoints, null);
  assert.equal(link.perpendicularPart, 0);
  assert.equal(link.removeCurveHandle(0), false);
});

test("presentation page breaks split routes left-to-right and select seam fragments", () => {
  context.pagesLayOutHorizontally = () => true;
  context.pageWidthPx = () => 1000;
  context.pageHeightPx = () => 750;
  context.pageCount = 2;
  context.pageMargins = { left: 20, right: 20, top: 10, bottom: 10 };
  context.PX_PER_INCH = 1;
  context.nodeRadius = 30;
  context.styleStateFontSize = 20;
  context.pageIndexForPosition = (x) => Math.max(0, Math.min(1, Math.floor(x / 1000)));
  context.marginsForPage = () => context.pageMargins;
  context.nodeColumnCenters = (node) => [node.x];

  const link = new context.Link({ x: 980, y: 300 }, { x: 1100, y: 300 });
  assert.deepEqual(Array.from(link._curvePageBreaks({ x: 500, y: 300 }, { x: 2500, y: 300 })), [0, 0.25, 0.75, 1]);
  const centers = link._linkCenters();
  assert.deepEqual([centers.a.x, centers.a.y, centers.b.x, centers.b.y], [980, 300, 1100, 300]);
});
