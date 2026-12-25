import fsModule from "node:fs";
import osModule from "node:os";

import uxpModule from "uxp";

const FPS = 25;
const ROOT_NAME = "UXPToolkitDemo";

type RecordQuality = "high" | "low" | "medium";

interface ActiveRecord {
  count: number;
  documentName: string | null;
  exporting: boolean;
  exportPath: string | null;
  id: string | null;
  recording: boolean;
  sizeBytes: number;
}

const isRecordQuality = function isRecordQuality(
  value: unknown
): value is RecordQuality {
  return value === "high" || value === "low" || value === "medium";
};

interface CommandResult {
  error?: string;
  exportPath: string | null;
  nonce: number;
  ok: boolean;
}

interface FsModule {
  copyFile?: (srcPath: string, destPath: string) => Promise<number> | number;
  mkdir?: (
    path: string,
    options?: { recursive?: boolean }
  ) => Promise<void> | void;
  readFile: (
    path: string,
    options?: { encoding?: string }
  ) => Promise<ArrayBuffer | string> | ArrayBuffer | string;
  writeFile: (
    path: string,
    data: ArrayBuffer | string,
    options?: { encoding?: string }
  ) => Promise<void> | void;
}

interface SaveFile {
  nativePath: string;
}

interface LocalFileSystem {
  getFileForSaving: (
    suggestedName: string,
    options?: { types?: string[] }
  ) => Promise<SaveFile | null>;
}

interface OsModule {
  homedir: () => string;
}

const emptyActive = function emptyActive(): ActiveRecord {
  return {
    count: 0,
    documentName: null,
    exporting: false,
    exportPath: null,
    id: null,
    recording: false,
    sizeBytes: 0,
  };
};

const fs = fsModule as unknown as FsModule;
const os = osModule as unknown as OsModule;
const uxp = uxpModule as unknown as {
  storage?: { localFileSystem?: LocalFileSystem };
};

const canUseDisk = function canUseDisk() {
  return (
    typeof fs?.readFile === "function" &&
    typeof fs?.writeFile === "function" &&
    typeof os?.homedir === "function"
  );
};

const joinPath = function joinPath(...parts: string[]) {
  return parts.join("/").replaceAll("\\", "/");
};

const toFileUrl = function toFileUrl(nativePath: string) {
  const normalized = nativePath.replaceAll("\\", "/");
  if (normalized.startsWith("file:")) {
    return normalized;
  }
  return `file:/${normalized.replace(/^\/+/u, "")}`;
};

const rootPath = function rootPath() {
  const home = os?.homedir().replaceAll("\\", "/") ?? "";
  return joinPath(home, "AppData/Roaming", ROOT_NAME);
};

const readJson = async function readJson<T>(filePath: string, fallback: T) {
  if (!fs) {
    return fallback;
  }
  try {
    const content = await fs.readFile(toFileUrl(filePath), {
      encoding: "utf-8",
    });
    return JSON.parse(String(content)) as T;
  } catch {
    return fallback;
  }
};

const writeJson = async function writeJson(filePath: string, value: unknown) {
  if (!fs) {
    return;
  }
  const folder = filePath.slice(0, filePath.lastIndexOf("/"));
  if (folder && fs.mkdir) {
    try {
      await fs.mkdir(toFileUrl(folder), { recursive: true });
    } catch (error) {
      const alreadyExists = String(error)
        .toLowerCase()
        .includes("already exists");
      if (!alreadyExists) {
        throw error;
      }
    }
  }
  await fs.writeFile(toFileUrl(filePath), JSON.stringify(value, null, 2), {
    encoding: "utf-8",
  });
};

const readActive = async function readActive() {
  if (!canUseDisk()) {
    return emptyActive();
  }
  return {
    ...emptyActive(),
    ...(await readJson<Partial<ActiveRecord>>(
      joinPath(rootPath(), "active.json"),
      {}
    )),
  };
};

const pendingPath = function pendingPath() {
  return joinPath(rootPath(), "pending-recording.json");
};

const qualityPath = function qualityPath() {
  return joinPath(rootPath(), "quality.json");
};

const readQuality = async function readQuality(): Promise<RecordQuality> {
  if (!canUseDisk()) {
    return "medium";
  }
  const stored = await readJson<{ quality?: unknown }>(qualityPath(), {});
  return isRecordQuality(stored.quality) ? stored.quality : "medium";
};

const setQuality = async function setQuality(quality: RecordQuality) {
  await writeJson(qualityPath(), { quality });
  return quality;
};

const readPendingRecording = function readPendingRecording() {
  return readJson<{ id: string | null; recording: boolean } | null>(
    pendingPath(),
    null
  );
};

const setRecording = async function setRecording(recording: boolean) {
  const active = await readActive();
  await writeJson(pendingPath(), { id: active.id, recording });
  if (!active.id) {
    return { ...active, recording };
  }
  const statePath = joinPath(rootPath(), "records", active.id, "state.json");
  const state = await readJson<{ recording?: boolean; saved?: boolean }>(
    statePath,
    {}
  );
  await writeJson(statePath, { ...state, recording });
  return { ...active, recording };
};

const requestCommand = async function requestCommand(
  action: "delete" | "export"
) {
  const active = await readActive();
  if (!active.id) {
    return null;
  }
  const nonce = Date.now();
  await writeJson(joinPath(rootPath(), "command.json"), {
    action,
    id: active.id,
    nonce,
  });
  return nonce;
};

const readCommandResult = function readCommandResult() {
  return readJson<CommandResult | null>(
    joinPath(rootPath(), "command-result.json"),
    null
  );
};

const exportFileName = function exportFileName(documentName: string | null) {
  const raw = documentName?.trim() || "Time-lapse";
  const withoutExtension = raw.replace(/\.[^./\\]+$/u, "");
  const safeName =
    withoutExtension.replaceAll(/[<>:"/\\|?*]/gu, "_").trim() || "Time-lapse";
  return `${safeName}.mp4`;
};

const pickExportDestination = async function pickExportDestination() {
  const localFileSystem = uxp?.storage?.localFileSystem;
  if (!localFileSystem?.getFileForSaving) {
    return null;
  }
  const active = await readActive();
  const file = await localFileSystem.getFileForSaving(
    exportFileName(active.documentName),
    {
      types: ["mp4"],
    }
  );
  return file?.nativePath ?? null;
};

const copyExportedVideo = async function copyExportedVideo(
  sourcePath: string,
  destinationPath: string
) {
  if (!fs) {
    return;
  }
  const source = toFileUrl(sourcePath);
  const destination = toFileUrl(destinationPath);
  if (typeof fs.copyFile === "function") {
    await fs.copyFile(source, destination);
    return;
  }
  const data = await fs.readFile(source);
  await fs.writeFile(destination, data);
};

const durationFromCount = function durationFromCount(count: number) {
  return Math.floor(count / FPS) * 1000;
};

export {
  canUseDisk,
  copyExportedVideo,
  durationFromCount,
  pickExportDestination,
  readActive,
  readCommandResult,
  readPendingRecording,
  readQuality,
  requestCommand,
  setQuality,
  setRecording,
};
export type { ActiveRecord, RecordQuality };
