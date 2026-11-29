import test from "node:test";
import assert from "node:assert/strict";
import {
  TIMELINE_ZOOM_DEFAULT,
  TIMELINE_ZOOM_MAX,
  TIMELINE_ZOOM_MIN,
  clampZoom,
  pixelsToSeconds,
  secondsToPixels,
  shortcutForEvent,
  timelineWidth,
  zoomIn,
  zoomOut,
} from "../src/timeline.js";
import { parseProject, serialiseProject } from "../src/project.js";

// A small edit with a zoom level, the way the app holds it.
function sampleState(zoom) {
  return {
    playhead: 0,
    vertical: false,
    timelineZoom: zoom,
    clips: [],
    overlays: [],
    captions: [],
    audioClips: [],
    music: null,
    pips: [],
  };
}

test("clampZoom keeps a zoom inside the range", () => {
  assert.equal(clampZoom(40), 40);
  assert.equal(clampZoom(TIMELINE_ZOOM_MIN), TIMELINE_ZOOM_MIN);
  assert.equal(clampZoom(TIMELINE_ZOOM_MAX), TIMELINE_ZOOM_MAX);
  assert.equal(clampZoom(1), TIMELINE_ZOOM_MIN);
  assert.equal(clampZoom(0), TIMELINE_ZOOM_MIN);
  assert.equal(clampZoom(-50), TIMELINE_ZOOM_MIN);
  assert.equal(clampZoom(500), TIMELINE_ZOOM_MAX);
});

test("clampZoom falls back to the default for bad input", () => {
  assert.equal(clampZoom(undefined), TIMELINE_ZOOM_DEFAULT);
  assert.equal(clampZoom(null), TIMELINE_ZOOM_DEFAULT);
  assert.equal(clampZoom(NaN), TIMELINE_ZOOM_DEFAULT);
  assert.equal(clampZoom("wide"), TIMELINE_ZOOM_DEFAULT);
});

test("the zoom range is 4 to 200 pixels per second", () => {
  assert.equal(TIMELINE_ZOOM_MIN, 4);
  assert.equal(TIMELINE_ZOOM_MAX, 200);
  assert.equal(TIMELINE_ZOOM_DEFAULT, 40);
});

test("zoomIn steps a quarter wider each time", () => {
  assert.equal(zoomIn(40), 50);
  assert.equal(zoomIn(160), 200);
  assert.equal(zoomIn(200), 200);
  assert.equal(zoomIn(199), 200);
});

test("zoomOut steps a quarter narrower each time", () => {
  assert.equal(zoomOut(40), 32);
  assert.equal(zoomOut(5), 4);
  assert.equal(zoomOut(4), 4);
});

test("zooming in then out lands back where it started", () => {
  assert.equal(zoomOut(zoomIn(40)), 40);
  assert.equal(zoomIn(zoomOut(40)), 40);
});

test("zooming clamps bad input to the default first", () => {
  assert.equal(zoomIn(undefined), 50);
  assert.equal(zoomOut("wide"), 32);
});

test("secondsToPixels scales time by the zoom", () => {
  assert.equal(secondsToPixels(2.5, 40), 100);
  assert.equal(secondsToPixels(0, 40), 0);
  assert.equal(secondsToPixels(60, 4), 240);
  assert.equal(secondsToPixels(1, 200), 200);
});

test("pixelsToSeconds is the mirror of secondsToPixels", () => {
  assert.equal(pixelsToSeconds(100, 40), 2.5);
  assert.equal(pixelsToSeconds(0, 40), 0);
  assert.equal(pixelsToSeconds(secondsToPixels(7.5, 80), 80), 7.5);
});

test("negative time and negative pixels count as zero", () => {
  assert.equal(secondsToPixels(-3, 40), 0);
  assert.equal(pixelsToSeconds(-100, 40), 0);
});

test("timelineWidth is the whole edit at the zoom", () => {
  assert.equal(timelineWidth(60, 40), 2400);
  assert.equal(timelineWidth(0, 40), 0);
  assert.equal(timelineWidth(120, 4), 480);
});

test("zoom never changes a clip time, only its drawn width", () => {
  const duration = 12.5;
  assert.equal(secondsToPixels(duration, 4), 50);
  assert.equal(secondsToPixels(duration, 200), 2500);
  assert.equal(pixelsToSeconds(secondsToPixels(duration, 200), 200), duration);
});

test("plus zooms in and minus zooms out", () => {
  assert.equal(shortcutForEvent({ key: "+", target: {} }), "zoomIn");
  assert.equal(shortcutForEvent({ key: "=", target: {} }), "zoomIn");
  assert.equal(shortcutForEvent({ key: "-", target: {} }), "zoomOut");
});

test("zoom shortcuts stay quiet while typing", () => {
  const field = { tagName: "INPUT" };
  assert.equal(shortcutForEvent({ key: "+", target: field }), null);
  assert.equal(shortcutForEvent({ key: "-", target: field }), null);
});

test("the zoom level survives a save and load", () => {
  const back = parseProject(JSON.stringify(serialiseProject(sampleState(120))));
  assert.notEqual(back, null);
  assert.equal(back.timelineZoom, 120);
});

test("a save without a zoom loads at the default", () => {
  const saved = serialiseProject(sampleState(120));
  delete saved.timelineZoom;
  const back = parseProject(JSON.stringify(saved));
  assert.notEqual(back, null);
  assert.equal(back.timelineZoom, TIMELINE_ZOOM_DEFAULT);
});

test("a bad zoom in a save is clamped on load", () => {
  const saved = serialiseProject(sampleState(120));
  saved.timelineZoom = 9999;
  assert.equal(parseProject(JSON.stringify(saved)).timelineZoom, TIMELINE_ZOOM_MAX);
  saved.timelineZoom = -5;
  assert.equal(parseProject(JSON.stringify(saved)).timelineZoom, TIMELINE_ZOOM_MIN);
  saved.timelineZoom = "wide";
  assert.equal(parseProject(JSON.stringify(saved)).timelineZoom, TIMELINE_ZOOM_DEFAULT);
});

test("the zoom level is saved even with no clips", () => {
  const saved = serialiseProject(sampleState(8));
  assert.equal(saved.timelineZoom, 8);
  assert.equal(parseProject(JSON.stringify(saved)).timelineZoom, 8);
});
