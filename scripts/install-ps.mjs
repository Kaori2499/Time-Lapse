import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const { join } = path;

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");
const manifest = JSON.parse(readFileSync(join(dist, "manifest.json"), "utf-8"));
const pluginId = manifest.id;
const { version } = manifest;
const folderName = `${pluginId}_${version}`;

const appData = process.env.APPDATA || join(homedir(), "AppData", "Roaming");
const pluginsRoot = join(appData, "Adobe", "UXP", "Plugins", "External");
const pluginDir = join(pluginsRoot, folderName);
const infoDir = join(appData, "Adobe", "UXP", "PluginsInfo", "v1");
const infoFile = join(infoDir, "PS.json");

if (!existsSync(join(dist, "manifest.json"))) {
  throw new Error("Build the plugin first: bun run build");
}

mkdirSync(pluginsRoot, { recursive: true });
rmSync(pluginDir, { recursive: true, force: true });
cpSync(dist, pluginDir, { recursive: true });

const installedManifestPath = join(pluginDir, "manifest.json");
const installedManifest = JSON.parse(
  readFileSync(installedManifestPath, "utf-8")
);
if (Array.isArray(installedManifest.host)) {
  const [host] = installedManifest.host;
  installedManifest.host = host;
  writeFileSync(
    installedManifestPath,
    JSON.stringify(installedManifest, null, 2)
  );
}

mkdirSync(infoDir, { recursive: true });
let info = { plugins: [] };
if (existsSync(infoFile)) {
  info = JSON.parse(readFileSync(infoFile, "utf-8"));
  if (!Array.isArray(info.plugins)) {
    info.plugins = [];
  }
}

info.plugins = info.plugins.filter((plugin) => plugin.pluginId !== pluginId);
info.plugins.push({
  hostMinVersion: "24.2.0",
  name: manifest.name,
  path: `$localPlugins\\External\\${folderName}`,
  pluginId,
  status: "enabled",
  type: "uxp",
  versionString: version,
});
writeFileSync(infoFile, JSON.stringify(info, null, 2));

const developerDir = join(
  process.env.CommonProgramFiles || "C:\\Program Files\\Common Files",
  "Adobe",
  "UXP",
  "Developer"
);
mkdirSync(developerDir, { recursive: true });
writeFileSync(
  join(developerDir, "settings.json"),
  JSON.stringify({ developer: true }, null, 2)
);

console.log("Installed plugin to", pluginDir);
console.log("Updated", infoFile);
