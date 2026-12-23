# Time-lapse

Photoshop UXP panel for per-canvas time-lapse recording, built with [bubblydoo/uxp-toolkit](https://github.com/bubblydoo/uxp-toolkit). The panel follows the Photoshop UI language.

## What it does

- Shows the active document name, size, and layer count
- **Refresh document info** reads the document with a typed `batchPlay` command
- **Add empty layer** creates a layer through `executeAsModal`

## Build

```bash
bun install
bun run build
```

The plugin files are written to `dist/`.

## Icons

The source artwork is `public/icons/circle-dot.svg`. Photoshop panel icons are more reliable as scaled PNGs, so `bun run icons` rasterizes that SVG into:

- Panel icon: `public/icons/dark@1x.png` (23x23) and `dark@2x.png` (46x46)
- Plugin list icon: `public/icons/plugin-dark@1x.png` (24x24) and `plugin-dark@2x.png` (48x48)

Keep `path` in `uxp.config.ts` as `icons/dark.png`. Do not put `@1x` in the manifest path.
