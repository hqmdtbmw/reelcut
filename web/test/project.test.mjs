import test from "node:test";
import assert from "node:assert/strict";
import { matchProjectFiles, parseProject, serialiseProject } from "../src/project.js";

// A small edit with one of everything, the way the app holds it:
// clips carry a File object and a blob URL, which cannot be saved.
function fakeFile(name, size) {
  return { name, size };
}

function sampleState() {
  return {
    playhead: 4.5,
    orientation: "vertical",
    clips: [
      {
        id: "clip-1",
        name: "beach.mp4",
        url: "blob:http://localhost/1",
        file: fakeFile("beach.mp4", 123456),
        sourceDuration: 12,
        sourceIn: 2,
        sourceOut: 10,
        speed: 1.5,
        volume: 0.8,
        muted: false,
        fadeIn: 0.5,
        fadeOut: 0.5,
        transitionIn: 0,
        effects: { brightness: 120, contrast: 90, saturation: 100 },
      },
      {
        id: "clip-2",
        name: "sunset.mp4",
        url: "blob:http://localhost/2",
        file: fakeFile("sunset.mp4", 654321),
        sourceDuration: 8,
        sourceIn: 0,
        sourceOut: 8,
        speed: 1,
        volume: 1,
        muted: true,
        fadeIn: 0,
        fadeOut: 0,
        transitionIn: 0.5,
        effects: { brightness: 100, contrast: 100, saturation: 100 },
      },
    ],
    overlays: [{ id: "text-1", text: "Hello", start: 1, end: 3, x: 0.5, y: 0.85, size: 64 }],
    captions: [{ text: "Welcome to the beach", start: 0.5, end: 3 }],
    audioClips: [
      {
        id: "audio-1",
        name: "voice.mp3",
        url: "blob:http://localhost/3",
        file: fakeFile("voice.mp3", 9999),
        start: 1,
        duration: 5,
        volume: 0.9,
        muted: false,
        sourceIn: 0.5,
      },
    ],
    music: {
      name: "song.mp3",
      url: "blob:http://localhost/4",
      file: fakeFile("song.mp3", 777777),
      volume: 0.5,
      duration: 180,
    },
    pips: [
      {
        id: "pip-1",
        name: "facecam.mp4",
        url: "blob:http://localhost/5",
        file: fakeFile("facecam.mp4", 55555),
        start: 2,
        duration: 4,
        position: "top-left",
        size: "small",
        sourceDuration: 10,
        sourceIn: 1,
        volume: 0.7,
        muted: false,
      },
    ],
  };
}

test("serialise and parse round trip keeps the whole edit", () => {
  const saved = serialiseProject(sampleState());
  const json = JSON.stringify(saved);
  const back = parseProject(json);
  assert.notEqual(back, null);
  assert.equal(back.playhead, 4.5);
  assert.equal(back.orientation, "vertical");
  assert.equal(back.clips.length, 2);
  const first = back.clips[0];
  assert.equal(first.name, "beach.mp4");
  assert.equal(first.fileName, "beach.mp4");
  assert.equal(first.fileSize, 123456);
  assert.equal(first.sourceIn, 2);
  assert.equal(first.sourceOut, 10);
  assert.equal(first.speed, 1.5);
  assert.equal(first.volume, 0.8);
  assert.equal(first.muted, false);
  assert.equal(first.fadeIn, 0.5);
  assert.equal(first.effects.brightness, 120);
  assert.equal(first.effects.contrast, 90);
  assert.equal(back.clips[1].muted, true);
  assert.equal(back.clips[1].transitionIn, 0.5);
  assert.deepEqual(back.overlays, [
    { id: "text-1", text: "Hello", start: 1, end: 3, x: 0.5, y: 0.85, size: 64 },
  ]);
  assert.deepEqual(back.captions, [{ text: "Welcome to the beach", start: 0.5, end: 3 }]);
  assert.equal(back.audioClips.length, 1);
  assert.equal(back.audioClips[0].fileName, "voice.mp3");
  assert.equal(back.audioClips[0].fileSize, 9999);
  assert.equal(back.audioClips[0].sourceIn, 0.5);
  assert.equal(back.audioClips[0].volume, 0.9);
  assert.equal(back.music.name, "song.mp3");
  assert.equal(back.music.fileName, "song.mp3");
  assert.equal(back.music.fileSize, 777777);
  assert.equal(back.music.volume, 0.5);
  assert.equal(back.music.duration, 180);
  assert.equal(back.pips.length, 1);
  assert.equal(back.pips[0].fileName, "facecam.mp4");
  assert.equal(back.pips[0].position, "top-left");
  assert.equal(back.pips[0].size, "small");
  assert.equal(back.pips[0].sourceIn, 1);
  assert.equal(back.pips[0].volume, 0.7);
});

