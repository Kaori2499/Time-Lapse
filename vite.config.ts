import path from "node:path";

import { uxp } from "@bubblydoo/vite-uxp-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

import { uxpCssCompat } from "./scripts/uxp-css-compat.mjs";
import { manifest } from "./uxp.config";

const rootDir = import.meta.dirname;

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss(), uxp(manifest), uxpCssCompat()],
  resolve: {
    alias: {
      "@": path.resolve(rootDir, "./src"),
    },
  },
  build: {
    sourcemap: true,
    minify: false,
    emptyOutDir: false,
  },
  publicDir: "public",
});
