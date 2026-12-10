# Audio overviews

Every tab title, band and System design question has a **🎧 Listen** button. It plays a NotebookLM audio overview from this folder.

## Adding an audio

1. Open the source pack for the topic in [`sources/`](sources/INDEX.md), for example `sources/dl-deploy.md`.
2. In NotebookLM, create a notebook, paste the pack as a source, and generate an Audio Overview. Each pack starts with a suggested prompt.
3. Download it and save it here as `<audio id>.m4a`, for example `audio/dl-deploy.m4a`. `.mp3` and `.wav` also work.
4. Reload the page and press Listen.

The button tries `.m4a`, then `.mp3`, then `.wav`. Nothing downloads until you press it. Without a file it says "Audio not added yet".

## Regenerating the source packs

The packs are built from the catalog, so they match the page:

```sh
node tools/audio-sources.mjs
```

Run it again after changing catalog content. There are 44 packs: 4 tab overviews, 11 Infrastructure bands (Clients covers real-time too), 13 System design (building blocks plus 12 questions), 8 Frontend bands and 8 Delivery bands.

## Git

Audio files are git-ignored (`/audio/*.m4a`, `.mp3`, `.wav`) because they are large. To publish them on GitHub Pages, remove those lines from `.gitignore` and commit the files. Check that you have the right to share the generated audio first.
