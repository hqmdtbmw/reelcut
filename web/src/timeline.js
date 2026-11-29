// timeline.js: the timeline model the web app uses.
// This mirrors reelcut-core in Rust, function for function, so the
// app keeps working even before the WASM module loads. When the WASM
// module is ready the app uses the Rust code for silence detection.

import { pipsFromState } from "./pip.js";

export function makeClip(id, name, url, sourceDuration) {
  return {
    id,
    name,
    url,
    sourceDuration,
    sourceIn: 0,
    sourceOut: sourceDuration,
    speed: 1,
    volume: 1,
    muted: false,
    fadeIn: 0,
    fadeOut: 0,
    // Crossfade into this clip from the one before it, in seconds.
    // 0 means a straight cut. The join only counts when this clip
    // still sits right after the clip it faded in from, so a delete
    // or a reorder clears it instead of following the clip.
    transitionIn: 0,
    effects: { brightness: 100, contrast: 100, saturation: 100 },
  };
}

// Per-clip volume and mute. A muted clip keeps its volume, so
// unmuting brings the level straight back. The preview and the
// export both play the effective volume, never the raw one.

// Clamp a clip volume to the 0 to 1 range. Bad input falls back
// to full volume, the same way the music volume does.
export function clampClipVolume(volume) {
  if (!Number.isFinite(volume)) return 1;
  return Math.min(1, Math.max(0, volume));
}

// What a clip actually sounds like: 0 when it is muted, its
// volume otherwise. Old clips without a muted flag count as
// unmuted.
export function effectiveVolume(clip) {
  if (!clip) return 0;
  return clip.muted ? 0 : clampClipVolume(clip.volume);
}

// Set one clip's volume, leaving the rest alone. Setting the
// volume above zero also unmutes the clip, since dragging the
// slider up is how you turn a clip back on.
export function setClipVolume(clips, id, volume) {
  const next = clampClipVolume(volume);
  return clips.map((c) => {
    if (c.id !== id) return c;
    return { ...c, volume: next, muted: next > 0 ? false : c.muted };
  });
}

// Move one clip's volume up or down by a step, clamped to 0 to 1.
// Changing the volume unmutes the clip, unless the new volume is
// zero, in which case the mute flag stays as it is.
export function adjustClipVolume(clips, id, delta) {
  return clips.map((c) => {
    if (c.id !== id) return c;
    const next = clampClipVolume(clampClipVolume(c.volume) + delta);
    return { ...c, volume: next, muted: next > 0 ? false : c.muted };
  });
}

// Mute or unmute one clip, keeping its volume for later.
// With no third argument it mutes.
export function setClipMuted(clips, id, muted = true) {
  return clips.map((c) => {
    if (c.id !== id) return c;
    return { ...c, muted: Boolean(muted) };
  });
}

// Flip one clip's mute flag.
export function toggleClipMuted(clips, id) {
  return clips.map((c) => {
    if (c.id !== id) return c;
    return { ...c, muted: !c.muted };
  });
}

// Per-clip speed. The panel slider runs 0.25x to 4x, so the agent
// uses the same limits: a clip never runs slower than a quarter
// speed or faster than four times. Bad input falls back to normal
// speed, the same way the volume clamps fall back to full.
export const CLIP_SPEED_MIN = 0.25;
export const CLIP_SPEED_MAX = 4;
export const CLIP_SPEED_STEP = 0.25;

// Clamp one clip's speed to the 0.25x to 4x range.
export function clampClipSpeed(speed) {
  if (!Number.isFinite(speed)) return 1;
  return Math.min(CLIP_SPEED_MAX, Math.max(CLIP_SPEED_MIN, speed));
}

// Set one clip's speed, leaving the rest alone.
export function setClipSpeed(clips, id, speed) {
  const next = clampClipSpeed(speed);
  return clips.map((c) => (c.id === id ? { ...c, speed: next } : c));
}

// Move one clip's speed up or down by a step, clamped to the
// 0.25x to 4x range. The step matches the panel slider, so the
// agent and the slider agree on what a bit faster means.
export function adjustClipSpeed(clips, id, delta) {
  return clips.map((c) => {
    if (c.id !== id) return c;
    return { ...c, speed: clampClipSpeed(clampClipSpeed(c.speed) + delta) };
  });
}

// Colour effects. Each clip carries its own brightness, contrast and
// saturation, 0 to 200 percent, 100 is untouched. The preview applies
// them with a CSS filter on the video element, the export with
// ctx.filter when it draws each frame.

// Clamp one effect value to the 0 to 200 range. Bad input falls back
// to 100, the untouched value.
export function clampEffect(value) {
  if (!Number.isFinite(value)) return 100;
  return Math.min(200, Math.max(0, value));
}

// Fill in missing effect values and clamp the rest, so a clip loaded
// from an old save or a partial patch still has all three.
export function normaliseEffects(effects) {
  const e = effects || {};
  return {
    brightness: clampEffect(e.brightness),
    contrast: clampEffect(e.contrast),
    saturation: clampEffect(e.saturation),
  };
}

// The CSS filter string for a clip, or "none" when it is untouched.
// The same string works for canvas ctx.filter at export time.
export function clipFilter(clip) {
  const e = normaliseEffects(clip.effects);
  if (e.brightness === 100 && e.contrast === 100 && e.saturation === 100) return "none";
  return `brightness(${e.brightness}%) contrast(${e.contrast}%) saturate(${e.saturation}%)`;
}

// Set one or more effect values on a clip, leaving the rest alone.
export function setClipEffects(clips, id, patch) {
  return clips.map((c) => {
    if (c.id !== id) return c;
    return { ...c, effects: normaliseEffects({ ...normaliseEffects(c.effects), ...patch }) };
  });
}

// Move one effect value up or down by a step, clamped to 0 to 200.
export function adjustClipEffect(clips, id, key, delta) {
  return clips.map((c) => {
    if (c.id !== id) return c;
    const e = normaliseEffects(c.effects);
    return { ...c, effects: { ...e, [key]: clampEffect(e[key] + delta) } };
  });
}

// Crossfades. One clip dissolves into the next over the join
// between them, instead of a straight cut. The dissolve sits on
// the join itself: half of it runs over the end of the outgoing
// clip and half over the start of the incoming one, so the total
// length of the edit does not change. Both clips play through the
// window, so the dissolve blends two moving pictures instead of
// holding a still frame on one side. The clips sit back to back
// with no spare frames, so each side replays its edge seconds
// under the other clip: the incoming clip plays its first seconds
// before the join, the outgoing clip replays its last seconds
// after it. The edge seconds play twice, once under the other
// clip and once on their own, so the picture steps back at the
// join, where both sides sit at half strength. That is the honest
// limit of a dissolve without handles.

// The length a crossfade starts at when you add one, and the
// longest one allowed. A crossfade never runs longer than the
// shorter of the two clips it joins.
export const CROSSFADE_DEFAULT = 0.5;
export const CROSSFADE_MAX = 2;

