import test from "node:test";
import assert from "node:assert/strict";
import { captionTiming, clampSeek, overlayTiming, parseCommand } from "../src/agent.js";

test("remove the silences", () => {
  assert.deepEqual(parseCommand("remove the silences"), { kind: "remove-silences" });
  assert.deepEqual(parseCommand("please cut out the silences"), { kind: "remove-silences" });
});

test("add captions", () => {
  assert.deepEqual(parseCommand("add captions"), { kind: "add-captions" });
});

test("add a caption at the playhead", () => {
  assert.deepEqual(parseCommand("add a caption hello there", { playhead: 4, duration: 60 }), {
    kind: "add-caption",
    text: "hello there",
    start: 4,
    end: 6.5,
  });
  assert.deepEqual(parseCommand("add caption 'hello there'", { playhead: 4, duration: 60 }), {
    kind: "add-caption",
    text: "hello there",
    start: 4,
    end: 6.5,
  });
  assert.deepEqual(parseCommand('add a caption "hello there" for 4 seconds', { playhead: 4, duration: 60 }), {
    kind: "add-caption",
    text: "hello there",
    start: 4,
    end: 8,
  });
  assert.deepEqual(parseCommand("add a caption hello there from 2 to 5", { playhead: 4, duration: 60 }), {
    kind: "add-caption",
    text: "hello there",
    start: 2,
    end: 5,
  });
  assert.deepEqual(parseCommand("add a caption hello there from 2s to 5s", { playhead: 4, duration: 60 }), {
    kind: "add-caption",
    text: "hello there",
    start: 2,
    end: 5,
  });
  // No playhead given, it starts at zero. A bare "add captions"
  // still starts the dictation, and "add a caption" with no
  // words in it does the same.
  assert.deepEqual(parseCommand("add a caption hello there"), {
    kind: "add-caption",
    text: "hello there",
    start: 0,
    end: 2.5,
  });
  assert.deepEqual(parseCommand("add a caption"), { kind: "add-captions" });
});

test("caption timing stays inside the edit", () => {
  // A caption near the end is cut short, never past it.
  assert.deepEqual(overlayTiming({ playhead: 58.8, duration: 60 }), { start: 58.8, end: 60 });
  // A playhead parked at the very end still gets a caption,
  // pulled back just enough to fit.
  assert.deepEqual(overlayTiming({ playhead: 60, duration: 60 }), { start: 59.5, end: 60 });
  // A named time past the end is pulled back too.
  assert.deepEqual(overlayTiming({ start: 70, duration: 60 }), { start: 59.5, end: 60 });
  // A named end before the start still lasts half a second.
  assert.deepEqual(overlayTiming({ start: 5, end: 4, duration: 60 }), { start: 5, end: 5.5 });
  // With no edit length known, nothing is clamped.
  assert.deepEqual(overlayTiming({ playhead: 10 }), { start: 10, end: 12.5 });
  assert.deepEqual(overlayTiming({ start: 2, end: 5 }), { start: 2, end: 5 });
  // The old name still points at the same helper.
  assert.equal(captionTiming, overlayTiming);
});

test("cut the first seconds", () => {
  assert.deepEqual(parseCommand("cut the first 5 seconds"), { kind: "cut-first", seconds: 5 });
  assert.deepEqual(parseCommand("cut the first 2.5 secs"), { kind: "cut-first", seconds: 2.5 });
});

test("cutdown to a length", () => {
  assert.deepEqual(parseCommand("make a 30 second cutdown"), { kind: "cutdown", seconds: 30 });
  assert.deepEqual(parseCommand("make a 60 second version"), { kind: "cutdown", seconds: 60 });
  assert.deepEqual(parseCommand("make a 30s cut"), { kind: "cutdown", seconds: 30 });
  assert.deepEqual(parseCommand("cut it down to 45 seconds"), { kind: "cutdown", seconds: 45 });
});

test("vertical and horizontal", () => {
  assert.deepEqual(parseCommand("make it vertical"), { kind: "make-vertical" });
  assert.deepEqual(parseCommand("make this for tiktok"), { kind: "make-vertical" });
  assert.deepEqual(parseCommand("make it horizontal"), { kind: "make-horizontal" });
  assert.deepEqual(parseCommand("make it 16:9"), { kind: "make-horizontal" });
});

