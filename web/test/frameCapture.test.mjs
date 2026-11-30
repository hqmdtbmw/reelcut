import test from "node:test";
import assert from "node:assert/strict";
import {
  drawCovered,
  drawFrameOverlays,
  frameFilename,
  seekIfDrifted,
  seekVideoTo,
} from "../src/frameCapture.js";

test("the frame file name uses whole seconds", () => {
  assert.equal(frameFilename(0), "reelcut-frame-0s.png");
  assert.equal(frameFilename(12.4), "reelcut-frame-12s.png");
  assert.equal(frameFilename(59.9), "reelcut-frame-59s.png");
});

test("the frame file name uses minutes past a minute", () => {
  assert.equal(frameFilename(60), "reelcut-frame-1m00s.png");
  assert.equal(frameFilename(61), "reelcut-frame-1m01s.png");
  assert.equal(frameFilename(90), "reelcut-frame-1m30s.png");
  assert.equal(frameFilename(3600), "reelcut-frame-60m00s.png");
});

test("a bad playhead time still makes a safe file name", () => {
  assert.equal(frameFilename(-5), "reelcut-frame-0s.png");
  assert.equal(frameFilename(NaN), "reelcut-frame-0s.png");
  assert.equal(frameFilename(undefined), "reelcut-frame-0s.png");
  assert.match(frameFilename(12), /^[a-z0-9.-]+$/);
  assert.match(frameFilename(90), /^[a-z0-9.-]+$/);
});

// A fake canvas context that records every draw call, so the
// drawing helpers can be checked without a browser.
function fakeCtx() {
  return {
    calls: [],
    drawImage(source, x, y, w, h) {
      this.calls.push({ method: "drawImage", source, x, y, w, h });
    },
    fillText(text, x, y) {
      this.calls.push({ method: "fillText", text, x, y });
    },
    fillRect(x, y, w, h) {
      this.calls.push({ method: "fillRect", x, y, w, h });
    },
    measureText() {
      return { width: 100 };
    },
  };
}

test("a wide clip fills a tall frame with the sides cropped", () => {
  const ctx = fakeCtx();
  drawCovered(ctx, { videoWidth: 1920, videoHeight: 1080 }, 1080, 1920);
  assert.equal(ctx.calls.length, 1);
  const call = ctx.calls[0];
  assert.equal(call.y, 0);
  assert.equal(call.h, 1920);
  assert.ok(Math.abs(call.w - 3413.33) < 0.01);
  assert.ok(Math.abs(call.x - -1166.67) < 0.01);
});

test("a source with no size yet still draws at the frame size", () => {
  const ctx = fakeCtx();
  drawCovered(ctx, { videoWidth: 0, videoHeight: 0 }, 1280, 720);
  assert.deepEqual(ctx.calls[0], {
    method: "drawImage",
    source: { videoWidth: 0, videoHeight: 0 },
    x: 0,
    y: 0,
    w: 1280,
    h: 720,
  });
});

test("overlays on screen at the time are drawn, the rest are not", () => {
  const ctx = fakeCtx();
  const overlays = [
    { text: "hello", x: 0.5, y: 0.2, size: 48, start: 0, end: 5 },
    { text: "later", x: 0.5, y: 0.2, size: 48, start: 10, end: 15 },
  ];
  drawFrameOverlays(ctx, overlays, [], 2, 1920, 1080);
  const texts = ctx.calls.filter((c) => c.method === "fillText");
  assert.equal(texts.length, 1);
  assert.equal(texts[0].text, "hello");
  assert.equal(texts[0].x, 960);
  assert.equal(texts[0].y, 216);
});

test("a caption draws its dark bar and its words", () => {
  const ctx = fakeCtx();
  const captions = [{ text: "say it", start: 0, end: 5 }];
  drawFrameOverlays(ctx, [], captions, 2, 1920, 1080);
  const rects = ctx.calls.filter((c) => c.method === "fillRect");
  assert.equal(rects.length, 1);
  assert.equal(rects[0].w, 128);
  const texts = ctx.calls.filter((c) => c.method === "fillText");
  assert.equal(texts.length, 1);
  assert.equal(texts[0].text, "say it");
  assert.equal(texts[0].x, 960);
});

test("nothing draws when no overlay or caption is on screen", () => {
  const ctx = fakeCtx();
  drawFrameOverlays(
    ctx,
    [{ text: "hello", x: 0.5, y: 0.2, size: 48, start: 10, end: 15 }],
    [{ text: "say it", start: 10, end: 15 }],
    2,
    1920,
    1080,
  );
  assert.equal(ctx.calls.length, 0);
});

// A fake video element: setting currentTime does nothing on its
// own, the test fires the seeked event by hand.
function fakeVideo(currentTime) {
  const handlers = {};
  return {
    el: {
      currentTime,
      addEventListener(event, fn) {
        handlers[event] = fn;
      },
      fire(event) {
        handlers[event]?.();
      },
    },
  };
}

test("seeking to the frame already showing resolves at once", async () => {
  const { el } = fakeVideo(5);
  assert.equal(await seekVideoTo(el, 5.02), true);
  assert.equal(el.currentTime, 5);
});

test("seeking moves the element and resolves when it lands", async () => {
  const { el } = fakeVideo(0);
  const done = seekVideoTo(el, 12);
  assert.equal(el.currentTime, 12);
  el.fire("seeked");
  assert.equal(await done, true);
});

test("seeking gives up after the timeout instead of hanging", async () => {
  const { el } = fakeVideo(0);
  assert.equal(await seekVideoTo(el, 12, 10), false);
});

test("seeking with no element resolves false", async () => {
  assert.equal(await seekVideoTo(null, 12), false);
});

test("a clip already in step is left alone by the drift check", async () => {
  const { el } = fakeVideo(5);
  assert.equal(await seekIfDrifted(el, 5.2), true);
  assert.equal(el.currentTime, 5);
});

test("a clip that drifted is sought and waited for", async () => {
  const { el } = fakeVideo(0);
  const done = seekIfDrifted(el, 12);
  assert.equal(el.currentTime, 12);
  el.fire("seeked");
  assert.equal(await done, true);
});

test("a drifted clip that never lands gives up after the timeout", async () => {
  const { el } = fakeVideo(0);
  assert.equal(await seekIfDrifted(el, 12, 0.3, 10), false);
});

test("the drift check with no element resolves false", async () => {
  assert.equal(await seekIfDrifted(null, 12), false);
});
