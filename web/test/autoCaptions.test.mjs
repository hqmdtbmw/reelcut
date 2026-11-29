import test from "node:test";
import assert from "node:assert/strict";
import {
  captionFromHeard,
  captionFromResult,
  captionsFromEvent,
  forgetHeard,
  noteHeard,
} from "../src/autoCaptions.js";

// A fake recognition result, the way the browser hands one over:
// a list of guesses, the first is the best, with isFinal saying
// whether the browser is done with this phrase.
function fakeResult(text, isFinal) {
  return { 0: { transcript: text }, isFinal };
}

test("captionFromHeard keeps the heard and final times", () => {
  assert.deepEqual(captionFromHeard("hello there", 4, 6.2, 30), { text: "hello there", start: 4, end: 6.2 });
});

test("captionFromHeard trims the text", () => {
  assert.deepEqual(captionFromHeard("  hello there  ", 1, 2, 30), { text: "hello there", start: 1, end: 2 });
});

test("captionFromHeard ignores empty text", () => {
  assert.equal(captionFromHeard("", 1, 2, 30), null);
  assert.equal(captionFromHeard("   ", 1, 2, 30), null);
  assert.equal(captionFromHeard(null, 1, 2, 30), null);
});

test("captionFromHeard pulls the start back for a short phrase", () => {
  assert.deepEqual(captionFromHeard("yes", 5, 5.2, 30), { text: "yes", start: 4.7, end: 5.2 });
});

test("captionFromHeard never runs past the end of the edit", () => {
  assert.deepEqual(captionFromHeard("goodbye", 28, 31, 30), { text: "goodbye", start: 28, end: 30 });
});

test("captionFromHeard pulls the start back at the end of the edit", () => {
  assert.deepEqual(captionFromHeard("goodbye", 29.8, 30.4, 30), { text: "goodbye", start: 29.5, end: 30 });
});

test("captionFromHeard clamps a phrase heard before the start", () => {
  assert.deepEqual(captionFromHeard("hello", -2, 1, 30), { text: "hello", start: 0, end: 1 });
});

test("captionFromHeard clamps a phrase heard after the final time", () => {
  assert.deepEqual(captionFromHeard("hello", 8, 6, 30), { text: "hello", start: 5.5, end: 6 });
});

test("captionFromHeard covers a very short edit as far as it can", () => {
  assert.deepEqual(captionFromHeard("hi", 0, 0.3, 0.3), { text: "hi", start: 0, end: 0.3 });
});

test("captionFromResult reads the best guess and trims it", () => {
  assert.deepEqual(captionFromResult(fakeResult("  hello there ", true), 4, 6, 30), {
    text: "hello there",
    start: 4,
    end: 6,
  });
});

test("captionFromResult ignores a result with no guesses", () => {
  assert.equal(captionFromResult({}, 4, 6, 30), null);
  assert.equal(captionFromResult(null, 4, 6, 30), null);
});

test("noteHeard keeps the first time a phrase was heard", () => {
  const heard = noteHeard({}, 0, 4);
  assert.deepEqual(heard, { 0: 4 });
  assert.equal(noteHeard(heard, 0, 5), heard);
  assert.deepEqual(noteHeard(heard, 1, 6), { 0: 4, 1: 6 });
});

test("forgetHeard drops a finished phrase", () => {
  assert.deepEqual(forgetHeard({ 0: 4, 1: 6 }, 0), { 1: 6 });
  const heard = { 0: 4 };
  assert.equal(forgetHeard(heard, 2), heard);
});

test("captionsFromEvent notes an interim result and adds nothing yet", () => {
  const event = { resultIndex: 0, results: [fakeResult("hel", false)] };
  const out = captionsFromEvent(event, {}, 4, 30);
  assert.deepEqual(out.captions, []);
  assert.deepEqual(out.heard, { 0: 4 });
});

test("captionsFromEvent turns a final result into a caption from when it started", () => {
  const interim = { resultIndex: 0, results: [fakeResult("hel", false)] };
  const heard = captionsFromEvent(interim, {}, 4, 30).heard;
  const later = { resultIndex: 0, results: [fakeResult("hello there", true)] };
  const out = captionsFromEvent(later, heard, 6.2, 30);
  assert.deepEqual(out.captions, [{ text: "hello there", start: 4, end: 6.2 }]);
  assert.deepEqual(out.heard, {});
});

test("captionsFromEvent keeps the first interim time when more arrive", () => {
  let out = captionsFromEvent({ resultIndex: 0, results: [fakeResult("hel", false)] }, {}, 4, 30);
  out = captionsFromEvent({ resultIndex: 0, results: [fakeResult("hell", false)] }, out.heard, 5, 30);
  assert.deepEqual(out.heard, { 0: 4 });
  out = captionsFromEvent({ resultIndex: 0, results: [fakeResult("hello", true)] }, out.heard, 6, 30);
  assert.deepEqual(out.captions, [{ text: "hello", start: 4, end: 6 }]);
});

test("captionsFromEvent starts a final result with no interim at now", () => {
  const event = { resultIndex: 0, results: [fakeResult("yes", true)] };
  const out = captionsFromEvent(event, {}, 5, 30);
  assert.deepEqual(out.captions, [{ text: "yes", start: 4.5, end: 5 }]);
});

test("captionsFromEvent handles several finals in one event", () => {
  const event = {
    resultIndex: 0,
    results: [fakeResult("first bit", true), fakeResult("second bit", true)],
  };
  const out = captionsFromEvent(event, { 0: 2, 1: 5 }, 8, 30);
  assert.deepEqual(out.captions, [
    { text: "first bit", start: 2, end: 8 },
    { text: "second bit", start: 5, end: 8 },
  ]);
  assert.deepEqual(out.heard, {});
});

test("captionsFromEvent skips a final result with empty text", () => {
  const event = { resultIndex: 0, results: [fakeResult("   ", true)] };
  const out = captionsFromEvent(event, { 0: 2 }, 4, 30);
  assert.deepEqual(out.captions, []);
  assert.deepEqual(out.heard, {});
});

test("captionsFromEvent only looks at results from resultIndex", () => {
  const event = {
    resultIndex: 1,
    results: [fakeResult("old bit", true), fakeResult("new bit", true)],
  };
  const out = captionsFromEvent(event, { 1: 5 }, 7, 30);
  assert.deepEqual(out.captions, [{ text: "new bit", start: 5, end: 7 }]);
});

test("captionsFromEvent clamps a caption at the end of the edit", () => {
  const event = { resultIndex: 0, results: [fakeResult("goodbye", true)] };
  const out = captionsFromEvent(event, { 0: 29.8 }, 30.4, 30);
  assert.deepEqual(out.captions, [{ text: "goodbye", start: 29.5, end: 30 }]);
});
