// exportSize.js: the export size choices.
//
// Two sizes, 720p and 1080p. The named height is the long side,
// so horizontal 1080p is 1920 by 1080 and vertical 1080p is 1080
// by 1920. Anything we do not recognise falls back to 1080p, so
// an old save or a typo still exports at the sharpest size.

export const EXPORT_SIZES = ["720p", "1080p"];
export const DEFAULT_EXPORT_SIZE = "1080p";

// The size to use, or 1080p when the value is missing or unknown.
export function normaliseExportSize(size) {
  return EXPORT_SIZES.includes(size) ? size : DEFAULT_EXPORT_SIZE;
}

// The canvas size for an export. Vertical swaps the sides, so a
// vertical 720p export is 720 wide and 1280 tall.
export function exportDimensions(vertical, size) {
  const picked = normaliseExportSize(size);
  const long = picked === "720p" ? 1280 : 1920;
  const short = picked === "720p" ? 720 : 1080;
  return vertical ? { width: short, height: long } : { width: long, height: short };
}

// The bitrate for the recording, in bits per second. 720p gets
// about 5 Mbps, 1080p gets 8 Mbps.
export function exportBitrate(size) {
  return normaliseExportSize(size) === "720p" ? 5_000_000 : 8_000_000;
}
