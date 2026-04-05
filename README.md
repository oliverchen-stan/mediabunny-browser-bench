# Mediabunny Browser Bench

Browser benchmark suite for [Mediabunny](https://github.com/Vanilagy/mediabunny) that measures how long it takes to normalize common smartphone-style recordings into a standardized `1280x720` MP4 output in the browser.

## What it measures

- `init` time spent building the Mediabunny conversion pipeline
- `execute` time spent decoding, resizing, re-encoding, and muxing
- `finalize` time spent finishing the MP4 output
- total wall-clock time
- realtime factor vs source duration
- output size and throughput
- input clip profile and output verification info

Bundled benchmark results exclude the initial sample download so cross-browser runs stay comparable.

## Standardized output target

Every bundled and uploaded clip is normalized to the same target:

- MP4 container
- AVC/H.264 video at `2.5 Mbps`
- AAC stereo audio at `128 kbps`
- `1280x720`
- `fit: 'contain'`
- `forceTranscode: true` for both tracks

## Bundled corpus

The fixed benchmark suite contains six short smartphone-like clips:

- `1080p30 AVC MP4`
- `4K30 AVC MP4`
- `1080p30 HEVC MP4`
- `4K30 HEVC MP4`
- `4K60 HEVC MP4`
- `Portrait HEVC MP4`

These are **derived benchmark clips**, not raw handset recordings. They were generated from sample footage already present in the Mediabunny repository so the suite can be hosted and reproduced without depending on third-party phone captures. The provenance is also surfaced in the UI.

## Local development

```bash
npm install
npm run dev
```

Other useful commands:

```bash
npm run build
npm run check
npm run test
```

## GitHub Pages

The repo ships with `.github/workflows/deploy-pages.yml`, which builds the Vite app and deploys the `dist/` directory to GitHub Pages on pushes to `main`.

## Canonical vs ad hoc runs

- The bundled suite is the canonical benchmark corpus for comparing browsers.
- Upload mode is there for personal experimentation with your own phone footage, but those results should not be treated as directly comparable to published benchmark runs.
