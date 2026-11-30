import test from "node:test";
import assert from "node:assert/strict";
import { normaliseTextOverlay, updateTextOverlay, positionName } from "../src/textOverlays.js";

const POSITIONS = {
  Top: { x: 0.5, y: 0.12 },
  Center: { x: 0.5, y: 0.5 },
  Bottom: { x: 0.5, y: 0.85 },
};

test("normaliseTextOverlay trims the text and keeps the times and the place", () => {
  assert.deepEqual(
    normaliseTextOverlay({ id: "text-1", text: "  hello there  ", start: 4, end: 6.2, x: 0.5, y: 0.12, size: 64 }, 30),
    { id: "text-1", text: "hello there", start: 4, end: 6.2, x: 0.5, y: 0.12, size: 64 },
  );
});

test("normaliseTextOverlay ignores empty text", () => {
  assert.equal(normaliseTextOverlay({ text: "", start: 1, end: 2 }, 30), null);
  assert.equal(normaliseTextOverlay({ text: "   ", start: 1, end: 2 }, 30), null);
  assert.equal(normaliseTextOverlay({ text: null, start: 1, end: 2 }, 30), null);
  assert.equal(normaliseTextOverlay(null, 30), null);
});

test("normaliseTextOverlay ignores an overlay with no edit to fit into", () => {
  assert.equal(normaliseTextOverlay({ text: "hello", start: 1, end: 2 }, 0), null);
  assert.equal(normaliseTextOverlay({ text: "hello", start: 1, end: 2 }, -5), null);
});

test("normaliseTextOverlay clamps the end to the end of the edit", () => {
  assert.deepEqual(normaliseTextOverlay({ text: "hello", start: 28, end: 40, x: 0.5, y: 0.85, size: 64 }, 30), {
    id: undefined,
    text: "hello",
    start: 28,
    end: 30,
    x: 0.5,
    y: 0.85,
    size: 64,
  });
});

test("normaliseTextOverlay clamps a start past the end back inside", () => {
  assert.deepEqual(normaliseTextOverlay({ text: "hello", start: 12, end: 10 }, 30), {
    id: undefined,
    text: "hello",
    start: 9.5,
    end: 10,
    x: 0.5,
    y: 0.85,
    size: 64,
  });
});

test("normaliseTextOverlay keeps an overlay at least half a second long", () => {
  assert.deepEqual(normaliseTextOverlay({ text: "hello", start: 5, end: 5.2 }, 30), {
    id: undefined,
    text: "hello",
    start: 4.7,
    end: 5.2,
    x: 0.5,
    y: 0.85,
    size: 64,
  });
});

test("normaliseTextOverlay falls back on missing or wild numbers", () => {
  assert.deepEqual(normaliseTextOverlay({ text: "hello", start: NaN, end: 2 }, 30), {
    id: undefined,
    text: "hello",
    start: 0,
    end: 2,
    x: 0.5,
    y: 0.85,
    size: 64,
  });
  assert.deepEqual(normaliseTextOverlay({ text: "hello", x: "left", y: null, size: "big" }, 30), {
    id: undefined,
    text: "hello",
    start: 0,
    end: 0,
    x: 0.5,
    y: 0.85,
    size: 64,
  });
});

const list = [
  { id: "text-1", text: "first", start: 1, end: 3, x: 0.5, y: 0.12, size: 64 },
  { id: "text-2", text: "second", start: 5, end: 7, x: 0.5, y: 0.5, size: 64 },
  { id: "text-3", text: "third", start: 9, end: 11, x: 0.5, y: 0.85, size: 64 },
];

test("updateTextOverlay swaps one overlay and leaves the rest alone", () => {
  assert.deepEqual(updateTextOverlay(list, 1, { text: "fixed it" }, 30), [
    { id: "text-1", text: "first", start: 1, end: 3, x: 0.5, y: 0.12, size: 64 },
    { id: "text-2", text: "fixed it", start: 5, end: 7, x: 0.5, y: 0.5, size: 64 },
    { id: "text-3", text: "third", start: 9, end: 11, x: 0.5, y: 0.85, size: 64 },
  ]);
});

test("updateTextOverlay moves one overlay to another place", () => {
  assert.deepEqual(updateTextOverlay(list, 0, { x: 0.5, y: 0.85 }, 30)[0], {
    id: "text-1",
    text: "first",
    start: 1,
    end: 3,
    x: 0.5,
    y: 0.85,
    size: 64,
  });
});

test("updateTextOverlay retimes one overlay and clamps it to the edit", () => {
  assert.deepEqual(updateTextOverlay(list, 2, { start: 28, end: 40 }, 30), [
    { id: "text-1", text: "first", start: 1, end: 3, x: 0.5, y: 0.12, size: 64 },
    { id: "text-2", text: "second", start: 5, end: 7, x: 0.5, y: 0.5, size: 64 },
    { id: "text-3", text: "third", start: 28, end: 30, x: 0.5, y: 0.85, size: 64 },
  ]);
});

test("updateTextOverlay leaves the list alone for a bad index", () => {
  assert.equal(updateTextOverlay(list, -1, { text: "nope" }, 30), list);
  assert.equal(updateTextOverlay(list, 3, { text: "nope" }, 30), list);
});

test("updateTextOverlay leaves the list alone when the edit has no text", () => {
  assert.equal(updateTextOverlay(list, 0, { text: "   " }, 30), list);
});

test("positionName finds the place for a pair of coordinates", () => {
  assert.equal(positionName(POSITIONS, 0.5, 0.12), "Top");
  assert.equal(positionName(POSITIONS, 0.5, 0.5), "Center");
  assert.equal(positionName(POSITIONS, 0.5, 0.85), "Bottom");
});

test("positionName returns null for coordinates with no named place", () => {
  assert.equal(positionName(POSITIONS, 0.2, 0.3), null);
  assert.equal(positionName(null, 0.5, 0.5), null);
});
