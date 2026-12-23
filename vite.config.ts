import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { uxp } from "@bubblydoo/vite-uxp-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

import { uxpCssCompat } from "./scripts/uxp-css-compat.mjs";
import { manifest } from "./uxp.config";

const rootDir = import.meta.dirname;

const uxpManifestHost = function uxpManifestHost() {
  return {
    name: "uxp-manifest-host",
    closeBundle() {
      const manifestPath = path.resolve(rootDir, "dist/manifest.json");
      const builtManifest = JSON.parse(readFileSync(manifestPath, "utf-8"));
      if (Array.isArray(builtManifest.host)) {
        const [host] = builtManifest.host;
        builtManifest.host = host;
        writeFileSync(manifestPath, JSON.stringify(builtManifest, null, 2));
      }
    },
  };
};

const uxpHostModules = function uxpHostModules() {
  const modules = new Map([
    ["fs", "\0uxp-host-fs"],
    ["node:fs", "\0uxp-host-fs"],
    ["os", "\0uxp-host-os"],
    ["node:os", "\0uxp-host-os"],
  ]);

  return {
    name: "uxp-host-modules",
    enforce: "pre" as const,
    load(id: string) {
      if (id === "\0uxp-host-fs") {
        return 'const hostFs = require("fs"); export default hostFs;';
      }
      if (id === "\0uxp-host-os") {
        return 'const hostOs = require("os"); export default hostOs;';
      }
      return null;
    },
    resolveId(source: string) {
      return modules.get(source) ?? null;
    },
  };
};

export default defineConfig({
  base: "./",
  plugins: [
    uxpHostModules(),
    react(),
    tailwindcss(),
    uxp(manifest),
    uxpCssCompat(),
    uxpManifestHost(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(rootDir, "./src"),
    },
  },
  build: {
    sourcemap: true,
    minify: false,
    emptyOutDir: false,
    rollupOptions: {
      external: ["fs", "os", "uxp"],
    },
  },
  publicDir: "public",
});
