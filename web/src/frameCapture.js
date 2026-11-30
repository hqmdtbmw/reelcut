// frameCapture.js: saving one frame as a picture.
//
// The frame under the playhead, drawn at the export size, with the
// same text overlays, captions and colour effects the export puts
// on it. The drawing pieces here are shared with the export loop,
// so the still and the video agree on what a frame looks like.

// The file name for a saved frame, from the playhead time. Whole
// seconds only, so 12.4 seconds becomes reelcut-frame-12s.png and
// 90 seconds becomes reelcut-frame-1m30s.png. Only letters,
// numbers, dashes and dots, so it is safe to download anywhere.
export function frameFilename(seconds) {
  const whole = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  if (whole < 60) return `reelcut-frame-${whole}s.png`;
  const minutes = Math.floor(whole / 60);
  const rest = String(whole % 60).padStart(2, "0");
  return `reelcut-frame-${minutes}m${rest}s.png`;
}

// Draw a video frame to fill the canvas, cropping the sides the
// way the export does, so a tall clip fills a wide frame instead
// of leaving bars. A source with no size yet falls back to the
// canvas size, so it still draws instead of dividing by zero.
export function drawCovered(ctx, source, width, height) {
  const vw = source.videoWidth || width;
  const vh = source.videoHeight || height;
  const scale = Math.max(width / vw, height / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  ctx.drawImage(source, (width - dw) / 2, (height - dh) / 2, dw, dh);
}

// Draw the text overlays and the caption on screen at a time, the
// same way the export draws them: white bold text with a soft
// shadow, and a caption in a dark bar near the bottom. The sizes
// scale with the frame height, so a 720p still matches its export.
export function drawFrameOverlays(ctx, overlays, captions, t, width, height) {
  ctx.filter = "none";
  ctx.globalAlpha = 1;
  for (const o of overlays) {
    if (t < o.start || t >= o.end) continue;
    ctx.font = `700 ${Math.round(o.size * (height / 1080))}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff";
    ctx.shadowColor = "rgba(0,0,0,0.8)";
    ctx.shadowBlur = 6;
    ctx.fillText(o.text, o.x * width, o.y * height);
    ctx.shadowBlur = 0;
  }
  const cap = captions.find((c) => t >= c.start && t < c.end);
  if (cap) {
    ctx.font = `400 ${Math.round(36 * (height / 1080))}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "center";
    const tw = ctx.measureText(cap.text).width;
    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.fillRect(width / 2 - tw / 2 - 14, height * 0.88, tw + 28, 52);
    ctx.fillStyle = "#fff";
    ctx.fillText(cap.text, width / 2, height * 0.88 + 36);
  }
}

// Seek a video element to a time only when it has drifted past
// the threshold, and wait until the frame lands before returning.
// A clip already in step resolves true at once without seeking,
// so an export frame that is already on the right picture costs
// nothing and never waits. A seek that never lands gives up after
// the timeout and resolves false, so the caller draws whatever
// frame is there instead of hanging.
export function seekIfDrifted(el, time, drift = 0.3, timeoutMs = 2000) {
  if (!el) return Promise.resolve(false);
  if (Math.abs(el.currentTime - time) <= drift) return Promise.resolve(true);
  return seekVideoTo(el, time, timeoutMs);
}

// Move a video element to a time and wait until the frame lands,
// or give up after a couple of seconds and let the caller draw
// whatever frame is there. An element already on the right frame
// resolves at once without seeking, so a paused preview that is
// already showing the playhead costs nothing.
export function seekVideoTo(el, time, timeoutMs = 2000) {
  if (!el) return Promise.resolve(false);
  if (Math.abs(el.currentTime - time) <= 0.05) return Promise.resolve(true);
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok) => {
      if (!done) {
        done = true;
        resolve(ok);
      }
    };
    el.addEventListener("seeked", () => finish(true), { once: true });
    setTimeout(() => finish(false), timeoutMs);
    el.currentTime = time;
  });
}