test("square", () => {
  assert.deepEqual(parseCommand("make it square"), { kind: "make-square" });
  assert.deepEqual(parseCommand("square"), { kind: "make-square" });
  assert.deepEqual(parseCommand("make it 1:1"), { kind: "make-square" });
  assert.deepEqual(parseCommand("make it 1 by 1"), { kind: "make-square" });
  assert.deepEqual(parseCommand("make a square video"), { kind: "make-square" });
  // Vertical and horizontal still win when one is named too.
  assert.deepEqual(parseCommand("make it vertical and square"), { kind: "make-vertical" });
  assert.deepEqual(parseCommand("make it square and horizontal"), { kind: "make-horizontal" });
  // The word on its own inside another command does not flip it.
  assert.deepEqual(parseCommand("add text square", { playhead: 0, duration: 60 }), {
    kind: "add-text",
    text: "square",
    start: 0,
    end: 2.5,
  });
});

test("speed commands", () => {
  assert.deepEqual(parseCommand("speed the whole thing up"), { kind: "speed-all", factor: 1.5 });
  assert.deepEqual(parseCommand("speed it up 2x"), { kind: "speed-all", factor: 2 });
  assert.deepEqual(parseCommand("speed it to 1.25x"), { kind: "speed-all", factor: 1.25 });
  assert.deepEqual(parseCommand("slow it down"), { kind: "speed-all", factor: 0.75 });
});

test("speed one clip", () => {
  assert.deepEqual(parseCommand("speed this clip up", { selectedIndex: 1 }), {
    kind: "speed-clip",
    index: 1,
    mode: "delta",
    value: 0.25,
  });
  assert.deepEqual(parseCommand("slow clip 2 down"), {
    kind: "speed-clip",
    index: 1,
    mode: "delta",
    value: -0.25,
  });
  assert.deepEqual(parseCommand("speed clip 2 to 2x"), {
    kind: "speed-clip",
    index: 1,
    mode: "set",
    value: 2,
  });
  assert.deepEqual(parseCommand("set clip 2 speed to 1.5x"), {
    kind: "speed-clip",
    index: 1,
    mode: "set",
    value: 1.5,
  });
  assert.deepEqual(parseCommand("make this clip faster", { selectedIndex: 0 }), {
    kind: "speed-clip",
    index: 0,
    mode: "delta",
    value: 0.25,
  });
  assert.deepEqual(parseCommand("make clip 1 slower"), {
    kind: "speed-clip",
    index: 0,
    mode: "delta",
    value: -0.25,
  });
  // With no clip named, the whole edit still speeds up.
  assert.deepEqual(parseCommand("speed it up"), { kind: "speed-all", factor: 1.5 });
  assert.deepEqual(parseCommand("slow it down"), { kind: "speed-all", factor: 0.75 });
});

test("jump to a time", () => {
  assert.deepEqual(parseCommand("go to 30 seconds"), { kind: "seek", seconds: 30 });
  assert.deepEqual(parseCommand("jump to 1 minute"), { kind: "seek", seconds: 60 });
  assert.deepEqual(parseCommand("go to 2 minutes 30 seconds"), { kind: "seek", seconds: 150 });
  assert.deepEqual(parseCommand("go to 90"), { kind: "seek", seconds: 90 });
  assert.deepEqual(parseCommand("go to 2.5 seconds"), { kind: "seek", seconds: 2.5 });
  assert.deepEqual(parseCommand("go to the start"), { kind: "seek", to: "start" });
  assert.deepEqual(parseCommand("go to the beginning"), { kind: "seek", to: "start" });
  assert.deepEqual(parseCommand("jump to the end"), { kind: "seek", to: "end" });
  assert.deepEqual(parseCommand("skip to 45 seconds"), { kind: "seek", seconds: 45 });
  assert.deepEqual(parseCommand("go to the start of this clip", { selectedIndex: 1 }), {
    kind: "seek-clip",
    index: 1,
    edge: "start",
  });
  assert.deepEqual(parseCommand("go to the end of clip 2"), { kind: "seek-clip", index: 1, edge: "end" });
  assert.deepEqual(parseCommand("go to the end of the selected clip", { selectedIndex: 0 }), {
    kind: "seek-clip",
    index: 0,
    edge: "end",
  });
  // A time past the end still parses, the app clamps it to the end.
  assert.deepEqual(parseCommand("go to 999 seconds"), { kind: "seek", seconds: 999 });
  // Unknown phrasing stays unknown.
  assert.equal(parseCommand("go somewhere nice").kind, "unknown");
  assert.equal(parseCommand("jump around").kind, "unknown");
});

