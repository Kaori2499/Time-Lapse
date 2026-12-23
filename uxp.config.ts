import type { UxpManifest } from "@bubblydoo/vite-uxp-plugin";

import { version } from "./package.json";

export const id = "com.fknow.uxptoolkitdemo";

const panelLabel = {
  cs: "Časosběr",
  da: "Timelapse",
  de: "Zeitraffer",
  default: "Time-lapse",
  es: "Time-lapse",
  fi: "Timelapse",
  fr: "Accéléré",
  hu: "Time-lapse",
  it: "Time-lapse",
  ja: "タイムラプス",
  ko: "타임랩스",
  nb: "Timelapse",
  nl: "Timelapse",
  pl: "Timelapse",
  pt: "Time-lapse",
  ru: "Таймлапс",
  sv: "Timelapse",
  tr: "Timelapse",
  uk: "Таймлапс",
  zh: "延时摄影",
};

export const manifest: UxpManifest = {
  id,
  name: "Time-lapse",
  version,
  main: "index.html",
  manifestVersion: 6,
  host: [
    {
      app: "PS",
      minVersion: "24.2.0",
    },
  ],
  entrypoints: [
    {
      type: "panel",
      id: `${id}.main`,
      label: panelLabel as { default: string },
      minimumSize: { width: 240, height: 192 },
      maximumSize: { width: 2000, height: 2000 },
      preferredDockedSize: { width: 260, height: 192 },
      preferredFloatingSize: { width: 280, height: 192 },
      icons: [
        {
          width: 23,
          height: 23,
          path: "icons/dark.png",
          scale: [1, 2],
          theme: ["darkest", "dark"],
        },
        {
          width: 23,
          height: 23,
          path: "icons/light.png",
          scale: [1, 2],
          theme: ["lightest", "light", "all"],
        },
      ],
    },
  ],
  featureFlags: {
    enableAlerts: true,
    CSSNextSupport: true,
  },
  requiredPermissions: {
    launchProcess: {
      extensions: [".mp4", ""],
      schemes: ["file"],
    },
    localFileSystem: "fullAccess",
  },
  icons: [
    {
      width: 48,
      height: 48,
      path: "icons/plugin-dark.png",
      scale: [1, 2],
      theme: ["darkest", "dark"],
      species: ["pluginList"],
    },
    {
      width: 48,
      height: 48,
      path: "icons/plugin-light.png",
      scale: [1, 2],
      theme: ["lightest", "light", "all"],
      species: ["pluginList"],
    },
  ],
};
