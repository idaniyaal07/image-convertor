# Image Convertor

Local desktop app for **batch-converting thousands of images** between formats. Nothing is uploaded — all processing happens on your machine via [Sharp](https://sharp.pixelplumbing.com/) (libvips).

## Features

- **Any → any** among supported formats
- Folder or multi-file selection, drag & drop, recursive scan
- Bounded concurrency (default 2–4) for 8,000+ images without freezing
- Progress, pause / resume / cancel, stats (sizes, speed, duration)
- Safe output: sibling `folder_webp` (etc.), never deletes or overwrites originals
- Skip / replace / rename existing outputs (skip = crash-safe resume)
- Failed-file list + retry
- Conversion log (UI ring buffer + `conversion.log` in output folder)

## Supported formats

| Direction | Formats |
|-----------|---------|
| **Input** | JPEG/JPG, PNG, WebP, AVIF, TIFF, GIF, BMP, SVG |
| **Output** | WebP, JPEG, PNG, AVIF, TIFF, GIF |

Default: **WebP @ 85%**, sibling output folder, **skip** existing files.

## Metadata behavior

| Item | Behavior |
|------|----------|
| EXIF orientation | Applied to pixels (`.rotate()`), then baked in |
| ICC color profile | Preserved when present |
| Camera EXIF / XMP | Generally **not** preserved after encode |
| DPI / density | Kept when Sharp can carry it through `.withMetadata()` |

## Requirements

- Windows 10+ (also works on macOS/Linux)
- Node.js 20+

## Run (development)

```bash
npm install
npm run dev
```

## Tests

```bash
npm run test:fixtures
npm run test:bench          # 2000 images
npm run test:bench -- 8000  # larger run
```

## Safety

- Original files are **only read**, never deleted by the app
- Same-path overwrite of the source file is refused
- Prefer sibling folders (`photos` → `photos_webp`) so JPG/PNG stay untouched

## Architecture

- **Electron main**: scan, Sharp conversion, batch queue, IPC
- **Preload**: narrow API bridge
- **React renderer**: state-machine UI (empty → scan → ready → converting → complete)

Images are converted file-to-file; the UI never loads pixel data.