test("clamping a seek to the timeline", () => {
  assert.equal(clampSeek(999, 60), 60);
  assert.equal(clampSeek(30, 60), 30);
  assert.equal(clampSeek(-5, 60), 0);
  assert.equal(clampSeek(10, 0), 0);
  assert.equal(clampSeek(60, 60), 60);
});

test("split and delete", () => {
  assert.deepEqual(parseCommand("split at 10 seconds"), { kind: "split-at", seconds: 10 });
  assert.deepEqual(parseCommand("delete clip 2"), { kind: "delete-clip", index: 1 });
});

test("undo, redo, split at the playhead and export", () => {
  assert.deepEqual(parseCommand("undo"), { kind: "undo" });
  assert.deepEqual(parseCommand("undo that"), { kind: "undo" });
  assert.deepEqual(parseCommand("undo the last change"), { kind: "undo" });
  assert.deepEqual(parseCommand("redo"), { kind: "redo" });
  assert.deepEqual(parseCommand("redo that"), { kind: "redo" });
  // Splitting at the playhead uses the playhead from context,
  // so "split this clip" cuts where you are parked.
  assert.deepEqual(parseCommand("split this clip", { playhead: 12 }), { kind: "split-at", seconds: 12 });
  assert.deepEqual(parseCommand("split here", { playhead: 7.5 }), { kind: "split-at", seconds: 7.5 });
  assert.deepEqual(parseCommand("split at the playhead", { playhead: 3 }), { kind: "split-at", seconds: 3 });
  assert.deepEqual(parseCommand("split this clip"), { kind: "split-at", seconds: 0 });
  // A numbered split still wins when a time is named.
  assert.deepEqual(parseCommand("split at 10 seconds"), { kind: "split-at", seconds: 10 });
  assert.deepEqual(parseCommand("export the video"), { kind: "export-video" });
  assert.deepEqual(parseCommand("export it"), { kind: "export-video" });
  assert.deepEqual(parseCommand("render the video"), { kind: "export-video" });
  assert.deepEqual(parseCommand("start the export"), { kind: "export-video" });
  assert.deepEqual(parseCommand("export"), { kind: "export-video" });
  // Exporting the captions still downloads the captions,
  // it never starts a video export.
  assert.deepEqual(parseCommand("export the captions as srt"), { kind: "download-captions" });
});

test("remove the captions and the text", () => {
  assert.deepEqual(parseCommand("remove the captions"), { kind: "remove-captions" });
  assert.deepEqual(parseCommand("clear the captions"), { kind: "remove-captions" });
  assert.deepEqual(parseCommand("take the captions out"), { kind: "remove-captions" });
  assert.deepEqual(parseCommand("delete all the captions"), { kind: "remove-captions" });
  assert.deepEqual(parseCommand("get rid of the captions"), { kind: "remove-captions" });
  assert.deepEqual(parseCommand("remove the text"), { kind: "remove-text" });
  assert.deepEqual(parseCommand("clear the text"), { kind: "remove-text" });
  assert.deepEqual(parseCommand("take the text out"), { kind: "remove-text" });
  assert.deepEqual(parseCommand("remove all the text overlays"), { kind: "remove-text" });
  // The neighbours still win: adding and downloading are untouched.
  assert.deepEqual(parseCommand("add a caption hello there", { playhead: 4, duration: 60 }), {
    kind: "add-caption",
    text: "hello there",
    start: 4,
    end: 6.5,
  });
  assert.deepEqual(parseCommand("add captions"), { kind: "add-captions" });
  assert.deepEqual(parseCommand("download the captions as an srt file"), { kind: "download-captions" });
  assert.deepEqual(parseCommand("add text hello there", { playhead: 4, duration: 60 }), {
    kind: "add-text",
    text: "hello there",
    start: 4,
    end: 6.5,
  });
});