// Clamp a crossfade length to something sane: at least 0, at most
// 2 seconds, and never longer than the shorter of the two clips.
// Bad input means no crossfade at all.
export function clampTransitionDuration(duration, leftDuration, rightDuration) {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  const cap = Math.min(CROSSFADE_MAX, leftDuration, rightDuration);
  if (!Number.isFinite(cap) || cap <= 0) return 0;
  return Math.min(duration, cap);
}

// The crossfade length for the join between two clips, in seconds.
// 0 when the incoming clip has no crossfade set, or when either
// clip is too short to hold one. A clip trimmed or sped up after
// the crossfade was set gets its dissolve shortened here, so the
// stored value never has to be rewritten.
export function transitionDuration(left, right) {
  if (!left || !right) return 0;
  const stored = Number.isFinite(right.transitionIn) ? right.transitionIn : 0;
  return clampTransitionDuration(stored, clipDuration(left), clipDuration(right));
}

// The opacity from a clip's own fade in and out at a point on the
// timeline. 1 through the middle, ramping at the ends. The clip
// must be packed, so it carries its start time.
export function clipFadeOpacity(clip, time) {
  if (!clip) return 1;
  let opacity = 1;
  const len = clipDuration(clip);
  if (clip.fadeIn > 0 && time - clip.start < clip.fadeIn) {
    opacity = Math.max(0, (time - clip.start) / clip.fadeIn);
  }
  if (clip.fadeOut > 0 && clip.start + len - time < clip.fadeOut) {
    opacity = Math.min(opacity, Math.max(0, (clip.start + len - time) / clip.fadeOut));
  }
  return opacity;
}

// The crossfade covering a point on the timeline, if there is one.
// Returns the two clips, how far through the dissolve that point
// is (0 at the start of the window, 1 at the end), the dissolve
// length and the join time. The window is centred on the join, so
// progress 0.5 is exactly the cut point.
export function crossfadeAtTime(packed, time) {
  for (let i = 1; i < packed.length; i += 1) {
    const left = packed[i - 1];
    const right = packed[i];
    const d = transitionDuration(left, right);
    if (d <= 0) continue;
    const join = right.start;
    const start = join - d / 2;
    const end = join + d / 2;
    if (time >= start && time < end) {
      return { left, right, progress: (time - start) / d, duration: d, join };
    }
  }
  return null;
}

// How loud the clip under the playhead sounds at a point on
// the timeline, as a share of its own volume. Outside a dissolve
// it is full volume. Inside one it follows the picture: the clip
// under the playhead sounds at its share of the dissolve, so the
// outgoing clip fades from full down to half as the join nears
// and the incoming one picks up from half to full after it. The
// two halves meet at half volume on the join, so the level never
// jumps, it dissolves the same way the picture does. The clips
// sit back to back with no spare frames, so the sound of the clip
// on the other side of the join is not there to mix in, which is
// why the dissolve dips to half at the join instead of staying
// flat. A clip with no dissolve at that point sounds at full.
export function crossfadeGainAtTime(packed, time) {
  const blend = crossfadeAtTime(packed, time);
  if (!blend) return 1;
  const clip = clipAtTime(packed, time);
  if (!clip) return 1;
  if (clip.id === blend.left.id) return 1 - blend.progress;
  if (clip.id === blend.right.id) return blend.progress;
  return 1;
}

// Which side of a dissolve a clip sits on, and the frame the
// other clip in the join shows at a point on the timeline. The
// other clip plays live through the window instead of holding a
// still frame. A clip on the left of the join dissolves into the
// next clip, so the other side plays the next clip's first
// seconds under it, from the start of the window to the join. A
// clip on the right dissolves out of the previous clip, so the
// other side replays the previous clip's last seconds under it,
// from the join to the end of the window. The two sides need
// different live frames, which is why the preview and the export
// keep one video element per side: a clip with a dissolve on both
// sides never has to swap a clip mid-dissolve and draw a stale
// frame. The time has to sit in the half of the window where the
// other clip shows, the first half for the next clip and the
// second half for the previous one, since that is the half the
// caller is drawing.
export function blendOtherClip(clip, blend, time) {
  if (!clip || !blend) return null;
  if (clip.id === blend.left.id) {
    const windowStart = blend.join - blend.duration / 2;
    return {
      other: blend.right,
      sourceTime: Math.min(
        Math.max(0, blend.right.sourceOut - 0.05),
        blend.right.sourceIn + Math.max(0, time - windowStart) * blend.right.speed,
      ),
      side: "left",
    };
  }
  if (clip.id === blend.right.id) {
    // The previous clip replays its last seconds, so it starts
    // half a dissolve before its last frame and reaches it at
    // the end of the window.
    const replayStart = Math.max(
      0,
      blend.left.sourceOut - (blend.duration / 2) * blend.left.speed,
    );
    return {
      other: blend.left,
      sourceTime: Math.min(
        Math.max(0, blend.left.sourceOut - 0.05),
        replayStart + Math.max(0, time - blend.join) * blend.left.speed,
      ),
      side: "right",
    };
  }
  return null;
}

// Set the crossfade into one clip from the one before it. The
// stored length is clamped to what the two clips allow right now:
// at most 2 seconds, and never longer than the shorter of the two
// clips on the join. A later trim or speed change still shortens
// the dissolve when the join is used, so the stored value is a
// ceiling, not a promise. A clip with no clip before it has no
// join, so it only gets the 0 to 2 second clamp.
export function setTransitionIn(clips, id, duration) {
  const idx = clips.findIndex((c) => c.id === id);
  if (idx === -1) return clips;
  const left = idx > 0 ? clips[idx - 1] : null;
  const right = clips[idx];
  const next = left
    ? clampTransitionDuration(duration, clipDuration(left), clipDuration(right))
    : Number.isFinite(duration)
      ? Math.min(CROSSFADE_MAX, Math.max(0, duration))
      : 0;
  return clips.map((c) => (c.id === id ? { ...c, transitionIn: next } : c));
}

// Put the same crossfade on every join: every clip but the first
// fades in from the one before it. Each join stores only what its
// own two clips allow, so a short clip gets a short dissolve.
export function setAllTransitionsIn(clips, duration) {
  return clips.map((c, i) => {
    if (i === 0) return { ...c, transitionIn: 0 };
    const next = clampTransitionDuration(duration, clipDuration(clips[i - 1]), clipDuration(c));
    return { ...c, transitionIn: next };
  });
}

// What a requested crossfade actually becomes on one join: the
// length that gets stored, and why it came up short, if it did.
// Replies should quote the stored length, since that is what the
// join really plays. A stored length of 0 means the clips were
// too short for any crossfade at all. `shortened` is true only
// when the clips themselves were too short; when the 2 second
// ceiling is what cut it short, `capped` is true instead, since
// the clips had room.
export function crossfadeStored(left, right, requested) {
  const seconds = clampTransitionDuration(requested, clipDuration(left), clipDuration(right));
  return {
    seconds,
    shortened: seconds > 0 && seconds < requested && seconds < CROSSFADE_MAX,
    capped: seconds > 0 && seconds < requested && seconds >= CROSSFADE_MAX,
  };
}

