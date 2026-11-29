import test from "node:test";
import assert from "node:assert/strict";
import {
  EXPORT_FPS,
  exportFramesDone,
  exportProgressLine,
  exportProgressPercent,
  exportTotalFrames,
} from "../src/exportProgress.js";

test("the export runs at 30 frames a second", () => {
  assert.equal(EXPORT_FPS, 30);
});

test("frames done counts whole frames from the seconds recorded", () => {
  assert.equal(exportFramesDone(0), 0);
  assert.equal(exportFramesDone(1), 30);
  assert.equal(exportFramesDone(12), 360);
  assert.equal(exportFramesDone(0.5), 15);
  assert.equal(exportFramesDone(1.99), 59);
});

test("frames done honours a different frame rate", () => {
  assert.equal(exportFramesDone(2, 24), 48);
  assert.equal(exportFramesDone(2, 60), 120);
});

test("frames done never goes below zero", () => {
  assert.equal(exportFramesDone(-3), 0);
  assert.equal(exportFramesDone(NaN), 0);
  assert.equal(exportFramesDone(2, 0), 0);
});

test("total frames rounds the edit length to frames", () => {
  assert.equal(exportTotalFrames(0), 0);
  assert.equal(exportTotalFrames(48), 1440);
  assert.equal(exportTotalFrames(1.5), 45);
  assert.equal(exportTotalFrames(10, 24), 240);
});

test("total frames never goes below zero", () => {
  assert.equal(exportTotalFrames(-5), 0);
  assert.equal(exportTotalFrames(undefined), 0);
});

test("the percentage is the share of the edit recorded", () => {
  assert.equal(exportProgressPercent(0, 48), 0);
  assert.equal(exportProgressPercent(12, 48), 25);
  assert.equal(exportProgressPercent(24, 48), 50);
  assert.equal(exportProgressPercent(48, 48), 100);
});

test("the percentage rounds and clamps at 100", () => {
  assert.equal(exportProgressPercent(1, 3), 33);
  assert.equal(exportProgressPercent(2, 3), 67);
  assert.equal(exportProgressPercent(50, 48), 100);
  assert.equal(exportProgressPercent(-1, 48), 0);
});

test("the percentage is zero without a usable total", () => {
  assert.equal(exportProgressPercent(5, 0), 0);
  assert.equal(exportProgressPercent(5, -2), 0);
  assert.equal(exportProgressPercent(5, NaN), 0);
});

test("the progress line reads like plain words", () => {
  assert.equal(exportProgressLine(12, 48), "Exporting, 12 of 48 seconds done");
  assert.equal(exportProgressLine(0, 48), "Exporting, 0 of 48 seconds done");
  assert.equal(exportProgressLine(48, 48), "Exporting, 48 of 48 seconds done");
});

test("the progress line ticks in whole seconds", () => {
  assert.equal(exportProgressLine(12.7, 48), "Exporting, 12 of 48 seconds done");
  assert.equal(exportProgressLine(12.2, 48.4), "Exporting, 12 of 48 seconds done");
});

test("the progress line falls back to a bare word without a total", () => {
  assert.equal(exportProgressLine(5, 0), "Exporting");
  assert.equal(exportProgressLine(5, undefined), "Exporting");
});

test("frames done and total frames agree with the percentage", () => {
  const total = 48;
  const elapsed = 12;
  const done = exportFramesDone(elapsed);
  const all = exportTotalFrames(total);
  assert.equal(done, 360);
  assert.equal(all, 1440);
  assert.equal(exportProgressPercent(done, all), 25);
  assert.equal(exportProgressPercent(elapsed, total), 25);
});