test("a parsed project carries no file and no blob URL", () => {
  const saved = serialiseProject(sampleState());
  const json = JSON.stringify(saved);
  assert.equal(json.includes("blob:"), false);
  assert.equal(json.includes('"file"'), false);
  const back = parseProject(json);
  for (const clip of back.clips) {
    assert.equal(clip.url, null);
    assert.equal(clip.file, null);
  }
  assert.equal(back.music.url, null);
  assert.equal(back.music.file, null);
  assert.equal(back.audioClips[0].url, null);
  assert.equal(back.pips[0].url, null);
});

test("a square project round trips", () => {
  const back = parseProject(JSON.stringify(serialiseProject({ ...sampleState(), orientation: "square" })));
  assert.notEqual(back, null);
  assert.equal(back.orientation, "square");
});

test("an old save with vertical true loads as vertical", () => {
  const saved = serialiseProject(sampleState());
  delete saved.orientation;
  saved.vertical = true;
  const back = parseProject(JSON.stringify(saved));
  assert.notEqual(back, null);
  assert.equal(back.orientation, "vertical");
});

test("an old save with vertical false loads as horizontal", () => {
  const saved = serialiseProject(sampleState());
  delete saved.orientation;
  saved.vertical = false;
  const back = parseProject(JSON.stringify(saved));
  assert.notEqual(back, null);
  assert.equal(back.orientation, "horizontal");
});

test("an old save with no orientation and no vertical loads as horizontal", () => {
  const saved = serialiseProject(sampleState());
  delete saved.orientation;
  delete saved.vertical;
  const back = parseProject(JSON.stringify(saved));
  assert.notEqual(back, null);
  assert.equal(back.orientation, "horizontal");
});

test("a project with no music and no clips round trips", () => {
  const back = parseProject(JSON.stringify(serialiseProject({
    playhead: 0,
    orientation: "horizontal",
    clips: [],
    overlays: [],
    captions: [],
    audioClips: [],
    music: null,
    pips: [],
  })));
  assert.notEqual(back, null);
  assert.equal(back.music, null);
  assert.deepEqual(back.clips, []);
});

test("corrupt data returns null instead of throwing", () => {
  assert.equal(parseProject("not json at all"), null);
  assert.equal(parseProject(""), null);
  assert.equal(parseProject(null), null);
  assert.equal(parseProject(undefined), null);
  assert.equal(parseProject(42), null);
  assert.equal(parseProject([]), null);
  assert.equal(parseProject("{}"), null);
  assert.equal(parseProject(JSON.stringify({ version: 1 })), null);
  assert.equal(parseProject(JSON.stringify({ version: 1, clips: "nope" })), null);
});

test("old data returns null", () => {
  const old = serialiseProject(sampleState());
  delete old.version;
  assert.equal(parseProject(JSON.stringify(old)), null);
  assert.equal(parseProject(JSON.stringify({ ...old, version: 0 })), null);
  assert.equal(parseProject(JSON.stringify({ ...old, version: 2 })), null);
  assert.equal(parseProject(JSON.stringify({ ...old, version: "1" })), null);
});