// What a requested crossfade becomes on every join at once: the
// length stored on each join, the shortest and longest real
// dissolve, and how many joins got one at all. A short clip
// stores a short dissolve, so the reply quotes these real
// lengths instead of the length asked for. `shortest` and
// `longest` only count joins that got a crossfade, so a join
// that stayed a straight cut does not drag them to 0.
export function crossfadeAllStored(clips, requested) {
  const stored = setAllTransitionsIn(clips, requested);
  const lengths = stored.slice(1).map((c) => c.transitionIn);
  const added = lengths.filter((d) => d > 0);
  return {
    lengths,
    shortest: added.length ? Math.min(...added) : 0,
    longest: added.length ? Math.max(...added) : 0,
    addedCount: added.length,
    joinCount: lengths.length,
    allSame:
      lengths.length > 0 && lengths[0] > 0 && lengths.every((d) => d === lengths[0]),
  };
}

// Take every crossfade out, back to straight cuts.
export function clearAllTransitionsIn(clips) {
  return clips.map((c) => ({ ...c, transitionIn: 0 }));
}

// The base id of a clip, with any split suffix stripped, so a
// piece of a clip still counts as that clip. "clip-1-s2" and
// "clip-1-b" both sit on "clip-1".
function baseOf(id) {
  return String(id).replace(/(-b|-s\d+)+$/, "");
}

// Keep a crossfade only while the clip it fades in from is still
// the clip on its left. A delete, a cut or a reorder gives a clip
// a new neighbour, and the old dissolve belongs to the old join,
// so it goes away instead of following the clip. A split piece
// still counts as the clip it was cut from, so splitting the clip
// before a crossfade keeps the dissolve on the join. Clips that
// never had a crossfade are left alone.
export function pruneTransitions(oldClips, newClips) {
  const oldPacked = packClips(oldClips);
  const newPacked = packClips(newClips);
  const oldLeft = new Map();
  oldPacked.forEach((c, i) => oldLeft.set(c.id, i > 0 ? oldPacked[i - 1].id : null));
  return newPacked.map((c, i) => {
    const out = stripStart(c);
    if (!c.transitionIn) return out;
    const prevId = i > 0 ? newPacked[i - 1].id : null;
    const was = oldLeft.has(c.id) ? oldLeft.get(c.id) : undefined;
    const same =
      (was === null && prevId === null) ||
      (was != null &&
        prevId != null &&
        (prevId === was || baseOf(prevId) === baseOf(was)));
    return same ? out : { ...out, transitionIn: 0 };
  });
}

export function clipDuration(clip) {
  const len = Math.max(0, clip.sourceOut - clip.sourceIn);
  return clip.speed > 0 ? len / clip.speed : len;
}

// Pack clips back to back and return a new array with start times set.
export function packClips(clips) {
  let t = 0;
  return clips.map((clip) => {
    const next = { ...clip, start: t };
    t += clipDuration(next);
    return next;
  });
}

export function totalDuration(clips) {
  return packClips(clips).reduce((max, c) => Math.max(max, c.start + clipDuration(c)), 0);
}

export function clipAtTime(clips, time) {
  const packed = packClips(clips);
  return packed.find((c) => time >= c.start && time < c.start + clipDuration(c)) || null;
}

export function trimClip(clips, id, newIn, newOut) {
  return clips.map((c) => {
    if (c.id !== id) return c;
    const sourceIn = Math.max(0, newIn);
    const sourceOut = Math.max(sourceIn, newOut);
    return { ...c, sourceIn, sourceOut };
  });
}

// Trim a clip to the playhead. "start" drops everything before the
// playhead in the clip, "end" drops everything after it. Returns
// null when there is nothing to trim: no such clip, the playhead
// sits outside the clip, or less than a tenth of a second would be
// left. Otherwise it returns the new clips plus the range that was
// cut out, so the caller can move the captions, text overlays,
// audio track and overlays with it, the same way the other cuts do.
// A sped up clip counts its source seconds at its speed, so the
// trim lands on the frame under the playhead.
export function trimClipToPlayhead(clips, id, playhead, side) {
  const packed = packClips(clips);
  const idx = packed.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  if (side !== "start" && side !== "end") return null;
  const clip = packed[idx];
  const start = clip.start;
  const end = start + clipDuration(clip);
  if (playhead <= start || playhead >= end) return null;
  const speed = clip.speed > 0 ? clip.speed : 1;
  const cutSource = clip.sourceIn + (playhead - start) * speed;
  let next;
  let range;
  if (side === "start") {
    if ((clip.sourceOut - cutSource) / speed < 0.1) return null;
    next = { ...clip, sourceIn: cutSource };
    range = { start, end: playhead };
  } else {
    if ((cutSource - clip.sourceIn) / speed < 0.1) return null;
    next = { ...clip, sourceOut: cutSource };
    range = { start: playhead, end };
  }
  const out = [...packed];
  out[idx] = next;
  return { clips: out.map(stripStart), range };
}

// Split ids stay short no matter how many times a clip is cut.
// The first half keeps the clip id, the second half gets the base
// id plus a split number, so splitting a split clip gives
// "clip-1-s2" instead of "clip-1-b-b". The number is the lowest
// one not already used on the timeline, so ids stay unique even
// when a clip is split again and again. Old ids ending in "-b"
// count as split ids too, so a clip saved by the old scheme gets
// a clean number the next time it is cut.
export function splitSecondId(id, usedIds) {
  const base = String(id).replace(/(-b|-s\d+)+$/, "");
  let n = 1;
  while (usedIds.has(`${base}-s${n}`)) n += 1;
  return `${base}-s${n}`;
}

// Keep the selection pointing at a real clip after a split or a
// cut. Splitting a selected clip gives the second half a new id,
// and a cut can drop the first half or the whole clip, so the old
// id can point at nothing and the panel goes blank. This follows
// the pieces the selected clip became: if only one survives, that
// one is the selection; if both survive, the one under the given
// time wins, which is the second half when the cut sits exactly
// on the playhead; if none survive, the selection clears. A clip
// the edit did not touch keeps its id, and no selection stays no
// selection. Pieces are found by id: the old id, or a new id off
// the same base, since a split numbers the second half off the
// base id. Timed items (audio clips, overlays) carry their own
// start and duration, video clips are packed back to back to find
// where each piece sits.
export function followSelection(oldItems, newItems, selectedId, atTime) {
  if (selectedId == null) return null;
  if (!oldItems.some((c) => c.id === selectedId)) return selectedId;
  const oldIds = new Set(oldItems.map((c) => c.id));
  const base = String(selectedId).replace(/(-b|-s\d+)+$/, "");
  const isPiece = (c) =>
    c.id === selectedId ||
    (!oldIds.has(c.id) && String(c.id).replace(/(-b|-s\d+)+$/, "") === base);
  const pieces = newItems.filter(isPiece);
  if (!pieces.length) return null;
  if (pieces.length === 1) return pieces[0].id;
  const timed =
    pieces[0] && typeof pieces[0].start === "number" && typeof pieces[0].duration === "number"
      ? pieces.map((c) => ({ id: c.id, start: c.start, end: c.start + c.duration }))
      : packClips(newItems)
          .filter(isPiece)
          .map((c) => ({ id: c.id, start: c.start, end: c.start + clipDuration(c) }));
  const under = timed.find((c) => atTime >= c.start && atTime < c.end);
  return under ? under.id : timed[0].id;
}

