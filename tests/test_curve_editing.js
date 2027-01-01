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
