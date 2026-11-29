import test from "node:test";
import assert from "node:assert/strict";
import { normaliseCaption, updateCaption } from "../src/captions.js";

test("normaliseCaption trims the text and keeps the times", () => {
  assert.deepEqual(normaliseCaption({ text: "  hello there  ", start: 4, end: 6.2 }, 30), {
    text: "hello there",
    start: 4,
    end: 6.2,
  });
});

test("normaliseCaption ignores empty text", () => {
  assert.equal(normaliseCaption({ text: "", start: 1, end: 2 }, 30), null);
  assert.equal(normaliseCaption({ text: "   ", start: 1, end: 2 }, 30), null);
  assert.equal(normaliseCaption({ text: null, start: 1, end: 2 }, 30), null);
  assert.equal(normaliseCaption(null, 30), null);
});

test("normaliseCaption ignores a caption with no edit to fit into", () => {
  assert.equal(normaliseCaption({ text: "hello", start: 1, end: 2 }, 0), null);
  assert.equal(normaliseCaption({ text: "hello", start: 1, end: 2 }, -5), null);
});

test("normaliseCaption clamps the end to the end of the edit", () => {
  assert.deepEqual(normaliseCaption({ text: "hello", start: 28, end: 40 }, 30), {
    text: "hello",
    start: 28,
    end: 30,
  });
});

test("normaliseCaption clamps a start past the end back inside", () => {
  assert.deepEqual(normaliseCaption({ text: "hello", start: 12, end: 10 }, 30), {
    text: "hello",
    start: 9.5,
    end: 10,
  });
});

test("normaliseCaption keeps a caption at least half a second long", () => {
  assert.deepEqual(normaliseCaption({ text: "hello", start: 5, end: 5.2 }, 30), {
    text: "hello",
    start: 4.7,
    end: 5.2,
  });
});

test("normaliseCaption keeps a caption at the very start of the edit", () => {
  assert.deepEqual(normaliseCaption({ text: "hello", start: 0, end: 0.2 }, 30), {
    text: "hello",
    start: 0,
    end: 0.2,
  });
});

test("normaliseCaption falls back on missing or wild times", () => {
  assert.deepEqual(normaliseCaption({ text: "hello", start: NaN, end: 2 }, 30), {
    text: "hello",
    start: 0,
    end: 2,
  });
  assert.deepEqual(normaliseCaption({ text: "hello" }, 30), { text: "hello", start: 0, end: 0 });
});

const list = [
  { text: "first", start: 1, end: 3 },
  { text: "second", start: 5, end: 7 },
  { text: "third", start: 9, end: 11 },
];

test("updateCaption swaps one caption and leaves the rest alone", () => {
  assert.deepEqual(updateCaption(list, 1, { text: "fixed it" }, 30), [
    { text: "first", start: 1, end: 3 },
    { text: "fixed it", start: 5, end: 7 },
    { text: "third", start: 9, end: 11 },
  ]);
});

test("updateCaption retimes one caption and clamps it to the edit", () => {
  assert.deepEqual(updateCaption(list, 2, { start: 28, end: 40 }, 30), [
    { text: "first", start: 1, end: 3 },
    { text: "second", start: 5, end: 7 },
    { text: "third", start: 28, end: 30 },
  ]);
});

test("updateCaption leaves the list alone for a bad index", () => {
  assert.equal(updateCaption(list, -1, { text: "nope" }, 30), list);
  assert.equal(updateCaption(list, 3, { text: "nope" }, 30), list);
});

test("updateCaption leaves the list alone when the edit has no text", () => {
  assert.equal(updateCaption(list, 0, { text: "   " }, 30), list);
});

test("updateCaption keeps the old times when the patch only changes the words", () => {
  assert.deepEqual(updateCaption(list, 0, { text: "better words" }, 30)[0], {
    text: "better words",
    start: 1,
    end: 3,
  });
});
