// exportSize.js: the export size choices.
//
// Two sizes, 720p and 1080p. The named height is the long side,
// so horizontal 1080p is 1920 by 1080 and vertical 1080p is 1080
// by 1920. A square export is the same on both sides, 1080 by
// 1080 at 1080p and 720 by 720 at 720p. Anything we do not
// recognise falls back to 1080p, so an old save or a typo still
// exports at the sharpest size, and an unknown orientation falls
// back to horizontal.

export const EXPORT_SIZES = ["720p", "1080p"];
export const DEFAULT_EXPORT_SIZE = "1080p";

export const ORIENTATIONS = ["horizontal", "vertical", "square"];
export const DEFAULT_ORIENTATION = "horizontal";

// The orientation to use, or horizontal when the value is
// missing or unknown.
export function normaliseOrientation(orientation) {
  return ORIENTATIONS.includes(orientation) ? orientation : DEFAULT_ORIENTATION;
}

// The size to use, or 1080p when the value is missing or unknown.
export function normaliseExportSize(size) {
  return EXPORT_SIZES.includes(size) ? size : DEFAULT_EXPORT_SIZE;
}

// The canvas size for an export. Vertical swaps the sides, so a
// vertical 720p export is 720 wide and 1280 tall. Square uses
// the short side for both, so a square 720p export is 720 by 720.
export function exportDimensions(orientation, size) {
  const picked = normaliseExportSize(size);
  const long = picked === "720p" ? 1280 : 1920;
  const short = picked === "720p" ? 720 : 1080;
  if (orientation === "vertical") return { width: short, height: long };
  if (orientation === "square") return { width: short, height: short };
  return { width: long, height: short };
}

// The bitrate for the recording, in bits per second. 720p gets
// about 5 Mbps, 1080p gets 8 Mbps.
export function exportBitrate(size) {
  return normaliseExportSize(size) === "720p" ? 5_000_000 : 8_000_000;
}