export function splitClip(clips, id, at) {
  const packed = packClips(clips);
  const idx = packed.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  const clip = packed[idx];
  const end = clip.start + clipDuration(clip);
  if (at <= clip.start || at >= end) return null;
  const cutSource = clip.sourceIn + (at - clip.start) * clip.speed;
  const first = { ...clip, sourceOut: cutSource };
  const second = {
    ...clip,
    id: splitSecondId(clip.id, new Set(packed.map((c) => c.id))),
    sourceIn: cutSource,
    sourceOut: clip.sourceOut,
    fadeIn: 0,
    // The join between the two halves is a straight cut. The
    // dissolve into the next clip stays on the second half, since
    // it is the piece that still touches that clip.
    transitionIn: 0,
  };
  const out = [...packed];
  out[idx] = first;
  out.splice(idx + 1, 0, second);
  return out.map(({ start, ...rest }) => rest);
}

export function deleteClip(clips, id) {
  // Deleting a clip gives the clip after it a new neighbour, so
  // the dissolve that joined it to the deleted clip goes away.
  return pruneTransitions(clips, clips.filter((c) => c.id !== id));
}

// Copy a clip and put the copy right after the original, so a
// shot can be repeated without re-importing it. The copy keeps
// the trim, speed, volume, mute flag, fades and colour effects,
// and its name gets " (copy)" so the two can be told apart. The
// join between the original and the copy is a straight cut, the
// same as splitting a clip, and a dissolve into the clip after
// the original stays on that clip, since it still follows a piece
// of the same clip. The copy gets a fresh id numbered off the
// original, so it never collides with another clip. An unknown id
// or an empty list comes back unchanged.
export function duplicateClip(clips, id) {
  const idx = clips.findIndex((c) => c.id === id);
  if (idx === -1) return clips;
  const original = clips[idx];
  const used = new Set(clips.map((c) => c.id));
  const copy = {
    ...original,
    effects: { ...original.effects },
    id: splitSecondId(original.id, used),
    name: `${original.name} (copy)`,
    transitionIn: 0,
  };
  const out = [...clips];
  out.splice(idx + 1, 0, copy);
  return pruneTransitions(clips, out);
}

export function moveClip(clips, id, newIndex) {
  const idx = clips.findIndex((c) => c.id === id);
  if (idx === -1 || newIndex < 0 || newIndex >= clips.length) return clips;
  const out = [...clips];
  const [clip] = out.splice(idx, 1);
  out.splice(newIndex, 0, clip);
  // Reordering gives clips new neighbours, so a dissolve that
  // joined two clips that no longer sit together goes away.
  return pruneTransitions(clips, out);
}

// Cut a time range out of the edit. Clips overlapping the range are
// trimmed or split, and the timeline closes up.
export function cutRange(clips, start, end) {
  if (end <= start) return clips;
  const packed = packClips(clips);
  const used = new Set(packed.map((c) => c.id));
  const out = [];
  for (const clip of packed) {
    const clipStart = clip.start;
    const clipEnd = clip.start + clipDuration(clip);
    if (clipEnd <= start || clipStart >= end) {
      out.push(stripStart(clip));
      continue;
    }
    if (start <= clipStart && end >= clipEnd) {
      continue;
    }
    if (start <= clipStart) {
      const cutSource = clip.sourceIn + (end - clipStart) * clip.speed;
      out.push(stripStart({ ...clip, sourceIn: cutSource }));
      continue;
    }
    if (end >= clipEnd) {
      const cutSource = clip.sourceIn + (start - clipStart) * clip.speed;
      out.push(stripStart({ ...clip, sourceOut: cutSource }));
      continue;
    }
    const cutIn = clip.sourceIn + (start - clipStart) * clip.speed;
    const cutOut = clip.sourceIn + (end - clipStart) * clip.speed;
    out.push(stripStart({ ...clip, sourceOut: cutIn }));
    const secondId = splitSecondId(clip.id, used);
    used.add(secondId);
    // The join between the two halves is a straight cut, the
    // same as a split. The dissolve into the next clip stays on
    // the second half, since it still touches that clip.
    out.push(stripStart({ ...clip, id: secondId, sourceIn: cutOut, transitionIn: 0 }));
  }
  // A cut can drop a whole clip, so the clip after it gets a new
  // neighbour and the dissolve that joined it to the dropped clip
  // goes away.
  return pruneTransitions(clips, out);
}

// Keep only the first target seconds of the edit. Clips past the
// target go, the clip straddling it is trimmed to end on the target.
export function cutdown(clips, target) {
  if (target <= 0) return clips;
  const packed = packClips(clips);
  const out = [];
  for (const clip of packed) {
    const end = clip.start + clipDuration(clip);
    if (clip.start >= target) continue;
    if (end > target) {
      const cutSource = clip.sourceIn + (target - clip.start) * clip.speed;
      out.push(stripStart({ ...clip, sourceOut: cutSource }));
      continue;
    }
    out.push(stripStart(clip));
  }
  return out;
}

function stripStart(clip) {
  const { start, ...rest } = clip;
  return rest;
}

// Find silent ranges in amplitude samples. Samples are absolute
// amplitudes from 0 to 1, taken at sampleRate samples per second.
export function detectSilence(samples, sampleRate, threshold = 0.05, minSilenceMs = 500) {
  if (!samples.length || sampleRate <= 0) return [];
  const minLen = Math.max(1, Math.floor((minSilenceMs / 1000) * sampleRate));
  const ranges = [];
  let runStart = null;
  for (let i = 0; i < samples.length; i += 1) {
    const silent = Math.abs(samples[i]) < threshold;
    if (silent && runStart === null) runStart = i;
    else if (!silent && runStart !== null) {
      if (i - runStart >= minLen) {
        ranges.push({ start: runStart / sampleRate, end: i / sampleRate });
      }
      runStart = null;
    }
  }
  if (runStart !== null && samples.length - runStart >= minLen) {
    ranges.push({ start: runStart / sampleRate, end: samples.length / sampleRate });
  }
  return ranges;
}

// Group recognised words into caption lines. A new line starts on a
// gap over 0.8 seconds or after 7 words.
export function captionsFromWords(words) {
  const captions = [];
  let current = [];
  const flush = () => {
    if (!current.length) return;
    captions.push({
      text: current.map((w) => w.text).join(" "),
      start: current[0].start,
      end: current[current.length - 1].end,
    });
    current = [];
  };
  for (const word of words) {
    const last = current[current.length - 1];
    const gap = last ? word.start - last.end : 0;
    if (current.length && (gap > 0.8 || current.length >= 7)) flush();
    current.push(word);
  }
  flush();
  return captions;
}

