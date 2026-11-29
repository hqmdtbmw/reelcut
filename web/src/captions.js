// Editing captions: fix the words or the timing after a caption
// is added. The listening feature can mishear a word, and a typed
// caption can land at the wrong time, so both need fixing without
// deleting the caption and starting over. The maths lives here so
// it can be tested without a browser.

const MIN_CAPTION_SECONDS = 0.5;

function finiteOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

// Clean a caption up so it fits inside the edit. Trims the text,
// clamps the times into the edit, and keeps it at least half a
// second long where there is room. Returns null when there is no
// text left, or when there is no edit to fit it into.
export function normaliseCaption(caption, editEnd) {
  const text = typeof caption?.text === "string" ? caption.text.trim() : "";
  if (!text) return null;
  const endLimit = finiteOr(editEnd, 0);
  if (endLimit <= 0) return null;
  const end = Math.max(0, Math.min(finiteOr(caption.end, 0), endLimit));
  let start = Math.max(0, Math.min(finiteOr(caption.start, 0), end));
  if (end - start < MIN_CAPTION_SECONDS) {
    start = Math.max(0, end - MIN_CAPTION_SECONDS);
  }
  return { text, start, end };
}

// Swap one caption in the list for an edited version. An out of
// range index or an edit with no text leaves the list untouched,
// so the panel never loses a caption by accident. Returns the same
// list when nothing changed, so the caller can tell.
export function updateCaption(captions, index, patch, editEnd) {
  const list = Array.isArray(captions) ? captions : [];
  if (index < 0 || index >= list.length) return list;
  const next = normaliseCaption({ ...list[index], ...patch }, editEnd);
  if (!next) return list;
  return list.map((c, i) => (i === index ? next : c));
}
