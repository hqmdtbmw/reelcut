// Editing text overlays: fix the words, the timing or where a line
// of text sits after it is added. A typo in a title or a line that
// lands at the wrong time should not mean deleting it and starting
// over. The maths lives here so it can be tested without a browser.

const MIN_OVERLAY_SECONDS = 0.5;
const DEFAULT_SIZE = 64;

function finiteOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

// Clean a text overlay up so it fits inside the edit. Trims the
// text, clamps the times into the edit, and keeps it at least half
// a second long where there is room. The place and the size carry
// through untouched. Returns null when there is no text left, or
// when there is no edit to fit it into.
export function normaliseTextOverlay(overlay, editEnd) {
  const text = typeof overlay?.text === "string" ? overlay.text.trim() : "";
  if (!text) return null;
  const endLimit = finiteOr(editEnd, 0);
  if (endLimit <= 0) return null;
  const end = Math.max(0, Math.min(finiteOr(overlay.end, 0), endLimit));
  let start = Math.max(0, Math.min(finiteOr(overlay.start, 0), end));
  if (end - start < MIN_OVERLAY_SECONDS) {
    start = Math.max(0, end - MIN_OVERLAY_SECONDS);
  }
  return {
    id: overlay.id,
    text,
    start,
    end,
    x: finiteOr(overlay.x, 0.5),
    y: finiteOr(overlay.y, 0.85),
    size: finiteOr(overlay.size, DEFAULT_SIZE),
  };
}

// Swap one text overlay in the list for an edited version. An out of
// range index or an edit with no text leaves the list untouched,
// so the panel never loses a line of text by accident. Returns the
// same list when nothing changed, so the caller can tell.
export function updateTextOverlay(overlays, index, patch, editEnd) {
  const list = Array.isArray(overlays) ? overlays : [];
  if (index < 0 || index >= list.length) return list;
  const next = normaliseTextOverlay({ ...list[index], ...patch }, editEnd);
  if (!next) return list;
  return list.map((o, i) => (i === index ? next : o));
}

// Find the named place (Top, Center, Bottom) for a pair of
// coordinates, so the edit form can open on the place the overlay
// already sits. Returns null when the coordinates match no named
// place, so the caller can fall back to its own default.
export function positionName(positions, x, y) {
  if (!positions || typeof positions !== "object") return null;
  for (const [name, pos] of Object.entries(positions)) {
    if (Math.abs(finiteOr(pos?.x, -1) - x) < 0.001 && Math.abs(finiteOr(pos?.y, -1) - y) < 0.001) {
      return name;
    }
  }
  return null;
}