test("wrong-shaped fields return null", () => {
  const good = serialiseProject(sampleState());
  assert.equal(parseProject(JSON.stringify({ ...good, playhead: "soon" })), null);
  assert.equal(parseProject(JSON.stringify({ ...good, vertical: "yes" })), null);
  assert.equal(parseProject(JSON.stringify({ ...good, captions: {} })), null);
  assert.equal(parseProject(JSON.stringify({ ...good, music: "song.mp3" })), null);
  assert.equal(parseProject(JSON.stringify({ ...good, music: { volume: 0.5 } })), null);
});

test("a bad clip is dropped and the rest of the edit still loads", () => {
  const saved = serialiseProject(sampleState());
  saved.clips.push({ id: "clip-3", name: "broken.mp4" });
  const back = parseProject(JSON.stringify(saved));
  assert.notEqual(back, null);
  assert.equal(back.clips.length, 2);
  assert.equal(back.clips[0].name, "beach.mp4");
});

test("bad numbers are clamped instead of breaking the load", () => {
  const saved = serialiseProject(sampleState());
  saved.clips[0].speed = 99;
  saved.clips[0].volume = -1;
  saved.clips[0].effects = { brightness: 999, contrast: -5 };
  const back = parseProject(JSON.stringify(saved));
  assert.equal(back.clips[0].speed, 4);
  assert.equal(back.clips[0].volume, 0);
  assert.equal(back.clips[0].effects.brightness, 200);
  assert.equal(back.clips[0].effects.contrast, 0);
});

test("matching files by name and size", () => {
  const needed = [
    { id: "clip-1", fileName: "beach.mp4", fileSize: 123456 },
    { id: "clip-2", fileName: "sunset.mp4", fileSize: 654321 },
  ];
  const result = matchProjectFiles(
    [fakeFile("beach.mp4", 123456), fakeFile("sunset.mp4", 654321)],
    needed,
  );
  assert.equal(result.matched["clip-1"].size, 123456);
  assert.equal(result.matched["clip-2"].size, 654321);
  assert.deepEqual(result.missing, []);
});

test("two files with the same name match by size", () => {
  const needed = [{ id: "clip-1", fileName: "clip.mp4", fileSize: 200 }];
  const result = matchProjectFiles(
    [fakeFile("clip.mp4", 100), fakeFile("clip.mp4", 200)],
    needed,
  );
  assert.equal(result.matched["clip-1"].size, 200);
  assert.deepEqual(result.missing, []);
});

test("a file is only used once", () => {
  const needed = [
    { id: "clip-1", fileName: "clip.mp4", fileSize: 100 },
    { id: "clip-2", fileName: "clip.mp4", fileSize: 100 },
  ];
  const result = matchProjectFiles([fakeFile("clip.mp4", 100)], needed);
  assert.equal(Object.keys(result.matched).length, 1);
  assert.equal(result.missing.length, 1);
  assert.equal(result.missing[0].id, "clip-2");
});

test("missing files are reported", () => {
  const needed = [
    { id: "clip-1", fileName: "beach.mp4", fileSize: 123456 },
    { id: "audio-1", fileName: "voice.mp3", fileSize: 9999 },
    { id: "music", fileName: "song.mp3", fileSize: 777777 },
  ];
  const result = matchProjectFiles([fakeFile("beach.mp4", 123456)], needed);
  assert.equal(result.matched["clip-1"].name, "beach.mp4");
  assert.equal(result.missing.length, 2);
  assert.deepEqual(
    result.missing.map((m) => m.id),
    ["audio-1", "music"],
  );
});

test("a file with the wrong name does not match", () => {
  const needed = [{ id: "clip-1", fileName: "beach.mp4", fileSize: 123456 }];
  const result = matchProjectFiles([fakeFile("other.mp4", 123456)], needed);
  assert.deepEqual(result.matched, {});
  assert.equal(result.missing.length, 1);
});
