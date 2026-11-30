// project.js: save and load a reelcut edit.
//
// The edit itself is saved in the browser, the video and audio
// files are not. A browser cannot keep a File object or a blob URL
// across a reload, so the saved project only keeps the file name
// and size for each clip, plus every trim, speed, volume, fade,
// effect, caption, text overlay, audio clip, picture in picture
// overlay and the music settings. When the app opens again it
// restores the edit and asks for the files back by name, matching
// them up by file name and size. Anything saved in an older format,
// or anything that does not look like a project at all, is turned
// down quietly instead of crashing the app.

import {
  clampAudioVolume,
  clampClipSpeed,
  clampClipVolume,
  clampMusicVolume,
  clampZoom,
  normaliseEffects,
} from "./timeline.js";
import { PIP_POSITIONS, PIP_SIZES, clampPipVolume } from "./pip.js";
import { normaliseExportSize, normaliseOrientation } from "./exportSize.js";

export const PROJECT_VERSION = 1;
export const PROJECT_STORAGE_KEY = "reelcut-project-v1";

// A finite number, or a fallback when the value is missing or bad.
function finiteNumber(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

// A number that has to be at least zero, or a fallback.
function nonNegative(value, fallback) {
  const n = finiteNumber(value, fallback);
  return n < 0 ? fallback : n;
}

// A plain string, or null when the value is not one.
function plainString(value) {
  return typeof value === "string" ? value : null;
}

// The file name for a clip: the name of the file it came from when
// we still have it, the clip name otherwise. The file size comes
// from the file too, or null when it is not known.
function fileNameOf(item) {
  if (item.file && typeof item.file.name === "string") return item.file.name;
  if (typeof item.fileName === "string") return item.fileName;
  return item.name || "";
}

function fileSizeOf(item) {
  if (item.file && Number.isFinite(item.file.size)) return item.file.size;
  if (Number.isFinite(item.fileSize)) return item.fileSize;
  return null;
}

// Turn one video clip into plain data. No File object and no blob
// URL goes in, neither can be stored, only the name and size of
// the file it came from, so the app can ask for it again later.
function serialiseClip(clip) {
  return {
    id: clip.id,
    name: clip.name,
    fileName: fileNameOf(clip),
    fileSize: fileSizeOf(clip),
    sourceDuration: clip.sourceDuration,
    sourceIn: clip.sourceIn,
    sourceOut: clip.sourceOut,
    speed: clip.speed,
    volume: clip.volume,
    muted: Boolean(clip.muted),
    fadeIn: clip.fadeIn,
    fadeOut: clip.fadeOut,
    transitionIn: clip.transitionIn,
    effects: normaliseEffects(clip.effects),
  };
}

function serialiseAudioClip(clip) {
  return {
    id: clip.id,
    name: clip.name,
    fileName: fileNameOf(clip),
    fileSize: fileSizeOf(clip),
    start: clip.start,
    duration: clip.duration,
    volume: clip.volume,
    muted: Boolean(clip.muted),
    sourceIn: clip.sourceIn || 0,
  };
}

function serialisePip(clip) {
  return {
    id: clip.id,
    name: clip.name,
    fileName: fileNameOf(clip),
    fileSize: fileSizeOf(clip),
    start: clip.start,
    duration: clip.duration,
    position: clip.position,
    size: clip.size,
    sourceDuration: clip.sourceDuration,
    sourceIn: clip.sourceIn || 0,
    volume: clip.volume,
    muted: Boolean(clip.muted),
  };
}

// Turn the whole edit into plain JSON-safe data. The clips keep
// their file names and sizes so the files can be matched again
// later, but never the File objects or blob URLs themselves.
export function serialiseProject(state) {
  return {
    version: PROJECT_VERSION,
    playhead: finiteNumber(state.playhead, 0),
    orientation: normaliseOrientation(
      state.orientation ?? (state.vertical ? "vertical" : "horizontal"),
    ),
    exportSize: normaliseExportSize(state.exportSize),
    timelineZoom: clampZoom(state.timelineZoom),
    clips: (state.clips || []).map(serialiseClip),
    overlays: (state.overlays || []).map((o) => ({
      id: o.id,
      text: o.text,
      start: o.start,
      end: o.end,
      x: o.x,
      y: o.y,
      size: o.size,
    })),
    captions: (state.captions || []).map((c) => ({
      text: c.text,
      start: c.start,
      end: c.end,
    })),
    audioClips: (state.audioClips || []).map(serialiseAudioClip),
    music: state.music
      ? {
          name: state.music.name,
          fileName: fileNameOf(state.music),
          fileSize: fileSizeOf(state.music),
          volume: state.music.volume,
          duration: state.music.duration,
        }
      : null,
    pips: (state.pips || []).map(serialisePip),
  };
}

// Check one saved video clip and turn it back into a clip the app
// can use, with no file attached yet. Returns null when the saved
// clip is not shaped like a clip, so the caller can drop it.
function parseClip(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const id = plainString(raw.id);
  const name = plainString(raw.name);
  const fileName = plainString(raw.fileName);
  if (!id || !name || !fileName) return null;
  if (!Number.isFinite(raw.sourceDuration) || raw.sourceDuration <= 0) return null;
  const sourceIn = nonNegative(raw.sourceIn, 0);
  let sourceOut = nonNegative(raw.sourceOut, raw.sourceDuration);
  if (sourceOut > raw.sourceDuration) sourceOut = raw.sourceDuration;
  if (sourceIn >= sourceOut) return null;
  return {
    id,
    name,
    fileName,
    fileSize: Number.isFinite(raw.fileSize) && raw.fileSize >= 0 ? raw.fileSize : null,
    url: null,
    file: null,
    sourceDuration: raw.sourceDuration,
    sourceIn,
    sourceOut,
    speed: clampClipSpeed(raw.speed),
    volume: clampClipVolume(raw.volume),
    muted: Boolean(raw.muted),
    fadeIn: nonNegative(raw.fadeIn, 0),
    fadeOut: nonNegative(raw.fadeOut, 0),
    transitionIn: nonNegative(raw.transitionIn, 0),
    effects: normaliseEffects(raw.effects),
  };
}

function parseAudioClip(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const id = plainString(raw.id);
  const name = plainString(raw.name);
  const fileName = plainString(raw.fileName);
  if (!id || !name || !fileName) return null;
  if (!Number.isFinite(raw.duration) || raw.duration <= 0) return null;
  return {
    id,
    name,
    fileName,
    fileSize: Number.isFinite(raw.fileSize) && raw.fileSize >= 0 ? raw.fileSize : null,
    url: null,
    file: null,
    start: nonNegative(raw.start, 0),
    duration: raw.duration,
    volume: clampAudioVolume(raw.volume),
    muted: Boolean(raw.muted),
    sourceIn: nonNegative(raw.sourceIn, 0),
  };
}

function parsePip(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const id = plainString(raw.id);
  const name = plainString(raw.name);
  const fileName = plainString(raw.fileName);
  if (!id || !name || !fileName) return null;
  if (!Number.isFinite(raw.duration) || raw.duration <= 0) return null;
  return {
    id,
    name,
    fileName,
    fileSize: Number.isFinite(raw.fileSize) && raw.fileSize >= 0 ? raw.fileSize : null,
    url: null,
    file: null,
    start: nonNegative(raw.start, 0),
    duration: raw.duration,
    position: PIP_POSITIONS.includes(raw.position) ? raw.position : "bottom-right",
    size: Object.prototype.hasOwnProperty.call(PIP_SIZES, raw.size) ? raw.size : "medium",
    sourceDuration: nonNegative(raw.sourceDuration, 0),
    sourceIn: nonNegative(raw.sourceIn, 0),
    volume: clampPipVolume(raw.volume),
    muted: Boolean(raw.muted),
  };
}

function parseOverlay(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const text = plainString(raw.text);
  if (!text) return null;
  if (!Number.isFinite(raw.start) || !Number.isFinite(raw.end) || raw.end <= raw.start) return null;
  return {
    id: plainString(raw.id) || `text-${Math.floor(raw.start * 10)}`,
    text,
    start: raw.start,
    end: raw.end,
    x: Number.isFinite(raw.x) ? raw.x : 0.5,
    y: Number.isFinite(raw.y) ? raw.y : 0.85,
    size: Number.isFinite(raw.size) && raw.size > 0 ? raw.size : 64,
  };
}

function parseCaption(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const text = plainString(raw.text);
  if (!text) return null;
  if (!Number.isFinite(raw.start) || !Number.isFinite(raw.end) || raw.end <= raw.start) return null;
  return { text, start: raw.start, end: raw.end };
}

function parseMusic(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) return null;
  const name = plainString(raw.name);
  if (!name) return null;
  return {
    name,
    fileName: plainString(raw.fileName) || name,
    fileSize: Number.isFinite(raw.fileSize) && raw.fileSize >= 0 ? raw.fileSize : null,
    url: null,
    file: null,
    volume: clampMusicVolume(raw.volume),
    duration: nonNegative(raw.duration, 0),
  };
}