test("trim a clip to the playhead", () => {
  assert.deepEqual(parseCommand("trim this clip to the playhead", { selectedIndex: 1 }), {
    kind: "trim-to-playhead",
    side: "start",
    index: 1,
  });
  assert.deepEqual(parseCommand("trim the start of this clip to the playhead", { selectedIndex: 0 }), {
    kind: "trim-to-playhead",
    side: "start",
    index: 0,
  });
  assert.deepEqual(parseCommand("trim the end of clip 2 to the playhead"), {
    kind: "trim-to-playhead",
    side: "end",
    index: 1,
  });
  assert.deepEqual(parseCommand("trim clip 2 to the playhead"), {
    kind: "trim-to-playhead",
    side: "start",
    index: 1,
  });
});

test("duplicate a clip", () => {
  assert.deepEqual(parseCommand("duplicate this clip", { selectedIndex: 1 }), {
    kind: "duplicate-clip",
    index: 1,
  });
  assert.deepEqual(parseCommand("copy this clip", { selectedIndex: 0 }), {
    kind: "duplicate-clip",
    index: 0,
  });
  assert.deepEqual(parseCommand("duplicate clip 2"), { kind: "duplicate-clip", index: 1 });
  assert.deepEqual(parseCommand("copy clip 2"), { kind: "duplicate-clip", index: 1 });
});

test("move a clip left or right", () => {
  assert.deepEqual(parseCommand("move this clip left"), { kind: "move-clip", index: -1, to: "left" });
  assert.deepEqual(parseCommand("move this clip right"), { kind: "move-clip", index: -1, to: "right" });
  assert.deepEqual(parseCommand("move this clip earlier"), { kind: "move-clip", index: -1, to: "left" });
  assert.deepEqual(parseCommand("move this clip later"), { kind: "move-clip", index: -1, to: "right" });
  assert.deepEqual(parseCommand("move clip 2 left"), { kind: "move-clip", index: 1, to: "left" });
  assert.deepEqual(parseCommand("move clip 3 right"), { kind: "move-clip", index: 2, to: "right" });
  assert.deepEqual(parseCommand("move the second clip left"), { kind: "move-clip", index: 1, to: "left" });
  assert.deepEqual(parseCommand("move the first clip right"), { kind: "move-clip", index: 0, to: "right" });
  assert.deepEqual(parseCommand("move the selected clip left", { selectedIndex: 2 }), {
    kind: "move-clip",
    index: 2,
    to: "left",
  });
});

test("move a clip to the front or the end", () => {
  assert.deepEqual(parseCommand("move this clip to the front"), { kind: "move-clip", index: -1, to: "front" });
  assert.deepEqual(parseCommand("move this clip to the end"), { kind: "move-clip", index: -1, to: "end" });
  assert.deepEqual(parseCommand("move this clip to the start"), { kind: "move-clip", index: -1, to: "front" });
  assert.deepEqual(parseCommand("move this clip to the back"), { kind: "move-clip", index: -1, to: "end" });
  assert.deepEqual(parseCommand("move clip 2 to the front"), { kind: "move-clip", index: 1, to: "front" });
  assert.deepEqual(parseCommand("move clip 2 to the end"), { kind: "move-clip", index: 1, to: "end" });
  assert.deepEqual(parseCommand("move the third clip to the end"), { kind: "move-clip", index: 2, to: "end" });
  assert.deepEqual(parseCommand("move the first clip to the front"), { kind: "move-clip", index: 0, to: "front" });
});

test("moving the picture in picture is not moving a clip", () => {
  assert.deepEqual(parseCommand("move the picture in picture to the top left"), {
    kind: "move-pip",
    position: "top-left",
  });
});

test("add text at the playhead", () => {
  assert.deepEqual(parseCommand("add text hello world", { playhead: 4, duration: 60 }), {
    kind: "add-text",
    text: "hello world",
    start: 4,
    end: 6.5,
  });
  assert.deepEqual(parseCommand("add text 'hello world'", { playhead: 4, duration: 60 }), {
    kind: "add-text",
    text: "hello world",
    start: 4,
    end: 6.5,
  });
  assert.deepEqual(parseCommand('add text "hello world" for 4 seconds', { playhead: 4, duration: 60 }), {
    kind: "add-text",
    text: "hello world",
    start: 4,
    end: 8,
  });
  assert.deepEqual(parseCommand("add text hello world from 2 to 5", { playhead: 4, duration: 60 }), {
    kind: "add-text",
    text: "hello world",
    start: 2,
    end: 5,
  });
  assert.deepEqual(parseCommand("add text hello world from 2s to 5s", { playhead: 4, duration: 60 }), {
    kind: "add-text",
    text: "hello world",
    start: 2,
    end: 5,
  });
  // No playhead given, it starts at zero.
  assert.deepEqual(parseCommand("add text hello world"), {
    kind: "add-text",
    text: "hello world",
    start: 0,
    end: 2.5,
  });
});

