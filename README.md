# reelcut

The video editor that edits itself.

I kept watching friends open a video editor, stare at the timeline, and close it again. The tools are powerful but they ask a lot from you before you get anything done. reelcut is my answer to that: import a video, tell it what you want in plain words, and it does the edit. No account, no subscription, no feature locked behind a paywall. Everything CapCut charges for is in here for free: silence removal, captions, speed, fades, text, vertical export.

## What it is

- A web app you open in your browser. Import clips, preview, trim, split, reorder, add text and captions, change speed and volume, add fades, fix the colours, then export a video file.
- An agent bar. Type "remove the silences" or "make it vertical" and the timeline changes. It tells you what it did in plain words.
- A Rust core (`core/`) that holds the timeline engine: trim, split, delete, reorder, speed, silence detection, caption timing. The same core is compiled to WebAssembly for the browser and will drive the Linux, Windows and iOS shells later.

## How to run it

You need Node 20 or newer and a Rust toolchain.

```bash
# web app
cd web
npm install
npm run dev
```

Open http://localhost:5173. Import a video file and start editing. To build the production version:

```bash
cd web
npm run build
npm run preview
```

To run the Rust core tests:

```bash
cd core
cargo test
```

To rebuild the WebAssembly module after changing the Rust code:

```bash
cd core
wasm-pack build --target web --out-dir ../web/src/wasm --out-name reelcut-core
```

## What works now

