(function () {
  "use strict";

  const { spawn } = require("node:child_process");
  const fs = require("node:fs");
  const path = require("node:path");
  const savePixmap = require("./savePixmap");

  const PLUGIN = "UXPToolkitDemo";
  const FPS = 25;
  const QUALITY_VALUES = { high: 90, low: 20, medium: 70 };
  const MAX_DIMENSION = 1280;
  const ROOT = path.join(getAppData(), "UXPToolkitDemo");
  const RECORDS = path.join(ROOT, "records");
  const ACTIVE = path.join(ROOT, "active.json");
  const COMMAND = path.join(ROOT, "command.json");
  const RESULT = path.join(ROOT, "command-result.json");
  const PENDING = path.join(ROOT, "pending-recording.json");
  const QUALITY_FILE = path.join(ROOT, "quality.json");
  const FFMPEG = path.join(ROOT, "ffmpeg", "ffmpeg.exe");

  let generator = null;
  let active = emptyActive();
  let capturing = false;
  let pending = null;
  let exporting = false;
  let hadActiveDocument = false;
  const recordIdByDocumentId = {};

  function emptyActive() {
    return {
      count: 0,
      exporting: false,
      exportPath: null,
      id: null,
      recording: false,
      sizeBytes: 0,
    };
  }

  function getAppData() {
    if (process.platform === "win32") {
      return path.join(process.env.USERPROFILE, "AppData", "Roaming");
    }
    return path.join(process.env.HOME, "Library", "Application Support");
  }

  function ensureRoot() {
    fs.mkdirSync(RECORDS, { recursive: true });
  }

  function recordDir(recordId) {
    return path.join(RECORDS, recordId);
  }

  function statePath(recordId) {
    return path.join(recordDir(recordId), "state.json");
  }

  function readJson(filePath, fallback) {
    try {
      return JSON.parse(fs.readFileSync(filePath, "utf-8"));
    } catch {
      return fallback;
    }
  }

  function writeJson(filePath, value) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(value, null, 2));
  }

  function pad(value) {
    return String(value).padStart(6, "0");
  }

  function readQuality() {
    const stored = readJson(QUALITY_FILE, { quality: "medium" });
    return QUALITY_VALUES[stored.quality] || QUALITY_VALUES.medium;
  }

  function filesEqual(leftPath, rightPath) {
    const left = fs.readFileSync(leftPath);
    const right = fs.readFileSync(rightPath);
    return left.equals(right);
  }

  function mintRecordId() {
    const now = new Date();
    return [
      now.getFullYear(),
      pad(now.getMonth() + 1).slice(-2),
      pad(now.getDate()).slice(-2),
      pad(now.getHours()).slice(-2),
      pad(now.getMinutes()).slice(-2),
      pad(now.getSeconds()).slice(-2),
      String(now.getMilliseconds()).padStart(3, "0"),
    ].join("-");
  }

  function isSavedFile(file) {
    return typeof file === "string" && /[\\/]/.test(file);
  }

  function listFrames(recordId) {
    const dir = recordDir(recordId);
    if (!fs.existsSync(dir)) {
      return [];
    }
    return fs
      .readdirSync(dir)
      .filter((name) => /^\d{6}\.jpg$/i.test(name))
      .sort();
  }

  function measureRecord(recordId) {
    const frames = listFrames(recordId);
    let sizeBytes = 0;
    for (const name of frames) {
      sizeBytes += fs.statSync(path.join(recordDir(recordId), name)).size;
    }
    return { count: frames.length, sizeBytes };
  }

  function readRecordState(recordId) {
    return {
      recording: false,
      saved: false,
      ...readJson(statePath(recordId), {}),
    };
  }

  function writeRecordState(recordId, patch) {
    const next = { ...readRecordState(recordId), ...patch };
    writeJson(statePath(recordId), next);
    return next;
  }

  function computeHiddenLayers(parent, hideAll) {
    if (!parent || !parent.layers) {
      return [];
    }
    return parent.layers.reduce((hidden, layer) => {
      const isHidden = hideAll || !layer.visible;
      if (isHidden) {
        hidden.push(layer.index);
      }
      if (
        layer.type === "layerSection" &&
        layer.layers &&
        layer.layers.length
      ) {
        return hidden.concat(computeHiddenLayers(layer, isHidden));
      }
      return hidden;
    }, []);
  }

  async function capturePixmap(documentId) {
    const info = await generator.getDocumentInfo(documentId);
    const pixmapSettings = { maxDimension: MAX_DIMENSION };
    if (info.layers && info.layers.length > 0) {
      return generator.getPixmap(
        documentId,
        {
          firstLayerIndex: 0,
          hidden: computeHiddenLayers(info),
          lastLayerIndex: info.layers[0].index,
        },
        pixmapSettings
      );
    }
    return generator.getDocumentPixmap(documentId, pixmapSettings);
  }

  async function captureFrame(documentId, recordId) {
    const frames = listFrames(recordId);
    const filePath = path.join(
      recordDir(recordId),
      `${pad(frames.length + 1)}.jpg`
    );
    const pixmap = await capturePixmap(documentId);
    await savePixmap(pixmap, filePath, {
      extract: { height: pixmap.height, width: pixmap.width, x: 0, y: 0 },
      padding: { bottom: 0, left: 0, right: 0, top: 0 },
      quality: readQuality(),
    });
    if (frames.length === 0) {
      return;
    }
    const previousPath = path.join(
      recordDir(recordId),
      `${pad(frames.length)}.jpg`
    );
    if (fs.existsSync(previousPath) && filesEqual(previousPath, filePath)) {
      fs.rmSync(filePath, { force: true });
    }
  }

  async function runCapture(documentId, recordId) {
    if (capturing) {
      pending = { documentId, recordId };
      return;
    }
    capturing = true;
    try {
      let current = { documentId, recordId };
      while (current) {
        pending = null;
        await captureFrame(current.documentId, current.recordId);
        current = pending;
        if (current && (active.id !== current.recordId || !active.recording)) {
          break;
        }
      }
    } catch (error) {
      generator._logger.error("capture error: ", error.stack || error);
    } finally {
      pending = null;
      capturing = false;
      publishActive();
    }
  }

  async function claimedRecordIds(exceptDocumentId) {
    const claimed = new Set();
    const ids = await generator.getOpenDocumentIDs();
    for (const documentId of ids) {
      if (documentId === exceptDocumentId) {
        continue;
      }
      const mapped = recordIdByDocumentId[documentId];
      if (mapped) {
        claimed.add(mapped);
        continue;
      }
      try {
        const settings = await generator.getDocumentSettingsForPlugin(
          documentId,
          PLUGIN
        );
        if (settings && settings.recordId) {
          claimed.add(settings.recordId);
        }
      } catch {
        // Closed or unavailable documents are ignored.
      }
    }
    return claimed;
  }

  async function resolveRecordId(documentId) {
    let settings = {};
    try {
      settings =
        (await generator.getDocumentSettingsForPlugin(documentId, PLUGIN)) ||
        {};
    } catch {
      settings = {};
    }

    let recordId = settings.recordId || recordIdByDocumentId[documentId];
    const claimed = await claimedRecordIds(documentId);
    const collided = Boolean(recordId && claimed.has(recordId));
    if (!recordId || collided) {
      recordId = mintRecordId();
    }

    recordIdByDocumentId[documentId] = recordId;
    const recording = collided ? false : Boolean(settings.recording);
    if (
      settings.recordId !== recordId ||
      Boolean(settings.recording) !== recording
    ) {
      await generator.setDocumentSettingsForPlugin(
        { recordId, recording },
        PLUGIN
      );
    }
    return { recordId, recording };
  }

  async function refreshActive() {
    ensureRoot();
    let info = null;
    try {
      info = await generator.getDocumentInfo();
    } catch {
      hadActiveDocument = false;
      active = emptyActive();
      writeJson(ACTIVE, active);
      return;
    }

    hadActiveDocument = true;
    const { recordId, recording } = await resolveRecordId(info.id);
    fs.mkdirSync(recordDir(recordId), { recursive: true });
    const saved = isSavedFile(info.file);
    const existing = readJson(statePath(recordId), null);
    let state = existing
      ? writeRecordState(recordId, { saved })
      : writeRecordState(recordId, { recording, saved });
    const pendingRecording = readJson(PENDING, null);
    if (
      pendingRecording &&
      typeof pendingRecording.recording === "boolean" &&
      (pendingRecording.id === null || pendingRecording.id === recordId)
    ) {
      state = writeRecordState(recordId, {
        recording: pendingRecording.recording,
      });
    }
    const measured = measureRecord(recordId);
    active = {
      count: measured.count,
      exporting,
      exportPath: active.exportPath,
      id: recordId,
      recording: Boolean(state.recording),
      sizeBytes: measured.sizeBytes,
    };
    writeJson(ACTIVE, active);
  }

  function publishActive() {
    if (!active.id) {
      writeJson(ACTIVE, active);
      return;
    }
    const measured = measureRecord(active.id);
    active = {
      ...active,
      count: measured.count,
      exporting,
      sizeBytes: measured.sizeBytes,
    };
    writeJson(ACTIVE, active);
  }

  async function applyRecording(recordId, recording) {
    writeRecordState(recordId, { recording });
    active.recording = recording;
    try {
      await generator.setDocumentSettingsForPlugin(
        { recordId, recording },
        PLUGIN
      );
    } catch (error) {
      generator._logger.error("sync recording error: ", error.stack || error);
    }
    publishActive();
  }

  async function syncRecordingFromDisk() {
    if (!active.id) {
      return;
    }
    const pending = readJson(PENDING, null);
    if (
      pending &&
      typeof pending.recording === "boolean" &&
      (pending.id === null || pending.id === active.id)
    ) {
      await applyRecording(active.id, pending.recording);
      fs.rmSync(PENDING, { force: true });
      return;
    }
    const state = readRecordState(active.id);
    if (Boolean(state.recording) === active.recording) {
      return;
    }
    await applyRecording(active.id, Boolean(state.recording));
  }

  function deleteRecord(recordId) {
    const { saved } = readRecordState(recordId);
    fs.rmSync(recordDir(recordId), { recursive: true, force: true });
    fs.mkdirSync(recordDir(recordId), { recursive: true });
    writeRecordState(recordId, { recording: active.recording, saved });
    if (active.id === recordId) {
      active.exportPath = null;
      publishActive();
    }
  }

  function runFfmpeg(recordId) {
    const dir = recordDir(recordId);
    const output = path.join(dir, "export.mp4");
    const input = path.join(dir, "%06d.jpg");
    return new Promise((resolve, reject) => {
      const child = spawn(
        FFMPEG,
        [
          "-y",
          "-framerate",
          String(FPS),
          "-i",
          input,
          "-vf",
          "scale=trunc(iw/2)*2:trunc(ih/2)*2",
          "-c:v",
          "libx264",
          "-pix_fmt",
          "yuv420p",
          "-movflags",
          "+faststart",
          output,
        ],
        { windowsHide: true }
      );
      let stderr = "";
      child.stderr.on("data", (chunk) => {
        stderr += chunk.toString();
      });
      child.on("error", reject);
      child.on("close", (code) => {
        if (code === 0) {
          resolve(output);
          return;
        }
        reject(new Error(stderr || `ffmpeg exited ${code}`));
      });
    });
  }

  async function exportRecord(recordId) {
    if (listFrames(recordId).length === 0) {
      throw new Error("No frames to export");
    }
    exporting = true;
    publishActive();
    try {
      return await runFfmpeg(recordId);
    } finally {
      exporting = false;
      publishActive();
    }
  }

  async function processCommand() {
    const command = readJson(COMMAND, null);
    if (!command || !command.action || !command.id) {
      return;
    }
    fs.rmSync(COMMAND, { force: true });
    try {
      let exportPath = null;
      if (command.action === "delete") {
        deleteRecord(command.id);
      } else if (command.action === "export") {
        exportPath = await exportRecord(command.id);
        active.exportPath = exportPath;
        publishActive();
      }
      writeJson(RESULT, {
        exportPath,
        nonce: command.nonce,
        ok: true,
      });
    } catch (error) {
      writeJson(RESULT, {
        error: String(error.message || error),
        nonce: command.nonce,
        ok: false,
      });
    }
  }

  async function cleanupClosedDocuments() {
    const openIds = new Set(await generator.getOpenDocumentIDs());
    if (hadActiveDocument && openIds.size === 0) {
      return;
    }
    for (const documentId of Object.keys(recordIdByDocumentId)) {
      const numericId = Number(documentId);
      if (openIds.has(numericId)) {
        continue;
      }
      const recordId = recordIdByDocumentId[documentId];
      delete recordIdByDocumentId[documentId];
      const state = readRecordState(recordId);
      if (!state.saved) {
        fs.rmSync(recordDir(recordId), { recursive: true, force: true });
      }
    }
  }

  async function loop() {
    while (true) {
      try {
        await refreshActive();
        await syncRecordingFromDisk();
        await processCommand();
        await cleanupClosedDocuments();
      } catch (error) {
        if (generator && generator._logger) {
          generator._logger.error("record loop error: ", error.stack || error);
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }

  async function handleImageChanged(event) {
    try {
      if (event.closed) {
        await cleanupClosedDocuments();
        return;
      }
      if (!active.recording || !active.id || event.id === undefined) {
        return;
      }
      if (recordIdByDocumentId[event.id] !== active.id) {
        return;
      }
      if (
        !event.layers ||
        !event.layers.some((layer) => layer.pixels === true)
      ) {
        return;
      }
      await runCapture(event.id, active.id);
    } catch (error) {
      generator._logger.error("imageChanged error: ", error.stack || error);
    }
  }

  function init(nextGenerator) {
    generator = nextGenerator;
    ensureRoot();
    writeJson(ACTIVE, emptyActive());
    setTimeout(() => {
      loop();
    }, 0);
    generator.addPhotoshopEventListener("imageChanged", handleImageChanged);
  }

  exports.init = init;
})();
