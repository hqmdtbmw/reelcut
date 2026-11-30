// Subtitles: turn the captions into an SRT file, the plain text
// format every video player and editor understands. The maths lives
// here so it can be tested without a browser, and the app just
// downloads the text this builds.

// One time as an SRT timestamp: hours, minutes, seconds, then
// milliseconds after a comma. Rounds to the nearest millisecond.
export function srtTimestamp(seconds) {
  const total = Math.max(0, Math.round((Number(seconds) || 0) * 1000));
  const millis = total % 1000;
  const whole = Math.floor(total / 1000);
  const secs = whole % 60;
  const mins = Math.floor(whole / 60) % 60;
  const hours = Math.floor(whole / 3600);
  const pad = (n, size) => String(n).padStart(size, "0");
  return `${pad(hours, 2)}:${pad(mins, 2)}:${pad(secs, 2)},${pad(millis, 3)}`;
}

// The captions as SRT text, numbered in time order. A caption with
// no words, or with times that do not make sense, is left out rather
// than written as a broken entry. Returns an empty string when
// there is nothing to write.
export function captionsToSrt(captions) {
  const list = (Array.isArray(captions) ? captions : [])
    .filter((c) => c && typeof c.text === "string" && c.text.trim())
    .filter((c) => Number.isFinite(c.start) && Number.isFinite(c.end) && c.end > c.start)
    .map((c) => ({ text: c.text.trim(), start: c.start, end: c.end }))
    .sort((a, b) => a.start - b.start);
  if (!list.length) return "";
  return (
    list
      .map((c, i) => `${i + 1}\n${srtTimestamp(c.start)} --> ${srtTimestamp(c.end)}\n${c.text}`)
      .join("\n\n") + "\n"
  );
}

// The name the downloaded file gets.
export function srtFilename() {
  return "reelcut-captions.srt";
}