// Find the boring parts of an edit from its captions: the long gaps
// where nobody says anything. A gap only counts when it is longer
// than minGap seconds. Each cut leaves `keep` seconds of breathing
// room on both sides so the edit does not sound chopped. The dead
// air before the first caption and after the last one counts too.
export function boringRanges(captions, total, minGap = 3, keep = 0.5) {
  const lines = [...captions].sort((a, b) => a.start - b.start);
  const ranges = [];
  const add = (start, end) => {
    if (end > start) ranges.push({ start, end });
  };
  let prevEnd = 0;
  for (const line of lines) {
    if (line.start - prevEnd > minGap) {
      add(prevEnd + keep, line.start - keep);
    }
    prevEnd = Math.max(prevEnd, line.end);
  }
  if (lines.length && total > 0 && total - prevEnd > minGap) {
    add(prevEnd + keep, total - keep);
  }
  return ranges;
}

// Move timed items (captions, overlays) to match a timeline with
// ranges cut out of it. An item that sat fully inside a cut range
// goes away, one that straddled a cut gets shorter.
export function shiftTimedItems(items, ranges) {
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  const cutBefore = (t) => {
    let cut = 0;
    for (const r of sorted) {
      if (r.start >= t) break;
      cut += Math.min(r.end, t) - r.start;
    }
    return cut;
  };
  const out = [];
  for (const item of items) {
    const start = item.start - cutBefore(item.start);
    const end = item.end - cutBefore(item.end);
    if (end <= start) continue;
    out.push({ ...item, start, end });
  }
  return out;
}

// Make room for a clip that was inserted into the edit, like a
// duplicated clip landing after the original. Timed items starting
// at or after the insert point move later by the inserted length,
// so a caption still sits over the picture it belonged to. One
// straddling the insert point keeps its start and gets longer by
// the same amount, so it still ends over the same picture, and
// anything fully before it stays exactly where it is. This is the
// mirror of shiftTimedItems: a cut pulls later items earlier, an
// insert pushes them later.
export function insertTimedItems(items, at, duration) {
  if (!items.length || !(duration > 0)) return items;
  return items.map((item) => {
    if (item.start >= at) {
      return { ...item, start: item.start + duration, end: item.end + duration };
    }
    if (item.end > at) {
      return { ...item, end: item.end + duration };
    }
    return item;
  });
}

// The edges a reorder cuts the timeline at: the edges of the clip
// that moved and the edges of where it landed. An item crossing one
// of these edges is split there first, so each piece sits in one
// stretch of the old timeline and moves as one piece.
function moveBoundaries(oldStart, oldEnd, newStart) {
  const len = oldEnd - oldStart;
  const bounds = [oldStart, oldEnd, newStart, newStart + len];
  return [...new Set(bounds)].sort((a, b) => a - b);
}

// Where one point on the old timeline lands after a reorder. A
// point inside the moved clip travels with it, a point in the
// stretch the clip crossed shifts the other way by the clip's
// length, and a point anywhere else stays put. The end of the moved
// clip and the start of the crossed stretch share a point, so a
// caller must map a piece by its start, never by its end: the end
// of the moved clip lands at the far end of where it moved to, not
// at the start of the stretch it left behind.
function movePoint(t, oldStart, oldEnd, newStart) {
  const len = oldEnd - oldStart;
  const delta = newStart - oldStart;
  if (t >= oldStart && t < oldEnd) return t + delta;
  if (delta > 0 && t >= oldEnd && t < newStart + len) return t - len;
  if (delta < 0 && t >= newStart && t < oldStart) return t + len;
  return t;
}

