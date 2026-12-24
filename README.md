# Time-lapse

Time-lapse records each Photoshop canvas as its own time-lapse. Turn recording on once for a document. The plugin keeps capturing strokes after you close and reopen Photoshop, until you turn recording off.

## Requirements

- Windows
- Photoshop 24.2 or later
- Generator enabled in Photoshop

## Install

1. Download [Time-lapse-1.0.2.zip](https://github.com/Kaori2499/Time-Lapse/releases/download/v1.0.2-2026-12-24/Time-lapse-1.0.2.zip) and extract it.
2. Open the extracted folder and run `Install.bat`.
3. If the Generator copy fails, right-click `Install.bat` and choose **Run as administrator**.
4. Open Photoshop and go to **Edit → Preferences → Plugins**.
5. Check **Enable Generator**, then restart Photoshop.
6. Open **Plugins → Time-lapse → Time-lapse**.

The installer copies the panel into `%APPDATA%\Adobe\UXP\Plugins\External`, copies the Generator plugin into each detected Photoshop `Plug-ins\Generator` folder, and copies `ffmpeg.exe` into `%APPDATA%\UXPToolkitDemo\ffmpeg`.

## Use

1. Open a document and turn on **Time-lapse Recording**.
2. Edit the canvas. Duration comes from the captured frames at 25 fps. Size is the disk space those frames use.
3. Click **Export video**, then choose where to save the MP4.
4. Click **Delete record**, then **Confirm**, to remove the current canvas recording.

Each canvas stores its own frames under `%APPDATA%\UXPToolkitDemo\records`. Capture records only the canvas, fills the video with that canvas, and uses medium JPEG quality with a 1280 px long side.

## Build from source

```bash
bun install
bun run build
bun run install-ps
```

`bun run package` writes `release/Time-lapse-1.0.2.zip`.

## Icons

The source artwork is `public/icons/circle-dot.svg`. Photoshop panel icons are more reliable as scaled PNGs, so `bun run icons` rasterizes that SVG into:

- Panel icon: `public/icons/dark@1x.png` (23x23) and `dark@2x.png` (46x46)
- Plugin list icon: `public/icons/plugin-dark@1x.png` (24x24) and `plugin-dark@2x.png` (48x48)

Keep `path` in `uxp.config.ts` as `icons/dark.png`. Do not put `@1x` in the manifest path.
