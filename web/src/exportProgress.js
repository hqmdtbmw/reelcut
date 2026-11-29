// exportProgress.js: the maths behind the export progress line.
//
// The export records the edit frame by frame, so progress is just
// how much of the edit has been drawn so far. These helpers stay
// pure, so the numbers in the UI and the numbers in the tests are
// the same ones, and the app never has to do the arithmetic inline.

export const EXPORT_FPS = 30;

// How many frames are done, from the seconds recorded so far.
export function exportFramesDone(elapsedSeconds, fps = EXPORT_FPS) {
  if (!Number.isFinite(elapsedSeconds) || !Number.isFinite(fps) || fps <= 0) return 0;
  return Math.max(0, Math.floor(elapsedSeconds * fps));
}

// How many frames the whole export will take.
export function exportTotalFrames(totalSeconds, fps = EXPORT_FPS) {
  if (!Number.isFinite(totalSeconds) || !Number.isFinite(fps) || fps <= 0) return 0;
  return Math.max(0, Math.round(totalSeconds * fps));
}

// The percentage done, 0 to 100, from seconds recorded and total.
export function exportProgressPercent(elapsedSeconds, totalSeconds) {
  if (!Number.isFinite(elapsedSeconds) || !Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.round((elapsedSeconds / totalSeconds) * 100)));
}

// The plain words line shown while an export runs, like
// "Exporting, 12 of 48 seconds done". Whole seconds only, so the
// line ticks once a second instead of flickering every frame.
export function exportProgressLine(elapsedSeconds, totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return "Exporting";
  const done = Math.max(0, Math.floor(elapsedSeconds || 0));
  const total = Math.round(totalSeconds);
  return `Exporting, ${done} of ${total} seconds done`;
}
