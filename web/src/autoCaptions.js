// Auto captions: turn what the browser hears while the video plays
// into captions timed to the playhead. All the timing maths lives
// here, so it can be tested without a browser or a microphone.

const MIN_CAPTION_SECONDS = 0.5;

function finiteOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

// A caption from a phrase the browser heard. heardAt is the playhead
// time when the phrase first started being heard, finalisedAt is the
// playhead time when the browser called it final. The caption is at
// least half a second long and never runs past the end of the edit.
// Returns null when there is nothing to keep.
export function captionFromHeard(text, heardAt, finalisedAt, editEnd) {
  const clean = typeof text === "string" ? text.trim() : "";
  if (!clean) return null;
  const end = Math.max(0, Math.min(finiteOr(finalisedAt, 0), finiteOr(editEnd, 0)));
  let start = Math.max(0, Math.min(finiteOr(heardAt, 0), end));
  if (end - start < MIN_CAPTION_SECONDS) start = Math.max(0, end - MIN_CAPTION_SECONDS);
  return { text: clean, start, end };
}

// A recognition result is a list of guesses, the first is the best
// one. Returns the caption for it, or null when there is nothing
// worth keeping.
export function captionFromResult(result, heardAt, finalisedAt, editEnd) {
  const text = result && result[0] ? result[0].transcript : "";
  return captionFromHeard(text, heardAt, finalisedAt, editEnd);
}

// Note that a phrase was heard at this playhead time. The first time
// wins: later interim results for the same phrase leave it alone,
// so the caption starts where the words started, not where they
// ended. heard maps the result index to the playhead time.
export function noteHeard(heard, index, at) {
  if (heard[index] !== undefined) return heard;
  return { ...heard, [index]: at };
}

// Drop a phrase from the heard map once it has become a caption.
export function forgetHeard(heard, index) {
  if (heard[index] === undefined) return heard;
  const next = { ...heard };
  delete next[index];
  return next;
}

// Walk the changed results of a recognition event and return the
// captions that just became final, plus the updated heard map.
// Interim results only note when a phrase started. A final result
// with no interim before it starts at the current playhead time.
// now is the playhead time, editEnd is the end of the edit.
export function captionsFromEvent(event, heard, now, editEnd) {
  const results = event && event.results ? event.results : [];
  const from = typeof event?.resultIndex === "number" ? event.resultIndex : 0;
  let nextHeard = heard;
  const captions = [];
  for (let i = from; i < results.length; i++) {
    const result = results[i];
    if (!result) continue;
    if (result.isFinal) {
      const heardAt = nextHeard[i] !== undefined ? nextHeard[i] : now;
      const caption = captionFromResult(result, heardAt, now, editEnd);
      if (caption) captions.push(caption);
      nextHeard = forgetHeard(nextHeard, i);
    } else {
      nextHeard = noteHeard(nextHeard, i, now);
    }
  }
  return { captions, heard: nextHeard };
}
