import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

const { join } = path;

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");
const generatorSrc = join(root, "generator");
const releaseRoot = join(root, "release");
const { version } = JSON.parse(
  readFileSync(join(root, "package.json"), "utf-8")
);
const folderName = `Time-lapse-${version}`;
const stage = join(releaseRoot, folderName);
const filesDir = join(stage, "files");
const zipPath = join(releaseRoot, `${folderName}.zip`);

const run = function run(command, args, cwd = root) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed`);
  }
};

const copyPlugin = function copyPlugin(target) {
  mkdirSync(target, { recursive: true });
  cpSync(join(dist, "index.html"), join(target, "index.html"));
  cpSync(join(dist, "manifest.json"), join(target, "manifest.json"));
  cpSync(join(dist, "icons"), join(target, "icons"), { recursive: true });

  const html = readFileSync(join(dist, "index.html"), "utf-8");
  const assetRefs = [...html.matchAll(/\.\/(?<asset>assets\/[^"]+)/gu)].map(
    (match) => match.groups.asset
  );
  const assetsDir = join(target, "assets");
  mkdirSync(assetsDir, { recursive: true });

  for (const assetRef of assetRefs) {
    cpSync(join(dist, assetRef), join(target, assetRef));
  }

  const cssFile = assetRefs.find((assetRef) => assetRef.endsWith(".css"));
  if (!cssFile) {
    throw new Error("The production build is missing a CSS file.");
  }
  const css = readFileSync(join(dist, cssFile), "utf-8");
  for (const match of css.matchAll(/url\("\.\/(?<font>[^"]+)"\)/gu)) {
    const { font } = match.groups;
    cpSync(join(dist, "assets", font), join(assetsDir, font));
  }

  const manifestPath = join(target, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));
  if (Array.isArray(manifest.host)) {
    const [host] = manifest.host;
    manifest.host = host;
  }
  if (manifest.requiredPermissions?.network) {
    delete manifest.requiredPermissions.network;
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
};

if (!existsSync(join(generatorSrc, "ffmpeg", "ffmpeg.exe"))) {
  throw new Error("generator/ffmpeg/ffmpeg.exe is missing");
}

run("bun", ["install", "--cwd", "generator"]);
rmSync(dist, { recursive: true, force: true });
run("bun", ["run", "build"]);

if (!existsSync(join(dist, "manifest.json"))) {
  throw new Error("Production build did not write dist/manifest.json");
}

rmSync(releaseRoot, { recursive: true, force: true });
mkdirSync(filesDir, { recursive: true });

copyPlugin(join(filesDir, "plugin"));
mkdirSync(join(filesDir, "generator"), { recursive: true });
cpSync(
  join(generatorSrc, "package.json"),
  join(filesDir, "generator", "package.json")
);
cpSync(join(generatorSrc, "src"), join(filesDir, "generator", "src"), {
  recursive: true,
});
cpSync(
  join(generatorSrc, "node_modules"),
  join(filesDir, "generator", "node_modules"),
  { recursive: true }
);
mkdirSync(join(filesDir, "ffmpeg"), { recursive: true });
cpSync(
  join(generatorSrc, "ffmpeg", "ffmpeg.exe"),
  join(filesDir, "ffmpeg", "ffmpeg.exe")
);
cpSync(join(root, "scripts", "install.ps1"), join(filesDir, "install.ps1"));
cpSync(
  join(root, "scripts", "安装 Install.bat"),
  join(stage, "安装 Install.bat")
);
cpSync(join(root, "README.md"), join(stage, "README.md"));

if (existsSync(zipPath)) {
  rmSync(zipPath, { force: true });
}

const zip = spawnSync(
  "powershell",
  [
    "-NoProfile",
    "-Command",
    `Compress-Archive -Path '${stage}' -DestinationPath '${zipPath}' -Force`,
  ],
  { stdio: "inherit" }
);
if (zip.status !== 0) {
  throw new Error("Failed to create the release zip");
}

const packaged = readdirSync(stage);
console.log("Packaged top-level files:", packaged.join(", "));
console.log("Wrote", zipPath);
