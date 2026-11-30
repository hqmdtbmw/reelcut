import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_EXPORT_SIZE, exportBitrate, exportDimensions, normaliseExportSize, normaliseOrientation } from "../src/exportSize.js";
import { parseProject, serialiseProject } from "../src/project.js";

// A bare edit, the smallest state the app saves.
function emptyState() {
  return {
    playhead: 0,
    orientation: "horizontal",
    clips: [],
    overlays: [],
    captions: [],
    audioClips: [],
    music: null,
    pips: [],
  };
}

test("horizontal 1080p is 1920 by 1080", () => {
  assert.deepEqual(exportDimensions("horizontal", "1080p"), { width: 1920, height: 1080 });
});

test("vertical 1080p is 1080 by 1920", () => {
  assert.deepEqual(exportDimensions("vertical", "1080p"), { width: 1080, height: 1920 });
});

test("square 1080p is 1080 by 1080", () => {
  assert.deepEqual(exportDimensions("square", "1080p"), { width: 1080, height: 1080 });
});

test("horizontal 720p is 1280 by 720", () => {
  assert.deepEqual(exportDimensions("horizontal", "720p"), { width: 1280, height: 720 });
});

test("vertical 720p is 720 by 1280", () => {
  assert.deepEqual(exportDimensions("vertical", "720p"), { width: 720, height: 1280 });
});

test("square 720p is 720 by 720", () => {
  assert.deepEqual(exportDimensions("square", "720p"), { width: 720, height: 720 });
});

test("an unknown orientation falls back to horizontal", () => {
  assert.deepEqual(exportDimensions("diagonal", "1080p"), { width: 1920, height: 1080 });
  assert.deepEqual(exportDimensions(undefined, "720p"), { width: 1280, height: 720 });
  assert.deepEqual(exportDimensions(null, "1080p"), { width: 1920, height: 1080 });
  assert.equal(normaliseOrientation("square"), "square");
  assert.equal(normaliseOrientation("diagonal"), "horizontal");
  assert.equal(normaliseOrientation(undefined), "horizontal");
});

test("an unknown size falls back to 1080p", () => {
  assert.deepEqual(exportDimensions("horizontal", "4k"), { width: 1920, height: 1080 });
  assert.deepEqual(exportDimensions("vertical", undefined), { width: 1080, height: 1920 });
  assert.deepEqual(exportDimensions("square", "4k"), { width: 1080, height: 1080 });
  assert.deepEqual(exportDimensions("horizontal", null), { width: 1920, height: 1080 });
  assert.equal(normaliseExportSize("4k"), "1080p");
  assert.equal(normaliseExportSize(undefined), "1080p");
  assert.equal(normaliseExportSize(720), "1080p");
});

test("the default size is 1080p", () => {
  assert.equal(DEFAULT_EXPORT_SIZE, "1080p");
  assert.equal(normaliseExportSize("1080p"), "1080p");
  assert.equal(normaliseExportSize("720p"), "720p");
});

test("1080p records at 8 Mbps and 720p at 5 Mbps", () => {
  assert.equal(exportBitrate("1080p"), 8_000_000);
  assert.equal(exportBitrate("720p"), 5_000_000);
});

test("an unknown size records at the 1080p bitrate", () => {
  assert.equal(exportBitrate("4k"), 8_000_000);
  assert.equal(exportBitrate(undefined), 8_000_000);
});

test("the orientation survives a save and load", () => {
  const saved = serialiseProject({ ...emptyState(), orientation: "square" });
  assert.equal(saved.orientation, "square");
  const back = parseProject(JSON.stringify(saved));
  assert.notEqual(back, null);
  assert.equal(back.orientation, "square");
});

test("an unknown orientation in a save loads as horizontal", () => {
  const back = parseProject(JSON.stringify({ ...serialiseProject(emptyState()), orientation: "diagonal" }));
  assert.notEqual(back, null);
  assert.equal(back.orientation, "horizontal");
});

test("the export size survives a save and load", () => {
  const saved = serialiseProject({ ...emptyState(), exportSize: "720p" });
  assert.equal(saved.exportSize, "720p");
  const back = parseProject(JSON.stringify(saved));
  assert.notEqual(back, null);
  assert.equal(back.exportSize, "720p");
});

test("a save without a size loads at 1080p", () => {
  const saved = serialiseProject(emptyState());
  delete saved.exportSize;
  const back = parseProject(JSON.stringify(saved));
  assert.notEqual(back, null);
  assert.equal(back.exportSize, "1080p");
});

test("a save with a bad size loads at 1080p", () => {
  const saved = serialiseProject({ ...emptyState(), exportSize: "4k" });
  assert.equal(saved.exportSize, "1080p");
  const back = parseProject(JSON.stringify({ ...serialiseProject(emptyState()), exportSize: "4k" }));
  assert.notEqual(back, null);
  assert.equal(back.exportSize, "1080p");
});

test("a state without a size saves as 1080p", () => {
  const saved = serialiseProject(emptyState());
  assert.equal(saved.exportSize, "1080p");
});