test("add text timing stays inside the edit", () => {
  // Text near the end is cut short, never past it.
  assert.deepEqual(parseCommand("add text hello world", { playhead: 58.8, duration: 60 }), {
    kind: "add-text",
    text: "hello world",
    start: 58.8,
    end: 60,
  });
  // A playhead parked at the very end still gets text,
  // pulled back just enough to fit.
  assert.deepEqual(parseCommand("add text hello world", { playhead: 60, duration: 60 }), {
    kind: "add-text",
    text: "hello world",
    start: 59.5,
    end: 60,
  });
  // A named time past the end is pulled back too.
  assert.deepEqual(parseCommand("add text hello world from 70 to 75", { playhead: 4, duration: 60 }), {
    kind: "add-text",
    text: "hello world",
    start: 59.5,
    end: 60,
  });
  // A named end before the start still lasts half a second.
  assert.deepEqual(parseCommand("add text hello world from 5 to 4", { playhead: 4, duration: 60 }), {
    kind: "add-text",
    text: "hello world",
    start: 5,
    end: 5.5,
  });
});

test("picture in picture", () => {
  assert.deepEqual(parseCommand("add picture in picture"), { kind: "add-pip" });
  assert.deepEqual(parseCommand("remove the picture in picture"), { kind: "remove-pip" });
  assert.deepEqual(parseCommand("move the picture in picture to the top left"), {
    kind: "move-pip",
    position: "top-left",
  });
  assert.deepEqual(parseCommand("move the picture in picture to the bottom right"), {
    kind: "move-pip",
    position: "bottom-right",
  });
});

test("mute and volume", () => {
  assert.deepEqual(parseCommand("mute it"), { kind: "mute" });
  assert.deepEqual(parseCommand("set volume to 50%"), { kind: "set-volume", volume: 0.5 });
});

test("mute and volume on one clip", () => {
  assert.deepEqual(parseCommand("mute this clip", { selectedIndex: 1 }), { kind: "mute-clip", index: 1 });
  assert.deepEqual(parseCommand("mute the selected clip", { selectedIndex: 0 }), { kind: "mute-clip", index: 0 });
  assert.deepEqual(parseCommand("mute clip 2"), { kind: "mute-clip", index: 1 });
  assert.deepEqual(parseCommand("unmute this clip", { selectedIndex: 1 }), { kind: "unmute-clip", index: 1 });
  assert.deepEqual(parseCommand("unmute clip 2"), { kind: "unmute-clip", index: 1 });
  assert.deepEqual(parseCommand("unmute it", { selectedIndex: 0 }), { kind: "unmute-clip", index: 0 });
  assert.deepEqual(parseCommand("set the volume to 50%", { selectedIndex: 1 }), {
    kind: "set-clip-volume",
    volume: 0.5,
    index: 1,
  });
  assert.deepEqual(parseCommand("set clip 2 volume to 25%"), { kind: "set-clip-volume", volume: 0.25, index: 1 });
  assert.deepEqual(parseCommand("set this clip's volume to 75%", { selectedIndex: 0 }), {
    kind: "set-clip-volume",
    volume: 0.75,
    index: 0,
  });
  assert.deepEqual(parseCommand("turn the volume down", { selectedIndex: 1 }), {
    kind: "adjust-clip-volume",
    delta: -0.25,
    index: 1,
  });
  assert.deepEqual(parseCommand("turn the volume up", { selectedIndex: 0 }), {
    kind: "adjust-clip-volume",
    delta: 0.25,
    index: 0,
  });
  assert.deepEqual(parseCommand("turn the volume down 20%", { selectedIndex: 0 }), {
    kind: "adjust-clip-volume",
    delta: -0.2,
    index: 0,
  });
  // With nothing selected, a per-clip command says so with index -1.
  assert.deepEqual(parseCommand("mute this clip"), { kind: "mute-clip", index: -1 });
  assert.deepEqual(parseCommand("turn the volume down"), { kind: "adjust-clip-volume", delta: -0.25, index: -1 });
});