// Split one timed interval at every reorder boundary inside it,
// then move each piece to where its stretch of the timeline went.
// A piece is mapped by its start, since the map jumps at the
// boundaries, and the piece keeps its length. Pieces that end up
// with no length go away, and the pieces come back in timeline
// order, since a piece that travelled with the moved clip can land
// after a piece that shifted the other way.
function moveIntervalPieces(start, end, oldStart, oldEnd, newStart) {
  const bounds = moveBoundaries(oldStart, oldEnd, newStart).filter(
    (b) => b > start && b < end,
  );
  const cuts = [start, ...bounds, end];
  const out = [];
  for (let i = 0; i < cuts.length - 1; i += 1) {
    const pieceStart = cuts[i];
    const pieceEnd = cuts[i + 1];
    if (pieceEnd <= pieceStart) continue;
    const shift = movePoint(pieceStart, oldStart, oldEnd, newStart) - pieceStart;
    out.push([pieceStart + shift, pieceEnd + shift]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

// Move timed items (captions, text overlays) to match a reorder.
// An item sitting on the moved clip travels with it, one in the
// stretch the clip crossed shifts the other way by the clip's
// length, and the rest stay put. An item straddling the edge of the
// moved clip splits in two, the same way a cut splits an audio clip
// or an overlay, so each half stays over the picture it belonged to
// instead of stretching across the join. Both halves keep the same
// text, since they are the same words, just sitting over two
// different shots now.
export function moveTimedItems(items, oldStart, oldEnd, newStart) {
  if (!items.length || !(oldEnd > oldStart) || newStart === oldStart) return items;
  const out = [];
  for (const item of items) {
    for (const [start, end] of moveIntervalPieces(
      item.start,
      item.end,
      oldStart,
      oldEnd,
      newStart,
    )) {
      out.push({ ...item, start, end });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

// Undo and redo. A history entry is a snapshot of the whole edit:
// the clips, the text overlays, the captions, the audio track and
// the music. Snapshots copy the clip and overlay objects, but the
// music file itself is shared by reference, since it is never
// changed in place. The history keeps the last 50 edits, old ones
// drop off the front.

export const HISTORY_LIMIT = 50;

// A plain snapshot of the edit, safe to store and restore later.
// Old snapshots without an audio track still restore fine, and
// old snapshots with a single picture in picture clip under `pip`
// come back as a one-item list, so nothing is lost.
export function snapshotState(state) {
  return {
    clips: state.clips.map((c) => ({ ...c, effects: { ...c.effects } })),
    overlays: state.overlays.map((o) => ({ ...o })),
    captions: state.captions.map((c) => ({ ...c })),
    audioClips: (state.audioClips || []).map((c) => ({ ...c })),
    music: state.music ? { ...state.music } : null,
    pips: pipsFromState(state),
  };
}

export function makeHistory() {
  return { past: [], future: [] };
}

// Record the state before an edit. A new edit wipes the redo stack,
// since redo only makes sense until you do something different.
export function pushHistory(history, state) {
  const past = [...history.past, state];
  if (past.length > HISTORY_LIMIT) {
    past.splice(0, past.length - HISTORY_LIMIT);
  }
  return { past, future: [] };
}

// Step back one edit. Returns null when there is nothing to undo.
// The state you pass in is the current one, it becomes the first
// redo entry, so redo can bring it back.
export function undoHistory(history, current) {
  if (!history.past.length) return null;
  const past = [...history.past];
  const state = past.pop();
  return { history: { past, future: [current, ...history.future] }, state };
}

// Step forward one edit. Returns null when there is nothing to redo.
export function redoHistory(history, current) {
  if (!history.future.length) return null;
  const [state, ...future] = history.future;
  return { history: { past: [...history.past, current], future }, state };
}

export function canUndo(history) {
  return history.past.length > 0;
}

export function canRedo(history) {
  return history.future.length > 0;
}

// Timeline zoom. Zoom only changes how wide the timeline draws,
// never the clips or their times. The scale is pixels per second:
// 4 shows a long edit at a glance, 200 pulls right in to trim a
// frame. 40 is the everyday scale, wide enough to read clip names
// without scrolling sideways on a short edit.

export const TIMELINE_ZOOM_MIN = 4;
export const TIMELINE_ZOOM_MAX = 200;
export const TIMELINE_ZOOM_DEFAULT = 40;
export const TIMELINE_ZOOM_STEP = 1.25;

// Clamp a zoom level to the 4 to 200 range. Bad input falls back
// to the default, the same way the volume clamps fall back to full.
export function clampZoom(zoom) {
  if (!Number.isFinite(zoom)) return TIMELINE_ZOOM_DEFAULT;
  return Math.min(TIMELINE_ZOOM_MAX, Math.max(TIMELINE_ZOOM_MIN, zoom));
}

// One step closer, a quarter wider each time, stopping at 200.
export function zoomIn(zoom) {
  return clampZoom(clampZoom(zoom) * TIMELINE_ZOOM_STEP);
}

// One step further out, a quarter narrower each time, stopping at 4.
export function zoomOut(zoom) {
  return clampZoom(clampZoom(zoom) / TIMELINE_ZOOM_STEP);
}

// How wide a stretch of time draws at this zoom, in pixels.
export function secondsToPixels(seconds, zoom) {
  return Math.max(0, seconds) * clampZoom(zoom);
}

// How much time a stretch of pixels covers at this zoom.
export function pixelsToSeconds(pixels, zoom) {
  return Math.max(0, pixels) / clampZoom(zoom);
}

// How wide the whole timeline draws, in pixels, clips only.
// The tracks add their own padding on top of this.
export function timelineWidth(totalSeconds, zoom) {
  return secondsToPixels(totalSeconds, zoom);
}

// Keyboard shortcuts. The event can be a real KeyboardEvent or a
// plain object with the same fields, which keeps it testable.
// Returns "play", "split", "delete", "undo", "redo", "zoomIn",
// "zoomOut" or null.
// Shortcuts stay quiet while you type in a field, and Space on a
// focused button is left alone so the button still works.
export function shortcutForEvent(event) {
  const target = event.target || {};
  const tag = typeof target.tagName === "string" ? target.tagName.toLowerCase() : "";
  if (tag === "input" || tag === "textarea" || tag === "select" || target.isContentEditable) {
    return null;
  }
  const mod = event.ctrlKey || event.metaKey;
  if (mod && !event.shiftKey && (event.key === "z" || event.key === "Z")) return "undo";
  if (mod && (event.key === "y" || event.key === "Y")) return "redo";
  if (mod && event.shiftKey && (event.key === "z" || event.key === "Z")) return "redo";
  if (mod) return null;
  if (event.key === " " || event.key === "Spacebar") {
    if (tag === "button") return null;
    return "play";
  }
  // Plus zooms the timeline in, minus zooms it out. Equals counts
  // as plus, since it shares the key on most keyboards.
  if (event.key === "+" || event.key === "=") return "zoomIn";
  if (event.key === "-" || event.key === "_") return "zoomOut";
  if (event.key === "s" || event.key === "S") return "split";
  if (event.key === "Delete" || event.key === "Backspace") return "delete";
  return null;
}

export function formatTime(seconds) {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const rest = (s % 60).toFixed(1).padStart(4, "0");
  return `${m}:${rest}`;
}

// Background music helpers. A music track loops to fill the edit, so
// a short song can cover a long video and a long song is trimmed.

// Clamp a music volume to the 0 to 1 range. Bad input falls back to full.
export function clampMusicVolume(volume) {
  if (!Number.isFinite(volume)) return 1;
  return Math.min(1, Math.max(0, volume));
}

// How many full plays of a track it takes to cover an edit of a given
// length. Zero when either length is missing.
export function musicLoops(trackDuration, editDuration) {
  if (trackDuration <= 0 || editDuration <= 0) return 0;
  return Math.ceil(editDuration / trackDuration);
}

// How much of the track plays on its last, partial loop. When the track
// is longer than the edit, the whole edit is the first loop, so the
// answer is the edit length.
export function musicLastLoopLength(trackDuration, editDuration) {
  if (trackDuration <= 0 || editDuration <= 0) return 0;
  const loops = musicLoops(trackDuration, editDuration);
  return editDuration - (loops - 1) * trackDuration;
}

// The audio track. Voiceover, sound effects or a second music bed,
// each clip sitting at a chosen point on the timeline. A clip has a
// start in timeline seconds, a duration, a volume from 0 to 1 and a
// mute flag, the same shape the video clips and the music use, so
// the preview and the export can treat them all the same way.

// Make one audio clip. The start and duration are clamped to zero
// or more, the volume to the 0 to 1 range. sourceIn is where in the
// file the clip starts, so a clip trimmed from the left picks up
// partway through its file instead of starting over. Old clips
// without one count as starting at the beginning.
export function makeAudioClip(id, name, url, start, duration, volume = 1, sourceIn = 0) {
  return {
    id,
    name,
    url,
    start: Math.max(0, start || 0),
    duration: Math.max(0, duration || 0),
    volume: clampAudioVolume(volume),
    muted: false,
    sourceIn: Math.max(0, sourceIn || 0),
  };
}

// Where in its file an audio clip starts. Clips saved before the
// offset existed have none, so they count as starting at zero.
export function audioClipSourceIn(clip) {
  if (!clip || !Number.isFinite(clip.sourceIn)) return 0;
  return Math.max(0, clip.sourceIn);
}

// Clamp an audio clip volume to the 0 to 1 range. Bad input falls
// back to full volume, the same way the clip and music volumes do.
export function clampAudioVolume(volume) {
  if (!Number.isFinite(volume)) return 1;
  return Math.min(1, Math.max(0, volume));
}

// Add an audio clip to the track, keeping the track in timeline
// order so the track row reads left to right.
export function addAudioClip(clips, clip) {
  return [...clips, clip].sort((a, b) => a.start - b.start);
}

// Take one audio clip off the track.
export function removeAudioClip(clips, id) {
  return clips.filter((c) => c.id !== id);
}

// The clips sounding at a point in time. More than one can be
// active at once, when clips overlap on the track.
export function audioClipsAtTime(clips, time) {
  return clips.filter((c) => time >= c.start && time < c.start + c.duration);
}

// Set one audio clip's volume, leaving the rest alone. Setting the
// volume above zero also unmutes the clip, since dragging the
// slider up is how you turn a clip back on.
export function setAudioClipVolume(clips, id, volume) {
  const next = clampAudioVolume(volume);
  return clips.map((c) => {
    if (c.id !== id) return c;
    return { ...c, volume: next, muted: next > 0 ? false : c.muted };
  });
}

// Mute or unmute one audio clip, keeping its volume for later.
// With no third argument it mutes.
export function setAudioClipMuted(clips, id, muted = true) {
  return clips.map((c) => {
    if (c.id !== id) return c;
    return { ...c, muted: Boolean(muted) };
  });
}

// Flip one audio clip's mute flag.
export function toggleAudioClipMuted(clips, id) {
  return clips.map((c) => {
    if (c.id !== id) return c;
    return { ...c, muted: !c.muted };
  });
}

// Split audio clips at a point on the timeline, the same way a
// video split cuts a clip in two. A clip straddling the split point
// becomes two clips: the first keeps its start and source offset,
// the second starts at the split point and resumes from the file
// position the first half reached, worked out at the video speed
// under it, so the words carry on where they left off instead of
// starting over. Clips fully before or after the point are
// untouched, and volume, mute flag and name survive on both halves.
// Splitting changes nothing about how the track sounds, it just
// lets the two halves move on their own afterwards. With nothing
// straddling the point the track comes back as it was.
export function splitAudioClips(clips, at, videoClips) {
  if (!clips.length) return clips;
  const used = new Set(clips.map((c) => c.id));
  let changed = false;
  const out = [];
  for (const clip of clips) {
    const end = clip.start + clip.duration;
    if (at <= clip.start || at >= end) {
      out.push(clip);
      continue;
    }
    changed = true;
    const first = { ...clip, duration: at - clip.start };
    const secondId = splitSecondId(clip.id, used);
    used.add(secondId);
    const second = {
      ...clip,
      id: secondId,
      start: at,
      duration: end - at,
      sourceIn: audioFileOffset(clip, videoClips, at),
    };
    out.push(first, second);
  }
  return changed ? out : clips;
}

// Move audio clips to match a timeline with ranges cut out of it.
// A clip that sat fully inside a cut range goes away, one that
// straddled a cut is split in two, so the part after the cut
// resumes from the right spot in its file instead of playing
// straight through the removed bit, and the rest shift earlier by
// the cut time. A clip whose start sat inside a cut range loses its
// left end, and the file seconds that left end used up move into the
// source offset, so the clip resumes partway through its file
// instead of starting over. The offset is worked out at the video
// speed under the cut part, the same way the preview seeks, so a
// trimmed bit under a sped up clip counts double. Pass the video
// clips when you have them, so the speed is known; without them
// the trim counts at normal speed.
export function shiftAudioClips(clips, ranges, videoClips) {
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  const cutBefore = (t) => {
    let cut = 0;
    for (const r of sorted) {
      if (r.start >= t) break;
      cut += Math.min(r.end, t) - r.start;
    }
    return cut;
  };
  const out = [];
  for (const clip of clips) {
    // Split the clip at every cut boundary inside it first, so a
    // clip straddling a cut becomes two clips and the part after the
    // cut resumes from the right spot in its file, instead of one
    // clip playing straight through the removed bit.
    let pieces = [clip];
    for (const r of sorted) {
      pieces = splitAudioClips(pieces, r.start, videoClips);
      pieces = splitAudioClips(pieces, r.end, videoClips);
    }
    for (const piece of pieces) {
      const start = piece.start - cutBefore(piece.start);
      const end = piece.start + piece.duration - cutBefore(piece.start + piece.duration);
      if (end <= start) continue;
      let sourceIn = audioClipSourceIn(piece);
      const containing = sorted.find((r) => piece.start >= r.start && piece.start < r.end);
      if (containing) {
        // The clip resumes where the cut ends, so its new source
        // offset is the file position at that point, which already
        // counts from the old offset.
        sourceIn = audioFileOffset(piece, videoClips, containing.end);
      }
      out.push({ ...piece, start, duration: end - start, sourceIn });
    }
  }
  return out;
}

// Make room on the audio track for a clip that was inserted into
// the edit, like a duplicated clip landing after the original. A
// clip starting at or after the insert point moves later by the
// inserted length, and one straddling the point is split in two
// first, so the part after the point resumes from the right spot
// in its file instead of playing straight through the inserted
// clip. The offset is worked out at the video speed under the
// split point, the same way the preview seeks, so a split under a
// sped up clip counts double. Pass the video clips from before
// the insert, so the speed is known; without them the trim counts
// at normal speed. This is the mirror of shiftAudioClips: a cut
// pulls later clips earlier, an insert pushes them later.
export function insertAudioClips(clips, at, duration, videoClips) {
  if (!clips.length || !(duration > 0)) return clips;
  const pieces = splitAudioClips(clips, at, videoClips);
  return pieces.map((clip) =>
    clip.start >= at ? { ...clip, start: clip.start + duration } : clip,
  );
}

// Move audio clips to match a reorder, the same way the captions
// move. A clip sitting on the moved clip travels with it, one in
// the stretch the clip crossed shifts the other way by the clip's
// length, and the rest stay put. A clip straddling the edge of the
// moved clip is split there first, so the part after the edge
// resumes from the right spot in its file, the same way the cut
// helpers split it. Pass the video clips from before the move, so
// the split counts the speed under it; without them the trim counts
// at normal speed. This is the mirror of shiftAudioClips and
// insertAudioClips: a cut pulls later clips earlier, an insert
// pushes them later, a reorder swaps the two stretches.
export function moveAudioClips(clips, oldStart, oldEnd, newStart, videoClips) {
  if (!clips.length || !(oldEnd > oldStart) || newStart === oldStart) return clips;
  const bounds = moveBoundaries(oldStart, oldEnd, newStart);
  const out = [];
  for (const clip of clips) {
    let pieces = [clip];
    for (const b of bounds) {
      pieces = splitAudioClips(pieces, b, videoClips);
    }
    for (const piece of pieces) {
      const shift = movePoint(piece.start, oldStart, oldEnd, newStart) - piece.start;
      out.push({ ...piece, start: piece.start + shift });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

// Keep only the first target seconds of the audio track. Clips past
// the target go, the clip straddling it ends on the target.
export function cutdownAudioClips(clips, target) {
  if (target <= 0) return clips;
  const out = [];
  for (const clip of clips) {
    const end = clip.start + clip.duration;
    if (clip.start >= target) continue;
    if (end > target) {
      out.push({ ...clip, duration: target - clip.start });
      continue;
    }
    out.push(clip);
  }
  return out;
}

// Rate matched audio. When a clip runs at 2x, the words on the
// audio track have to run at 2x too, or the voiceover gets cut off
// halfway through. The video element already does this for the
// sound baked into a clip, since its playbackRate follows the clip
// speed. The audio track needs the same treatment, and it needs
// two things: the rate to play at right now, and where in its file
// that lands, since a timeline second is no longer a file second
// once a clip is sped up or slowed down.

// A speed as a real playback rate. Bad input falls back to normal
// speed, the same way the volume clamps fall back to full.
export function clampSpeed(speed) {
  if (!Number.isFinite(speed) || speed <= 0) return 1;
  return speed;
}

// The rate the audio track should play at, at a point on the
// timeline: the speed of the video clip under the playhead. No
// clip there, or no clips at all, means normal speed.
export function audioRateAtTime(videoClips, time) {
  const clip = clipAtTime(videoClips, time);
  return clip ? clampSpeed(clip.speed) : 1;
}

// The audio track in rate segments: each stretch of one audio clip
// that sits under a single video clip, with that clip's speed.
// Stretches with the same rate join up, and a stretch with no
// video under it plays at normal speed. With no video clips the
// whole audio clip is one stretch at normal speed.
export function audioRateSegments(audioClip, videoClips) {
  if (!audioClip || audioClip.duration <= 0) return [];
  const start = audioClip.start;
  const end = audioClip.start + audioClip.duration;
  const packed = packClips(videoClips || []);
  const out = [];
  const push = (s, e, rate) => {
    if (e <= s) return;
    const last = out[out.length - 1];
    if (last && last.rate === rate && last.end === s) last.end = e;
    else out.push({ start: s, end: e, rate });
  };
  if (!packed.length) {
    push(start, end, 1);
    return out;
  }
  let cursor = start;
  for (const clip of packed) {
    const clipStart = clip.start;
    const clipEnd = clip.start + clipDuration(clip);
    if (clipEnd <= cursor) continue;
    if (clipStart > cursor) push(cursor, Math.min(clipStart, end), 1);
    if (clipStart >= end) break;
    push(Math.max(clipStart, cursor), Math.min(clipEnd, end), clampSpeed(clip.speed));
    cursor = Math.min(clipEnd, end);
    if (cursor >= end) break;
  }
  if (cursor < end) push(cursor, end, 1);
  return out;
}

// Where in its file an audio clip should be, at a point on the
// timeline. The clip starts at its source offset in the file, then
// each timeline second under a sped up clip counts for more file
// seconds, so this adds up the rate over every stretch from the
// clip start to that point. Before the clip it is the source
// offset, past the end it stops at the end, so a seek never runs
// past what the clip covers. When the file length is given and the
// clip needs more file than it holds, the clip loops, so the
// offset wraps back to the start of the file instead of running
// past the end.
export function audioFileOffset(audioClip, videoClips, time, fileDuration) {
  if (!audioClip) return 0;
  const end = Math.min(Math.max(time, audioClip.start), audioClip.start + audioClip.duration);
  let offset = audioClipSourceIn(audioClip);
  for (const seg of audioRateSegments(audioClip, videoClips)) {
    const s = Math.max(seg.start, audioClip.start);
    const e = Math.min(seg.end, end);
    if (e > s) offset += (e - s) * seg.rate;
  }
  if (Number.isFinite(fileDuration) && fileDuration > 0) {
    return offset % fileDuration;
  }
  return offset;
}

// How many file seconds an audio clip needs over its whole length.
// A 5 second clip over a 2x stretch needs 10 file seconds, the same
// clip at normal speed needs 5. This is the offset at the clip end.
export function audioFileSeconds(audioClip, videoClips) {
  if (!audioClip || audioClip.duration <= 0) return 0;
  let total = 0;
  for (const seg of audioRateSegments(audioClip, videoClips)) {
    total += (seg.end - seg.start) * seg.rate;
  }
  return total;
}

// How many times the file has to play to fill the clip. One when
// the file covers it, more when a sped up stretch needs more file
// than the clip holds. Zero when the file length is unknown or the
// clip needs nothing, so the caller can leave looping alone. A
// clip that starts partway through its file has less file left
// before the first wrap, so the source offset counts towards the
// total file the clip needs.
export function audioClipLoops(audioClip, videoClips, fileDuration) {
  if (!Number.isFinite(fileDuration) || fileDuration <= 0) return 0;
  const needed = audioClipSourceIn(audioClip) + audioFileSeconds(audioClip, videoClips);
  if (needed <= 0) return 0;
  return Math.ceil(needed / fileDuration);
}

// Move the audio track through a speed change. Speeding the whole
// edit up or down, or changing one clip's speed, stretches or
// squeezes the video clips, so a point on the old timeline lands
// somewhere else on the new one. Each audio clip is remapped through
// that same move: its start and its end are mapped, and the duration
// is what is left between them. An audio clip that ends up past the
// new end of the edit goes away, one that straddles the end is
// trimmed to it. With no audio clips there is nothing to move, and
// with no video clips there is nothing to map against, so the track
// is left alone. A remap only moves a clip, it never trims its
// left end, so the source offset stays where it was.
export function respeedAudioClips(audioClips, oldClips, newClips) {
  if (!audioClips.length) return [];
  const oldPacked = packClips(oldClips);
  const newPacked = packClips(newClips);
  if (!oldPacked.length || !newPacked.length) return audioClips;
  const oldTotal = totalDuration(oldClips);
  const newTotal = totalDuration(newClips);
  const mapTime = (t) => {
    if (t <= 0) return 0;
    if (t >= oldTotal) return newTotal;
    const idx = oldPacked.findIndex((c) => t >= c.start && t < c.start + clipDuration(c));
    if (idx === -1) return newTotal;
    const oldClip = oldPacked[idx];
    const newClip = newPacked[idx];
    const oldLen = clipDuration(oldClip);
    const ratio = oldLen > 0 ? clipDuration(newClip) / oldLen : 0;
    return newClip.start + (t - oldClip.start) * ratio;
  };
  const out = [];
  for (const clip of audioClips) {
    const start = mapTime(clip.start);
    const end = mapTime(clip.start + clip.duration);
    if (start >= newTotal || end <= start) continue;
    out.push({ ...clip, start, duration: end - start });
  }
  return out;
}

// Move the picture in picture overlays through a speed change, the
// same way the audio track moves. Speeding the whole edit up or down,
// or changing one clip's speed, stretches or squeezes the video
// clips, so a point on the old timeline lands somewhere else on the
// new one. Each overlay is remapped through that same move: its start
// and its end are mapped, and the duration is what is left between
// them. An overlay that ends up past the new end of the edit goes
// away, one that straddles the end is trimmed to it. The corner,
// size, volume and mute survive the move, since only the timing
// changes. With no overlays there is nothing to move, and with no
// video clips there is nothing to map against, so the list is left
// alone. The preview and the export both place an overlay from its
// start and duration and play it at the speed of the clip underneath,
// so the remap alone keeps them in step, no playback change needed.
export function respeedPips(pips, oldClips, newClips) {
  if (!pips.length) return [];
  const oldPacked = packClips(oldClips);
  const newPacked = packClips(newClips);
  if (!oldPacked.length || !newPacked.length) return pips;
  const oldTotal = totalDuration(oldClips);
  const newTotal = totalDuration(newClips);
  const mapTime = (t) => {
    if (t <= 0) return 0;
    if (t >= oldTotal) return newTotal;
    const idx = oldPacked.findIndex((c) => t >= c.start && t < c.start + clipDuration(c));
    if (idx === -1) return newTotal;
    const oldClip = oldPacked[idx];
    const newClip = newPacked[idx];
    const oldLen = clipDuration(oldClip);
    const ratio = oldLen > 0 ? clipDuration(newClip) / oldLen : 0;
    return newClip.start + (t - oldClip.start) * ratio;
  };
  const out = [];
  for (const pip of pips) {
    const start = mapTime(pip.start);
    const end = mapTime(pip.start + pip.duration);
    if (start >= newTotal || end <= start) continue;
    out.push({ ...pip, start, duration: end - start });
  }
  return out;
}