- Import one or more video files, preview with play and pause.
- Timeline with trim by dragging clip edges, split at the playhead, delete, reorder, speed, volume, fade in and out, and crossfades between clips. I can speed one clip up or down by telling the agent "speed this clip up" or "set clip 2 speed to 2x", and the voiceover and overlays move with it the same way they do when the whole edit speeds up. Click the small marker between two clips to turn a join into a dissolve, or change its length in the clip panel. Every clip has its own volume from 0 to 100 percent and a mute toggle in the clip panel, and muting keeps the volume so unmuting brings it straight back. The timeline shows "muted" on a muted clip. I can duplicate a clip from the clip panel or by telling the agent "duplicate this clip", and the copy lands right after the original with the same trim, speed, volume and effects. The captions, text overlays, audio track and picture in picture overlays move with it too, so everything after the copy still sits over the picture it belonged to. I fixed moving a clip so its captions, text overlays, audio track and picture in picture overlays travel with it, instead of staying behind while the video moved. You can tell the agent to move a clip too, "move this clip left" or "move clip 2 to the front", and it works the same way. I can trim a clip to the playhead too, from the buttons in the clip panel or by telling the agent "trim this clip to the playhead", and the captions, text overlays, audio track and picture in picture overlays move with the trim the same way they do for the other cuts. I added zoom to the timeline too, so I can pull right in to trim a short clip or zoom out to see a long edit at a glance, and it remembers the zoom when I reload.
- Undo and redo for every timeline edit, with buttons by the timeline and keyboard shortcuts: Space plays or pauses, S splits at the playhead, Delete removes the selected clip, Ctrl+Z undoes, Ctrl+Shift+Z redoes. The shortcuts stay quiet while you type in a field. You can tell the agent "undo that" or "redo" too, and it says so plainly when there is nothing left to undo.
- Text overlays with position and timing, captions you can type or dictate while the video plays (Chrome only), or tell the agent "add a caption hello there" and it drops one at the playhead. I can tell the agent "add text hello there" too, and it drops the words at the playhead for two and a half seconds, or I can name the time or the length instead. If a line of text has a typo, or it sits at the wrong time, I can click Edit on it in the text panel and fix the words, the timing or where it sits without deleting it and starting over. I added a Listen and caption button in the captions panel too, so I can press it and it listens while the video plays, timing each caption to when the words were actually said instead of giving every one the same length. Press Stop when you are done and the video pauses with it. If the listening gets a word wrong, or a caption lands at the wrong time, I can click Edit on it in the captions panel and fix the words or the timing without deleting it and starting over. I can download the captions as an SRT file too, so they go with the video wherever it ends up, from a button in the captions panel or by telling the agent "download the captions as an srt file". If a batch of captions came out wrong, I can take them all out again from a Remove all button in the captions panel or by telling the agent "remove the captions", and the lines of text have a Remove all button and a "remove the text" command too.
- Agent bar: remove the silences, cut the boring parts, add captions, cut the first seconds, make a 30 second cutdown, make it vertical, horizontal or square, speed the whole thing up or down, speed one clip up or down or set its speed, split at a time or split this clip where the playhead sits, jump to a time ("go to 30 seconds", "jump to 1 minute", "go to the start", "go to the end", or the start or end of one clip), trim a clip to the playhead, delete a clip, move a clip left or right, to the front or to the end, add text at the playhead, add a caption at the playhead, remove the captions, remove the text, mute, set volume, add fades, add a crossfade between two clips or between all of them, add music, add picture in picture, save this frame as a picture, download the captions as an srt file, undo that, redo, pick the export size ("export in 720p" or "use 1080p for the export"), and export the video. If the fades are not working, I can tell the agent "remove the fades" and they come straight off every clip. Volume and mute work per clip too: "mute this clip", "unmute clip 2", "set the volume to 50%", "turn the volume down". A plain "mute it" or "set volume to 50%" still hits every clip. The audio track has its own commands too: "mute the audio track", "unmute the audio track", "set the audio track volume to 50%", "remove the audio track".
- Background music: pick an audio file and it plays under your video while you preview, looping to fill the edit. You can change its volume or take it out, and the export mixes it in with the clip audio.
- A separate audio track under the video track. Add voiceover, sound effects or a second music bed, each clip landing at the playhead. Click a clip on the track to change its volume or mute it. The clips play in time with the preview and the export mixes them in with the clip audio and the background music. When you remove silences, cut the boring parts, make a cutdown, duplicate a clip or speed the whole edit up or down, the audio track moves with the edit, so a voiceover stays lined up with the video. I move it the same way when you change one clip's speed. The voiceover also plays at the speed of the video clip under the playhead, in preview and in export, so speeding a clip up no longer cuts the words off halfway through. A short clip loops to fill its slot when the stretch under it is sped up, so it keeps playing for its full length instead of going quiet. A clip trimmed from the left picks up partway through its file now, instead of starting over from the beginning. When a cut lands in the middle of a voiceover clip, the clip splits there too, so the part after the cut picks up where the words left off instead of playing straight across the join. If the voiceover clip you have picked gets split, the panel follows the piece that survives, so it never goes blank on you.
- Picture in picture: add a second video and it sits in a corner of the frame, in time with the preview and baked into the export. It lands at the playhead, bottom right and medium size to start, and you can move it to any corner or make it small or large. Add as many as you like, each one keeps its own corner, size, volume and mute, and you can click one on the track to pick which one the panel is editing. Their sound plays in the preview and mixes into the export too, at the speed of the video clip underneath. Tell the agent "add picture in picture", "remove the picture in picture" or "move the picture in picture to the top left", and it works on the one you have picked. When you remove the silences, cut the boring parts, cut the first seconds, delete a clip or duplicate a clip, the overlays move with the cuts, so each one stays over the part of the video it belongs to. If a cut trims the start of an overlay, it picks up partway through its own video instead of starting over. When a cut lands in the middle of an overlay, I split it there too, so the second half picks up where the picture left off instead of playing straight across the join, just like a voiceover clip does. If the overlay you have picked gets split, the panel follows the piece that survives, so it never goes blank on you. They move with a speed change too, so speeding the whole edit up or down, or one clip on its own, keeps each overlay over the part of the video it belongs to.
- Crossfades between clips: every join can dissolve instead of cutting straight through. Click the small marker between two clips on the timeline, use the slider in the clip panel, or tell the agent "add a crossfade between clip 1 and 2" or "add crossfades between all clips". It starts at half a second, goes up to 2 seconds, and never runs longer than the shorter of the two clips, so trimming or speeding a clip up shortens its dissolves on its own. The preview shows the dissolve and the export blends the two pictures, and both clips play through the window now, so the dissolve is two moving pictures blending instead of a moving picture over a still one. The sound dissolves now too: the clip under the playhead sounds at its share of the dissolve, so the outgoing clip fades out and the incoming one fades in, meeting at half volume on the join instead of cutting. One honest limit stays: the clips sit back to back with no spare frames, so each side replays its edge seconds under the other clip, and the picture steps back at the join, where both sides sit at half strength. That is why the sound still dips to half at the join instead of staying flat. A clip with a dissolve on both sides plays the right edge seconds in each one now. It used to swap the second video in halfway through the clip, and the first frames of the second dissolve could show the wrong picture, so each side has its own video element. A join goes away when one of its clips is deleted, splitting a clip leaves a straight cut between the halves, and reordering a clip drops any dissolve that no longer joins two clips sitting together.
- Colour controls on every clip: brightness, contrast and saturation from 0 to 200 percent, 100 is untouched. You see them live in the preview and they are baked into the export. Tell the agent "make it brighter" or "turn the saturation down" and it changes the selected clip, or all of them if you say so.
- Silence removal reads the real audio of your clips, finds the quiet stretches with the Rust core (WebAssembly when it loads, JavaScript mirror otherwise), and cuts them out.
- Cutting the boring parts uses your captions: it finds the gaps longer than 3 seconds where nobody says anything and cuts them out, leaving half a second of breathing room on each side. Your captions, text overlays and picture in picture overlays move with the cuts.
- Export renders the full sequence to a webm file through canvas and MediaRecorder, with overlays, captions, fades, per-clip volume and mute, and audio. The clip audio is in the export whether or not you added background music. I added a size choice as well: 720p keeps the file smaller, 1080p is the sharpest it gets. I added square export too, since Instagram feed posts are square, so I can pick horizontal, vertical or square before I export and the preview shows the shape I picked. While it records I show you how far along it is, like 12 of 48 seconds done, and you can cancel any time. Cancelling stops the recording and leaves your edit exactly as it was. I also put a Save this frame button next to Export, so you can grab the frame under the playhead as a PNG with the text, captions and colours already on it.
- Vertical 9:16 and horizontal 16:9 output.
- Your edit saves itself as you work, so closing the page or reloading it brings the timeline back. I only store the edit in your browser, not the video files themselves, so you pick them again after a reload and the clips slot back in where they were. There is a Start over button when you want a clean slate.

## What is next

- Native shells for Linux, Windows and iOS using the same Rust core.

## What it can't do yet

- Export is webm (VP9/Opus). MP4 export needs a native encoder and comes with the desktop shell.
- Listening for captions uses your microphone while the video plays, so it needs a quiet room and only works in Chrome. Typed captions work everywhere.
- Silence removal needs an audio track in the clip. A clip with no audio has nothing to remove.
- Cutting the boring parts needs captions, so it knows where nobody is talking. Without captions, remove the silences works from the audio instead.
- Everything runs on your machine. Large files use a lot of memory while exporting.
- Background music plays at normal speed even when a clip is sped up, since it is a bed under the edit, not a voice tied to a clip.
- The editor is a first version. It handles one video track and one audio track, which is enough for most short videos, but it is not a replacement for a full multi-track suite yet.

## Contributing

See CONTRIBUTING.md. Short version: fork it, make the change, add a test, open a pull request. Every change gets reviewed by a human.

## License

MIT. See LICENSE.