test("fades", () => {
  assert.deepEqual(parseCommand("add a fade of 1 second"), { kind: "fade-all", seconds: 1 });
  assert.deepEqual(parseCommand("add fades"), { kind: "fade-all", seconds: 0.5 });
  assert.deepEqual(parseCommand("remove the fades"), { kind: "remove-fades" });
  assert.deepEqual(parseCommand("take the fades out"), { kind: "remove-fades" });
  assert.deepEqual(parseCommand("clear the fade"), { kind: "remove-fades" });
  // Taking a crossfade out still goes to the crossfade rule.
  assert.deepEqual(parseCommand("remove the crossfade", { selectedIndex: 0 }), {
    kind: "remove-crossfade",
    index: -1,
  });
});

test("cut the boring parts", () => {
  assert.deepEqual(parseCommand("cut the boring parts"), { kind: "cut-boring-parts" });
  assert.deepEqual(parseCommand("remove the boring bits"), { kind: "cut-boring-parts" });
  assert.deepEqual(parseCommand("cut out the dead air"), { kind: "cut-boring-parts" });
  assert.deepEqual(parseCommand("tighten it up"), { kind: "cut-boring-parts" });
});

test("music commands", () => {
  assert.deepEqual(parseCommand("add music"), { kind: "add-music" });
  assert.deepEqual(parseCommand("add a song"), { kind: "add-music" });
  assert.deepEqual(parseCommand("remove the music"), { kind: "remove-music" });
  assert.deepEqual(parseCommand("take the music out"), { kind: "remove-music" });
  assert.deepEqual(parseCommand("music volume 50%"), { kind: "set-music-volume", volume: 0.5 });
  assert.deepEqual(parseCommand("set music volume to 25"), { kind: "set-music-volume", volume: 0.25 });
  assert.deepEqual(parseCommand("turn the music down"), { kind: "set-music-volume", volume: 0.25 });
  assert.deepEqual(parseCommand("turn the music up"), { kind: "set-music-volume", volume: 0.75 });
});

test("colour commands", () => {
  assert.deepEqual(parseCommand("make it brighter"), {
    kind: "set-effect",
    effect: "brightness",
    mode: "delta",
    value: 20,
    scope: "selected",
  });
  assert.deepEqual(parseCommand("make it brighter 30%"), {
    kind: "set-effect",
    effect: "brightness",
    mode: "delta",
    value: 30,
    scope: "selected",
  });
  assert.deepEqual(parseCommand("more contrast"), {
    kind: "set-effect",
    effect: "contrast",
    mode: "delta",
    value: 20,
    scope: "selected",
  });
  assert.deepEqual(parseCommand("turn the saturation down"), {
    kind: "set-effect",
    effect: "saturation",
    mode: "delta",
    value: -20,
    scope: "selected",
  });
  assert.deepEqual(parseCommand("make it darker"), {
    kind: "set-effect",
    effect: "brightness",
    mode: "delta",
    value: -20,
    scope: "selected",
  });
  assert.deepEqual(parseCommand("set brightness to 150%"), {
    kind: "set-effect",
    effect: "brightness",
    mode: "set",
    value: 150,
    scope: "selected",
  });
  assert.deepEqual(parseCommand("make it brighter, all clips"), {
    kind: "set-effect",
    effect: "brightness",
    mode: "delta",
    value: 20,
    scope: "all",
  });
  assert.deepEqual(parseCommand("reset the colours"), { kind: "reset-effects", scope: "selected" });
  assert.deepEqual(parseCommand("reset the colours on all clips"), { kind: "reset-effects", scope: "all" });
});

test("crossfades", () => {
  assert.deepEqual(parseCommand("add a crossfade between clip 1 and 2"), {
    kind: "add-crossfade",
    index: 0,
    rightIndex: 1,
    seconds: 0.5,
  });
  assert.deepEqual(parseCommand("add a crossfade between clip 2 and clip 3"), {
    kind: "add-crossfade",
    index: 1,
    rightIndex: 2,
    seconds: 0.5,
  });
  assert.deepEqual(parseCommand("add a 1 second crossfade between clip 1 and 2"), {
    kind: "add-crossfade",
    index: 0,
    rightIndex: 1,
    seconds: 1,
  });
  assert.deepEqual(parseCommand("add crossfades between all clips"), {
    kind: "add-crossfade-all",
    seconds: 0.5,
  });
  assert.deepEqual(parseCommand("add a crossfade"), { kind: "add-crossfade", index: -1, seconds: 0.5 });
  assert.deepEqual(parseCommand("remove the crossfade"), { kind: "remove-crossfade", index: -1 });
  assert.deepEqual(parseCommand("remove the crossfade between clip 1 and 2"), {
    kind: "remove-crossfade",
    index: 0,
    rightIndex: 1,
  });
  assert.deepEqual(parseCommand("remove all crossfades"), { kind: "remove-crossfade-all" });
});

