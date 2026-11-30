import test from "node:test";
import assert from "node:assert/strict";
import { srtTimestamp, captionsToSrt, srtFilename } from "../src/subtitles.js";

test("srtTimestamp writes hours, minutes, seconds and milliseconds", () => {
  assert.equal(srtTimestamp(0), "00:00:00,000");
  assert.equal(srtTimestamp(1.5), "00:00:01,500");
  assert.equal(srtTimestamp(62.25), "00:01:02,250");
  assert.equal(srtTimestamp(3661.123), "01:01:01,123");
});

test("srtTimestamp rounds to the nearest millisecond and never goes below zero", () => {
  assert.equal(srtTimestamp(1.2345), "00:00:01,235");
  assert.equal(srtTimestamp(-2), "00:00:00,000");
  assert.equal(srtTimestamp(NaN), "00:00:00,000");
});

test("captionsToSrt numbers the captions in time order", () => {
  assert.equal(
    captionsToSrt([
      { text: "second one", start: 4, end: 6 },
      { text: "first one", start: 1, end: 3 },
    ]),
    "1\n00:00:01,000 --> 00:00:03,000\nfirst one\n\n2\n00:00:04,000 --> 00:00:06,000\nsecond one\n",
  );
});

test("captionsToSrt trims the text and ends with a newline", () => {
  const srt = captionsToSrt([{ text: "  hello there  ", start: 0, end: 2.5 }]);
  assert.equal(srt, "1\n00:00:00,000 --> 00:00:02,500\nhello there\n");
});

test("captionsToSrt leaves out captions with no words or broken times", () => {
  assert.equal(
    captionsToSrt([
      { text: "   ", start: 0, end: 1 },
      { text: "kept", start: 1, end: 3 },
      { text: "no end", start: 4, end: 4 },
      { text: "no start", start: NaN, end: 5 },
      null,
    ]),
    "1\n00:00:01,000 --> 00:00:03,000\nkept\n",
  );
});

test("captionsToSrt returns an empty string when there is nothing to write", () => {
  assert.equal(captionsToSrt([]), "");
  assert.equal(captionsToSrt(null), "");
  assert.equal(captionsToSrt([{ text: "", start: 0, end: 1 }]), "");
});

test("srtFilename is a plain srt name", () => {
  assert.equal(srtFilename(), "reelcut-captions.srt");
});
