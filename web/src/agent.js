// agent.js: the agent bar. Rule-based intent parsing, no keys, no
// backend. Every command returns a plain description of the edit it
// wants, and the app applies it to the real timeline.
//
// parseCommand(text, context) returns one of:
//   { kind: "remove-silences" }
//   { kind: "cut-boring-parts" }
//   { kind: "add-captions" }
//   { kind: "add-caption", text, start, end }
// "add a caption hello there" drops one caption at the playhead,
// lasting 2.5 seconds, the same length as a dictated one. "add a
// caption hello there from 2 to 5" names the time instead, and
// "add a caption hello there for 4 seconds" names the length.
// The timing never runs past the end of the edit and is never
// shorter than half a second.
//   { kind: "cut-first", seconds }
//   { kind: "cutdown", seconds }
//   { kind: "make-vertical" } | { kind: "make-horizontal" } | { kind: "make-square" }
//   { kind: "speed-all", factor }
//   { kind: "speed-clip", index, mode, value }
// "speed this clip up", "slow clip 2 down", "speed clip 2 to 2x",
// "set clip 2 speed to 1.5x", "make this clip faster". With no
// number named it moves the speed one slider step (0.25x). An
// index of -1 means the selected clip. A plain "speed it up" has
// no clip in it and still speeds the whole thing.
//   { kind: "split-at", seconds }
// "split at 10 seconds" splits the clip under that time, and
// "split this clip", "split here" and "split at the playhead"
// split at the playhead instead, so you never have to name a
// time when you are already parked on the cut.
//   { kind: "seek", seconds } | { kind: "seek", to }
//   { kind: "seek-clip", index, edge }
// "go to 30 seconds", "jump to 1 minute", "go to 2 minutes
// 30 seconds", "go to the start", "go to the end". "to" is
// "start" or "end" for the named ends, otherwise seconds is
// the time to jump to. "go to the start of this clip" jumps
// to the start of the selected clip, or "clip 2" when one is
// named, and "end" jumps to the end of it. An index of -1
// means the selected clip. A seek is not an edit, so the app
// does not record it in the undo history, and a time past the
// end clamps to the end instead of breaking anything.
//   { kind: "trim-to-playhead", side, index }
// "trim this clip to the playhead" trims the selected clip, "trim
// the end of clip 2 to the playhead" names one. With no side named
// it trims the start, so the clip begins where the playhead sits.
// An index of -1 means the selected clip.
//   { kind: "delete-clip", index }
//   { kind: "duplicate-clip", index }
// "duplicate this clip" and "copy clip 2" copy a clip and put
// the copy right after it. An index of -1 means the selected clip.
//   { kind: "move-clip", index, to }
// "move this clip left", "move clip 2 to the front", "move the
// second clip right". "to" is "left", "right", "front" or "end".
// An index of -1 means the selected clip.
//   { kind: "add-text", text, start, end }
// "add text hello there" drops the words at the playhead,
// lasting 2.5 seconds, the same length as a dictated caption.
// "add text hello there from 2 to 5" names the time instead,
// and "add text hello there for 4 seconds" names the length.
// The timing never runs past the end of the edit and is never
// shorter than half a second.
//   { kind: "mute" } | { kind: "set-volume", volume }
//   { kind: "mute-clip", index } | { kind: "unmute-clip", index }
//   { kind: "set-clip-volume", volume, index }
//   { kind: "adjust-clip-volume", delta, index }
// "mute this clip" and "set the volume to 50%" act on one clip:
// the selected clip, or "clip 2" when a number is given. A plain
// "mute it" or "set volume to 50%" still hits every clip.
//   { kind: "fade-all", seconds }
//   { kind: "remove-fades" }
// "add a fade" puts one at the start and end of every clip,
// "remove the fades" takes them off again.
//   { kind: "add-crossfade", index, rightIndex, seconds }
//   { kind: "add-crossfade-all", seconds }
//   { kind: "remove-crossfade", index, rightIndex }
//   { kind: "remove-crossfade-all" }
// "add a crossfade between clip 1 and 2" names the join, a bare
// "add a crossfade" works on the join after the selected clip, and
// "add crossfades between all clips" does every join at once.
// An index of -1 means the selected clip.
//   { kind: "add-music" }
//   { kind: "remove-music" }
//   { kind: "set-music-volume", volume }
//   { kind: "mute-audio-track" } | { kind: "unmute-audio-track" }
//   { kind: "set-audio-track-volume", volume }
//   { kind: "remove-audio-track" }
//   { kind: "set-effect", effect, mode, value, scope }
//   { kind: "reset-effects", scope }
//   { kind: "add-pip" }
//   { kind: "remove-pip" }
//   { kind: "move-pip", position }
// "add picture in picture" opens the file picker, since the app
// needs a video file to use as the overlay. "move the picture in
// picture to the top left" takes one of the four corners.
//   { kind: "save-frame" }
// "save this frame", "download this frame as a picture", "save
// this frame as a png". Saving a frame is not an edit, so the app
// does not record it in the undo history.
//   { kind: "download-captions" }
// "download the captions", "download the captions as an srt file",
// "export the captions as srt". Downloading is not an edit either.
//   { kind: "remove-captions" }
// "remove the captions", "clear the captions", "take the captions
// out". Takes every caption out at once, so a wrong batch does not
// need deleting one by one.
//   { kind: "remove-text" }
// "remove the text", "clear the text", "take the text out". Takes
// every line of text out at once, the same way.
//   { kind: "undo" } | { kind: "redo" }
// "undo", "undo that", "undo the last change", "redo". Undo and
// redo are not edits, so the app does not record them in the
// undo history the way a real edit is recorded.
//   { kind: "export-video" }
// "export the video", "export it", "render the video", "start
// the export". Starting an export is not an edit either, so it
// never touches undo.
//   { kind: "set-export-size", size }
// "export in 720p", "make the export 720p", "use 1080p for the
// export". Naming a size changes the size, it never starts an
// export, and the choice is saved with the project.
//   { kind: "unknown", text }
//
// context is { clipCount, duration } so the parser can sanity check
// numbers before the app does any work.