// Work out the orientation of a saved project. New saves carry
// an orientation string. Old saves only carry a vertical boolean,
// so true reads as vertical and false or missing as horizontal.
// A vertical that is present but not a boolean is wrong-shaped,
// so the whole save is turned down instead of guessed at.
function parseOrientation(raw) {
  if (raw.vertical !== undefined && typeof raw.vertical !== "boolean") return null;
  if (typeof raw.orientation === "string") {
    return normaliseOrientation(raw.orientation);
  }
  if (typeof raw.vertical === "boolean") {
    return raw.vertical ? "vertical" : "horizontal";
  }
  return "horizontal";
}

// Read saved project data back into an edit. Takes a JSON string
// or an already parsed object. Returns null for anything corrupt,
// old or wrong-shaped instead of throwing, so the app can just
// start empty. A saved item that fails its own checks is dropped,
// the rest of the edit still comes back.
export function parseProject(data) {
  let raw = data;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if (raw.version !== PROJECT_VERSION) return null;
  if (
    !Array.isArray(raw.clips) ||
    !Array.isArray(raw.overlays) ||
    !Array.isArray(raw.captions) ||
    !Array.isArray(raw.audioClips) ||
    !Array.isArray(raw.pips) ||
    !Number.isFinite(raw.playhead) ||
    (raw.music !== null && typeof raw.music !== "object")
  ) {
    return null;
  }
  const orientation = parseOrientation(raw);
  if (orientation === null) return null;
  const music = parseMusic(raw.music);
  if (raw.music !== null && !music) return null;
  return {
    playhead: Math.max(0, raw.playhead),
    orientation,
    exportSize: normaliseExportSize(raw.exportSize),
    timelineZoom: clampZoom(raw.timelineZoom),
    clips: raw.clips.map(parseClip).filter(Boolean),
    overlays: raw.overlays.map(parseOverlay).filter(Boolean),
    captions: raw.captions.map(parseCaption).filter(Boolean),
    audioClips: raw.audioClips.map(parseAudioClip).filter(Boolean),
    music,
    pips: raw.pips.map(parsePip).filter(Boolean),
  };
}

// Match files the user picked again to the clips a saved project
// is waiting for. `needed` is a list of saved entries with an id,
// a fileName and a fileSize. Files match by name, and when two
// files share a name the one with the matching size wins. Each
// picked file is used at most once. Returns the matches keyed by
// id, and the entries still waiting for a file.
export function matchProjectFiles(files, needed) {
  const pool = Array.from(files || []);
  const matched = {};
  const missing = [];
  for (const entry of needed || []) {
    const wantName = entry.fileName || entry.name;
    if (!wantName) {
      missing.push(entry);
      continue;
    }
    const sameName = pool.filter((f) => f.name === wantName);
    let pick = null;
    if (sameName.length) {
      pick =
        sameName.find((f) => Number.isFinite(entry.fileSize) && f.size === entry.fileSize) ||
        sameName[0];
    }
    if (!pick) {
      missing.push(entry);
      continue;
    }
    matched[entry.id] = pick;
    pool.splice(pool.indexOf(pick), 1);
  }
  return { matched, missing };
}
