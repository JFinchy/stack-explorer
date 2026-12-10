# Listen buttons and NotebookLM source packs

Branch: `triggerfish`
Files changed: `js/app/audio.js`, `js/app/diagram.js`, `js/app/sd.js`, `tools/audio-sources.mjs`, `audio/README.md`, `audio/sources/*.md`, `.gitignore`

## What to verify

44 Listen buttons play NotebookLM audio from `audio/`. The `audio` group in `tests/run-browser.mjs` clicks for real in Chrome: a missing file shows the message, a generated `.wav` plays (muted), playback survives a re-render, and switching tabs pauses it. A human still needs to hear real NotebookLM audio and try Safari and Firefox.

## Steps

1. Generate one audio: open `audio/sources/tab-delivery.md`, paste it into NotebookLM, create an Audio Overview, download it and save it as `audio/tab-delivery.m4a`.
2. Open `index.html#delivery` and press "🎧 Listen" next to the title. It should change to "Pause" and play.
3. Press "Listen" on a band without audio (for example Continuous integration): it shows "Audio not added yet (audio/dl-ci.m4a)".
4. While one plays, start another that exists: the first one pauses.
5. Repeat step 2 in Safari and Firefox from `file://`.

## Pass criteria

- Audio plays from `file://` in Chrome, Safari and Firefox; the button shows Pause while playing and returns to Listen at the end.
- No console errors before any button is pressed.