function num(text) {
  const m = text.match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : null;
}

// Clamp a seek target to the timeline, so asking for a time past
// the end lands on the end instead of breaking anything. A
// timeline with no length yet has nowhere to go.
export function clampSeek(seconds, duration) {
  if (!duration || duration <= 0) return 0;
  return Math.max(0, Math.min(duration, seconds));
}

// Work out where a caption or a text overlay lands: at the
// time named, or at the playhead, lasting 2.5 seconds unless
// told otherwise, never running past the end of the edit and
// never shorter than half a second. A playhead parked at the
// very end still gets one, pulled back just enough to fit.
export function overlayTiming({ start, end, playhead = 0, duration = 0 }) {
  const wanted = Math.max(0, start ?? playhead);
  const latestStart = duration > 0 ? Math.max(0, duration - 0.5) : wanted;
  const at = Math.min(wanted, latestStart);
  let to = end ?? at + 2.5;
  if (duration > 0) to = Math.min(to, duration);
  return { start: at, end: Math.max(to, at + 0.5) };
}

// Older name, kept so existing imports keep working.
export const captionTiming = overlayTiming;

export function parseCommand(rawText, context = {}) {
  const text = rawText.trim().toLowerCase();
  if (!text) return { kind: "unknown", text: rawText };

  // "save this frame", "download this frame as a picture",
  // "save this frame as a png". This comes first, so "save" never
  // reads as some other verb further down.
  if (/(?:save|download)(?: this| the| a)? frame/.test(text)) {
    return { kind: "save-frame" };
  }

  // "download the captions", "download the captions as an srt
  // file", "export the captions as srt". This comes before the
  // plain "add captions" rule below, so it never starts dictation.
  if (/(?:download|export|save)(?: the)? captions?(?: as (?:an? )?srt(?: file)?)?/.test(text)) {
    return { kind: "download-captions" };
  }

  // "remove the captions", "clear the captions", "take the
  // captions out". This sits up here with the other caption rules,
  // so it never reads as adding captions or downloading them.
  if (
    /(?:remove|clear|delete|drop|get rid of)(?: the| all| all the)? captions?\b/.test(text) ||
    /take (?:the |all )?captions? out\b/.test(text)
  ) {
    return { kind: "remove-captions" };
  }

  // "remove the text", "clear the text", "take the text out".
  // Takes every line of text out at once, so a wrong batch does
  // not need deleting one by one. This sits with the caption rules
  // above, so it never reads as adding text.
  if (
    /(?:remove|clear|delete|drop|get rid of)(?: the| all| all the)? (?:text|text overlays?)\b/.test(text) ||
    /take (?:the |all )?text out\b/.test(text)
  ) {
    return { kind: "remove-text" };
  }

  // "undo", "undo that", "undo the last change", "redo",
  // "redo that". Undo and redo are not edits, so the app does
  // not record them in history. These come early, so "undo"
  // never reads as some other verb further down.
  if (/\bundo\b/.test(text)) {
    return { kind: "undo" };
  }
  if (/\bredo\b/.test(text)) {
    return { kind: "redo" };
  }

  // "export in 720p", "make the export 720p", "use 1080p for the
  // export". This comes before the plain export rule below, so
  // naming a size changes the size instead of starting an export.
  const exportSize = text.match(
    /(?:export|render)(?: in| at)? (720p|1080p)\b|(?:make|set) (?:the )?export (?:size )?(?:to )?(720p|1080p)\b|(?:use|switch)(?: to)? (720p|1080p) for (?:the )?export/,
  );
  if (exportSize) {
    const size = exportSize[1] || exportSize[2] || exportSize[3];
    return { kind: "set-export-size", size };
  }

  // "export the video", "export it", "render the video",
  // "start the export". This comes after the captions download
  // rule, so "export the captions as srt" still downloads the
  // captions instead of starting an export.
  if (
    /^(?:export|render)(?: the| this)?(?: video| movie| it)?$/.test(text) ||
    /(?:export|render) (?:the |this )?(?:video|movie|it)\b/.test(text) ||
    /start (?:the )?export/.test(text)
  ) {
    return { kind: "export-video" };
  }

  if (/silence/.test(text) && /remov|cut|delete|drop|get rid/.test(text)) {
    return { kind: "remove-silences" };
  }

  // "cut the boring parts", "remove the boring bits",
  // "cut out the dead air", "tighten it up".
  if (/boring|dead air|tighten/.test(text) && /cut|remov|drop|get rid|tighten/.test(text)) {
    return { kind: "cut-boring-parts" };
  }

  // "add a caption hello there", "add caption 'hello there'
  // from 2 to 5", "add a caption hello there for 4 seconds".
  // This comes before the plain "add captions" rule below, so a
  // caption with words in it never starts the dictation instead.
  // The quoted text form mirrors add-text.
  const addCaption = rawText.match(
    /add (?:a )?caption[ "“'](.+?)[ "”']?(?: from (\d+(?:\.\d+)?) ?(?:s|seconds?)? ?(?:to|-) ?(\d+(?:\.\d+)?) ?(?:s|seconds?)?)?(?: for (\d+(?:\.\d+)?) ?(?:s|seconds?)?)?\s*$/i,
  );
  if (addCaption) {
    const start = addCaption[2] ? parseFloat(addCaption[2]) : context.playhead ?? 0;
    const end = addCaption[3]
      ? parseFloat(addCaption[3])
      : addCaption[4]
        ? start + parseFloat(addCaption[4])
        : null;
    const timing = overlayTiming({
      start,
      end,
      playhead: context.playhead ?? 0,
      duration: context.duration ?? 0,
    });
    return {
      kind: "add-caption",
      // The match keeps an opening quote in the text, so strip
      // a matching pair of quotes off the ends.
      text: addCaption[1].trim().replace(/^["“']|["”']$/g, ""),
      ...timing,
    };
  }

  if (/caption/.test(text) && /add|generate|create|transcri/.test(text)) {
    return { kind: "add-captions" };
  }

  if (/vertical/.test(text) || /9:16/.test(text) || /portrait/.test(text) || /for (tiktok|reels|shorts)/.test(text)) {
    return { kind: "make-vertical" };
  }
  if (/horizontal/.test(text) || /16:9/.test(text) || /landscape/.test(text) || /for youtube/.test(text)) {
    return { kind: "make-horizontal" };
  }

  // "make it square", "square", "make it 1:1", "make it 1 by 1".
  // This sits after the vertical and horizontal rules, so those
  // still win when one is named too. The bare word only counts
  // on its own, so "add text square" still adds the words
  // instead of changing the shape.
  if (
    /make (?:it |this |the video )?(?:a )?square/.test(text) ||
    /^square$/.test(text) ||
    /square (?:format|video|export|orientation)/.test(text) ||
    /1\s*:\s*1/.test(text) ||
    /1 by 1/.test(text)
  ) {
    return { kind: "make-square" };
  }

  // "make a 30 second cutdown", "make a 60 second version",
  // "cut it down to 30 seconds".
  const cutdownMatch =
    text.match(/make (?:a )?(\d+(?:\.\d+)?)\s*(?:second|sec|s)\b.{0,12}(?:cutdown|cut|version|clip)/) ||
    text.match(/cut (?:it |this |the video )?down to (\d+(?:\.\d+)?)\s*(?:second|sec|s)/);
  if (cutdownMatch) {
    return { kind: "cutdown", seconds: parseFloat(cutdownMatch[1]) };
  }

  const cutFirst = text.match(/cut (?:the )?first (\d+(?:\.\d+)?)\s*(?:seconds?|secs?|s\b)/);
  if (cutFirst) {
    return { kind: "cut-first", seconds: parseFloat(cutFirst[1]) };
  }

  // One clip's speed: "speed this clip up", "slow clip 2 down",
  // "speed clip 2 to 2x", "set clip 2 speed to 1.5x", "make this
  // clip faster". This comes before the whole-edit speed rules,
  // so a clip named here never reads as the whole thing. A plain
  // "speed it up" has no clip in it and still speeds everything.
  const clipSpeedTarget =
    text.match(/(?:this|the selected|that) clip/) || text.match(/clip (\d+)/);
  if (clipSpeedTarget && /(?:speed|slow|faster|slower)/.test(text)) {
    const index = clipSpeedTarget[1]
      ? parseInt(clipSpeedTarget[1], 10) - 1
      : context.selectedIndex ?? -1;
    const setTo = text.match(/(?:speed|to|at) (\d+(?:\.\d+)?)\s*x/);
    if (setTo) {
      return { kind: "speed-clip", index, mode: "set", value: parseFloat(setTo[1]) };
    }
    const down = /slow|slower|\bdown\b/.test(text);
    return { kind: "speed-clip", index, mode: "delta", value: down ? -0.25 : 0.25 };
  }

  const speedUp = text.match(/speed (?:it |the (?:whole )?(?:thing|video) )?up/);
  const speedDown = text.match(/slow (?:it |the (?:whole )?(?:thing|video) )?down/);
  const speedTo = text.match(/speed (?:it |the (?:whole )?(?:thing|video) )?(?:to|at) (\d+(?:\.\d+)?)x/);
  if (speedTo) {
    return { kind: "speed-all", factor: parseFloat(speedTo[1]) };
  }
  if (speedUp) {
    const f = num(text.replace(/speed (?:it |the (?:whole )?(?:thing|video) )?up/, ""));
    return { kind: "speed-all", factor: f || 1.5 };
  }
  if (speedDown) {
    return { kind: "speed-all", factor: 0.75 };
  }

  // "split this clip", "split here", "split at the playhead".
  // Splitting where the playhead sits, so you never have to
  // name a time when you are already parked on the cut. This
  // comes before the numbered split rule below, so a playhead
  // split never falls through to it.
  if (/split (?:this clip|here|at the playhead|the clip)\b/.test(text)) {
    return { kind: "split-at", seconds: context.playhead ?? 0 };
  }

  const splitAt = text.match(/split (?:at|around) (\d+(?:\.\d+)?)\s*(?:seconds?|secs?|s\b)?/);
  if (splitAt) {
    return { kind: "split-at", seconds: parseFloat(splitAt[1]) };
  }

  // Jumping to a time: "go to 30 seconds", "jump to 1 minute",
  // "go to 2 minutes 30 seconds", "go to the start", "go to the
  // end". "go to the start of this clip" and "go to the end of
  // clip 2" jump to the edge of one clip instead. A bare number
  // reads as seconds. This comes after the split rule, so
  // "split at 10 seconds" never reads as a jump.
  const seekClip = text.match(
    /(?:go|jump|skip) to the (start|beginning|end) of (?:(?:this|the selected|that) clip|clip (\d+))/,
  );
  if (seekClip) {
    return {
      kind: "seek-clip",
      index: seekClip[2] ? parseInt(seekClip[2], 10) - 1 : context.selectedIndex ?? -1,
      edge: seekClip[1] === "end" ? "end" : "start",
    };
  }
  const seekEdge = text.match(/(?:go|jump|skip) to the (start|beginning|end)\b/);
  if (seekEdge) {
    return seekEdge[1] === "end" ? { kind: "seek", to: "end" } : { kind: "seek", to: "start" };
  }
  const seekTime = text.match(
    /(?:go|jump|skip) to (?:(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m)\s*)?(?:(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|s)\b)?/,
  );
  if (seekTime && (seekTime[1] !== undefined || seekTime[2] !== undefined)) {
    const minutes = seekTime[1] ? parseFloat(seekTime[1]) : 0;
    const seconds = seekTime[2] ? parseFloat(seekTime[2]) : 0;
    return { kind: "seek", seconds: minutes * 60 + seconds };
  }
  const seekBare = text.match(/(?:go|jump|skip) to (\d+(?:\.\d+)?)\s*$/);
  if (seekBare) {
    return { kind: "seek", seconds: parseFloat(seekBare[1]) };
  }

  // "trim this clip to the playhead", "trim the start of this clip
  // to the playhead", "trim the end of clip 2 to the playhead".
  // With no side named it trims the start. A number names the clip,
  // otherwise it is the selected one.
  if (/trim .* to the playhead/.test(text)) {
    const side = /end|after/.test(text) ? "end" : "start";
    const named = text.match(/clip (\d+)/);
    const index = named
      ? parseInt(named[1], 10) - 1
      : context.selectedIndex ?? -1;
    return { kind: "trim-to-playhead", side, index };
  }

  const deleteClip = text.match(/delete clip (\d+)/);
  if (deleteClip) {
    return { kind: "delete-clip", index: parseInt(deleteClip[1], 10) - 1 };
  }
  if (/delete (?:this|the) clip/.test(text)) {
    return { kind: "delete-clip", index: context.selectedIndex ?? 0 };
  }

  // "duplicate this clip", "copy this clip", "duplicate clip 2".
  // With no clip named, the selected clip is the target, so an
  // index of -1 means whichever clip is selected and the app
  // sorts it out.
  const duplicateClip = text.match(/(?:duplicate|copy) clip (\d+)/);
  if (duplicateClip) {
    return { kind: "duplicate-clip", index: parseInt(duplicateClip[1], 10) - 1 };
  }
  if (/(?:duplicate|copy) (?:this|the selected|that) clip/.test(text)) {
    return { kind: "duplicate-clip", index: context.selectedIndex ?? -1 };
  }

  // Reordering: "move this clip left", "move clip 2 right",
  // "move the second clip to the front", "move this clip to the
  // end". "left" and "earlier" mean one place earlier, "right"
  // and "later" one place later. A number or an ordinal names
  // the clip, otherwise it is the selected one, so an index of
  // -1 means whichever clip is selected and the app sorts it out.
  const ORDINALS = {
    first: 0,
    second: 1,
    third: 2,
    fourth: 3,
    fifth: 4,
    sixth: 5,
    seventh: 6,
    eighth: 7,
    ninth: 8,
    tenth: 9,
  };
  if (/move/.test(text) && /clip/.test(text) && !/picture in picture/.test(text)) {
    const named = text.match(/clip (\d+)/);
    const ordinal = text.match(/(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth) clip/);
    const thisClip = /(?:this|the selected|that) clip/.test(text);
    if (named || ordinal || thisClip) {
      const index = named
        ? parseInt(named[1], 10) - 1
        : ordinal
          ? ORDINALS[ordinal[1]]
          : context.selectedIndex ?? -1;
      if (/to the (front|start|beginning)/.test(text)) {
        return { kind: "move-clip", index, to: "front" };
      }
      if (/to the (end|back)/.test(text)) {
        return { kind: "move-clip", index, to: "end" };
      }
      if (/\b(left|earlier)\b/.test(text)) {
        return { kind: "move-clip", index, to: "left" };
      }
      if (/\b(right|later)\b/.test(text)) {
        return { kind: "move-clip", index, to: "right" };
      }
    }
  }

  // "add text hello there", "add text 'hello there' from 2 to
  // 5", "add text hello there for 4 seconds". Same shapes as
  // add-caption, so the words land at the playhead unless a
  // time or a length is named.
  const addText = rawText.match(
    /add (?:text|title|words?)[ "“'](.+?)[ "”']?(?: from (\d+(?:\.\d+)?) ?(?:s|seconds?)? ?(?:to|-) ?(\d+(?:\.\d+)?) ?(?:s|seconds?)?)?(?: for (\d+(?:\.\d+)?) ?(?:s|seconds?)?)?\s*$/i,
  );
  if (addText) {
    const start = addText[2] ? parseFloat(addText[2]) : context.playhead ?? 0;
    const end = addText[3]
      ? parseFloat(addText[3])
      : addText[4]
        ? start + parseFloat(addText[4])
        : null;
    const timing = overlayTiming({
      start,
      end,
      playhead: context.playhead ?? 0,
      duration: context.duration ?? 0,
    });
    return {
      kind: "add-text",
      // The match keeps an opening quote in the text, so strip
      // a matching pair of quotes off the ends.
      text: addText[1].trim().replace(/^["“']|["”']$/g, ""),
      ...timing,
    };
  }

  if (/picture in picture/.test(text)) {
    if (/remov|delete|drop|get rid|take .* out/.test(text)) {
      return { kind: "remove-pip" };
    }
    const move = text.match(/to the (top left|top right|bottom left|bottom right)/);
    if (/move/.test(text) && move) {
      return { kind: "move-pip", position: move[1].replace(" ", "-") };
    }
    if (/add/.test(text)) {
      return { kind: "add-pip" };
    }
  }

  if (/add (?:some |a |the )?music/.test(text) || /add (?:a |some )?song/.test(text)) {
    return { kind: "add-music" };
  }

  if (/music/.test(text) && /remov|take .* out|delete|drop|get rid/.test(text)) {
    return { kind: "remove-music" };
  }

  const musicVolume = text.match(/music volume (?:to )?(\d{1,3})\s*(?:%|percent)?/);
  if (musicVolume) {
    return { kind: "set-music-volume", volume: Math.min(100, parseInt(musicVolume[1], 10)) / 100 };
  }
  if (/turn the music down/.test(text) || /music (?:quieter|down)/.test(text)) {
    return { kind: "set-music-volume", volume: 0.25 };
  }
  if (/turn the music up/.test(text) || /music (?:louder|up)/.test(text)) {
    return { kind: "set-music-volume", volume: 0.75 };
  }

  // The audio track: "mute the audio track", "unmute the audio
  // track", "set the audio track volume to 50%", "remove the audio
  // track". These come before the clip mute rules below, so "mute
  // the audio track" does not read as muting a video clip. Unmute
  // is checked first because it contains "mute".
  if (/audio track/.test(text)) {
    if (/unmute/.test(text)) {
      return { kind: "unmute-audio-track" };
    }
    if (/mute/.test(text)) {
      return { kind: "mute-audio-track" };
    }
    if (/remov|delete|drop|get rid|take .* out/.test(text)) {
      return { kind: "remove-audio-track" };
    }
    const audioVolume = text.match(/volume (?:to )?(\d{1,3})\s*(?:%|percent)?/);
    if (audioVolume) {
      return { kind: "set-audio-track-volume", volume: Math.min(100, parseInt(audioVolume[1], 10)) / 100 };
    }
  }

  // Per-clip mute and volume. "mute this clip", "unmute clip 2",
  // "set the volume to 50%", "turn the volume down". With no clip
  // named, the selected clip is the target, so index -1 means
  // "whichever clip is selected" and the app sorts it out.
  const clipTarget = text.match(/(?:this|the selected|that) clip/) ||
    text.match(/clip (\d+)/);
  const clipIndex = clipTarget
    ? clipTarget[1]
      ? parseInt(clipTarget[1], 10) - 1
      : context.selectedIndex ?? -1
    : null;
  if (/unmute/.test(text) && clipIndex !== null) {
    return { kind: "unmute-clip", index: clipIndex };
  }
  if (/mute/.test(text) && clipIndex !== null) {
    return { kind: "mute-clip", index: clipIndex };
  }
  const clipVolume = text.match(
    /set (?:the volume|this clip'?s volume|the volume of (?:this|the selected|that) clip|clip (\d+) volume|the volume of clip (\d+)) to (\d{1,3})\s*(?:%|percent)?/,
  );
  if (clipVolume) {
    const named = clipVolume[1] ? parseInt(clipVolume[1], 10) - 1 : clipVolume[2] ? parseInt(clipVolume[2], 10) - 1 : null;
    return {
      kind: "set-clip-volume",
      volume: Math.min(100, parseInt(clipVolume[3], 10)) / 100,
      index: named ?? context.selectedIndex ?? -1,
    };
  }
  const turnVolume = text.match(/turn (?:the volume|this clip'?s volume|the volume of (?:this|the selected|that) clip) (up|down)(?: (\d{1,3})\s*(?:%|percent)?)?/);
  if (turnVolume) {
    const step = turnVolume[2] ? parseInt(turnVolume[2], 10) / 100 : 0.25;
    return {
      kind: "adjust-clip-volume",
      delta: turnVolume[1] === "down" ? -step : step,
      index: context.selectedIndex ?? -1,
    };
  }

  // A bare "unmute it" means the selected clip, not every clip.
  if (/unmute/.test(text)) {
    return { kind: "unmute-clip", index: clipIndex ?? context.selectedIndex ?? -1 };
  }

  if (/mute/.test(text)) {
    return { kind: "mute" };
  }
  const volume = text.match(/(?:set |turn )?volume (?:to )?(\d{1,3})\s*(?:%|percent)?/);
  if (volume) {
    return { kind: "set-volume", volume: Math.min(100, parseInt(volume[1], 10)) / 100 };
  }

  // Crossfades: "add a crossfade between clip 1 and 2",
  // "add crossfades between all clips", "remove the crossfade".
  // A bare "add a crossfade" works on the join after the selected
  // clip. An optional length like "a 1 second crossfade" sets the
  // duration, otherwise it starts at half a second.
  if (/crossfade/.test(text)) {
    const lengthMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:second|sec|s)\s*crossfade/);
    const seconds = lengthMatch ? parseFloat(lengthMatch[1]) : null;
    if (/all|every/.test(text)) {
      if (/remov|delete|drop|get rid|take .* out/.test(text)) {
        return { kind: "remove-crossfade-all" };
      }
      if (/add|put/.test(text)) {
        return { kind: "add-crossfade-all", seconds: seconds ?? 0.5 };
      }
    }
    const between = text.match(/between clip (\d+) and (?:clip )?(\d+)/);
    if (between) {
      const left = parseInt(between[1], 10) - 1;
      const right = parseInt(between[2], 10) - 1;
      if (/remov|delete|drop|get rid|take .* out/.test(text)) {
        return { kind: "remove-crossfade", index: left, rightIndex: right };
      }
      return { kind: "add-crossfade", index: left, rightIndex: right, seconds: seconds ?? 0.5 };
    }
    if (/remov|delete|drop|get rid|take .* out/.test(text)) {
      return { kind: "remove-crossfade", index: -1 };
    }
    if (/add|put/.test(text)) {
      return { kind: "add-crossfade", index: -1, seconds: seconds ?? 0.5 };
    }
  }

  // "remove the fades", "take the fades out". The agent can add
  // fades, so it should be able to take them off too. This sits
  // before the fade rule below, so "remove" never reads as adding
  // one, and "crossfade" never lands here because the word has no
  // space before "fade" in it.
  if (
    /(?:remove|clear|delete|drop|get rid of)(?: the| all| all the)? fades?\b/.test(text) ||
    /take (?:the |all )?fades? out\b/.test(text)
  ) {
    return { kind: "remove-fades" };
  }

  const fade = text.match(/add (?:a )?fade(?:s)?(?: of (\d+(?:\.\d+)?) ?(?:s|seconds?)?)?/);
  if (fade) {
    return { kind: "fade-all", seconds: fade[1] ? parseFloat(fade[1]) : 0.5 };
  }

  // Colour effects: "make it brighter", "more contrast",
  // "turn the saturation down", "set brightness to 150%".
  // A plain word moves the value 20 points, a number sets the step.
  // "all clips", "every clip" or "the whole thing" targets every
  // clip, otherwise the selected one.
  const scope = /all clips|every clip|the whole (?:thing|video)|everything/.test(text) ? "all" : "selected";
  if (/reset (?:the )?(colou?rs?|effects?)/.test(text)) {
    return { kind: "reset-effects", scope };
  }
  let effect = null;
  if (/bright|dark/.test(text)) effect = "brightness";
  else if (/contrast/.test(text)) effect = "contrast";
  else if (/saturat/.test(text)) effect = "saturation";
  if (effect) {
    const setMatch = text.match(/(?:set|make) (?:the )?(\w+)(?: to)? (\d+)\s*(?:%|percent)?/);
    if (setMatch && setMatch[1] === effect) {
      return { kind: "set-effect", effect, mode: "set", value: Math.min(200, parseInt(setMatch[2], 10)), scope };
    }
    const down = /darker|dimmer|\bdown\b|less|lower|decreas|reduc/.test(text);
    const stepMatch = text.match(/(\d+)\s*(?:%|percent)/);
    const step = stepMatch ? parseInt(stepMatch[1], 10) : 20;
    return { kind: "set-effect", effect, mode: "delta", value: down ? -step : step, scope };
  }

  return { kind: "unknown", text: rawText };
}

// One line of help the bar can show when it does not understand.
export const EXAMPLE_COMMANDS = [
  "remove the silences",
  "cut the boring parts",
  "add captions",
  "add a caption hello there",
  "remove the captions",
  "remove the text",
  "cut the first 5 seconds",
  "make a 30 second cutdown",
  "make it vertical",
  "make it square",
  "speed the whole thing up",
  "speed this clip up",
  "split at 10 seconds",
  "split this clip",
  "go to 30 seconds",
  "trim this clip to the playhead",
  "duplicate this clip",
  "move this clip left",
  "undo that",
  "export in 720p",
  "export the video",
  "add text hello world",
  "mute it",
  "mute this clip",
  "set the volume to 50%",
  "add a crossfade between clip 1 and 2",
  "remove the fades",
  "mute the audio track",
  "make it brighter",
  "add music",
  "add picture in picture",
  "save this frame",
  "download the captions as an srt file",
];