test("crossfade commands do not read as fades", () => {
  assert.notEqual(parseCommand("add a crossfade between clip 1 and 2").kind, "fade-all");
  assert.notEqual(parseCommand("remove the crossfade").kind, "fade-all");
});

test("unknown commands stay unknown", () => {
  const parsed = parseCommand("do something magical");
  assert.equal(parsed.kind, "unknown");
});

test("audio track commands", () => {
  assert.deepEqual(parseCommand("mute the audio track"), { kind: "mute-audio-track" });
  assert.deepEqual(parseCommand("unmute the audio track"), { kind: "unmute-audio-track" });
  assert.deepEqual(parseCommand("set the audio track volume to 50%"), {
    kind: "set-audio-track-volume",
    volume: 0.5,
  });
  assert.deepEqual(parseCommand("set the audio track volume to 25 percent"), {
    kind: "set-audio-track-volume",
    volume: 0.25,
  });
  assert.deepEqual(parseCommand("remove the audio track"), { kind: "remove-audio-track" });
  assert.deepEqual(parseCommand("delete the audio track"), { kind: "remove-audio-track" });
});

test("audio track commands do not read as clip commands", () => {
  assert.notEqual(parseCommand("mute the audio track").kind, "mute");
  assert.notEqual(parseCommand("mute the audio track").kind, "mute-clip");
  assert.notEqual(parseCommand("set the audio track volume to 50%").kind, "set-volume");
});

test("save this frame", () => {
  assert.deepEqual(parseCommand("save this frame"), { kind: "save-frame" });
  assert.deepEqual(parseCommand("download this frame as a picture"), { kind: "save-frame" });
  assert.deepEqual(parseCommand("save this frame as a png"), { kind: "save-frame" });
  assert.deepEqual(parseCommand("save the frame"), { kind: "save-frame" });
});

test("export size commands", () => {
  assert.deepEqual(parseCommand("export in 720p"), { kind: "set-export-size", size: "720p" });
  assert.deepEqual(parseCommand("make the export 720p"), { kind: "set-export-size", size: "720p" });
  assert.deepEqual(parseCommand("export in 1080p"), { kind: "set-export-size", size: "1080p" });
  assert.deepEqual(parseCommand("use 1080p for the export"), { kind: "set-export-size", size: "1080p" });
  assert.deepEqual(parseCommand("set the export size to 720p"), { kind: "set-export-size", size: "720p" });
  assert.deepEqual(parseCommand("export at 1080p"), { kind: "set-export-size", size: "1080p" });
  assert.deepEqual(parseCommand("switch to 720p for the export"), { kind: "set-export-size", size: "720p" });
  // Naming a size never starts an export, and the neighbours
  // still win: a plain export starts one, and exporting the
  // captions still downloads them.
  assert.deepEqual(parseCommand("export the video"), { kind: "export-video" });
  assert.deepEqual(parseCommand("export it"), { kind: "export-video" });
  assert.deepEqual(parseCommand("export"), { kind: "export-video" });
  assert.deepEqual(parseCommand("export the captions as srt"), { kind: "download-captions" });
  assert.deepEqual(parseCommand("download the captions as an srt file"), { kind: "download-captions" });
});

test("download the captions as an srt file", () => {
  assert.deepEqual(parseCommand("download the captions"), { kind: "download-captions" });
  assert.deepEqual(parseCommand("download the captions as an srt file"), { kind: "download-captions" });
  assert.deepEqual(parseCommand("export the captions as srt"), { kind: "download-captions" });
  assert.deepEqual(parseCommand("download captions"), { kind: "download-captions" });
  // Adding captions still starts dictation, it never downloads.
  assert.deepEqual(parseCommand("add captions").kind, "add-captions");
});
