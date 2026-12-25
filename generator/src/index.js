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
  const DOCUMENT_ID_FLAGS = {
    compInfo: false,
    getCompLayerSettings: false,
    getDefaultLayerFX: false,
    getFullTextStyles: false,
    getPathData: false,
    getTextStyles: false,
    imageInfo: true,
    layerInfo: false,
    selectedLayers: false,
  };
  const CAPTURE_INFO_FLAGS = {
    ...DOCUMENT_ID_FLAGS,
    layerInfo: true,
  };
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
  let threadedCapture = false;
  let captureTimer = null;
  let captureInfo = null;
  const recordIdByDocumentId = {};

  function emptyActive() {
    return {
      count: 0,
      documentName: null,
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

  function documentDisplayName(info) {
    if (info && typeof info.file === "string" && info.file) {
      return path.basename(info.file);
    }
    if (info && typeof info.title === "string" && info.title) {
      return info.title;
    }
    if (info && typeof info.name === "string" && info.name) {
      return info.name;
    }
    return null;
  }

  function isRecordRecording(recordId) {
    return Boolean(recordId && readRecordState(recordId).recording);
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

  function boundsSize(bounds) {
    return {
      height: Math.max(1, bounds.bottom - bounds.top),
      width: Math.max(1, bounds.right - bounds.left),
    };
  }

  function canvasOutputSize(documentBounds) {
    const size = boundsSize(documentBounds);
    const scale = Math.min(
      1,
      MAX_DIMENSION / Math.max(size.width, size.height)
    );
    return {
      height: Math.max(1, Math.round(size.height * scale)),
      scale,
      width: Math.max(1, Math.round(size.width * scale)),
    };
  }

  function pixmapBoundsInDocument(documentBounds, pixmap, output) {
    const { bounds } = pixmap;
    if (!bounds) {
      return {
        bottom: documentBounds.top + pixmap.height / output.scale,
        left: documentBounds.left,
        right: documentBounds.left + pixmap.width / output.scale,
        top: documentBounds.top,
      };
    }
    const boundsWidth = Math.max(1, bounds.right - bounds.left);
    const ratio = pixmap.width / boundsWidth;
    const pixmapSpace =
      output.scale !== 1 &&
      Math.abs(ratio - 1) <= Math.abs(ratio - output.scale);
    if (!pixmapSpace) {
      return bounds;
    }
    const canvas = boundsSize(documentBounds);
    const scaleX = output.width / canvas.width;
    const scaleY = output.height / canvas.height;
    return {
      bottom: documentBounds.top + bounds.bottom / scaleY,
      left: documentBounds.left + bounds.left / scaleX,
      right: documentBounds.left + bounds.right / scaleX,
      top: documentBounds.top + bounds.top / scaleY,
    };
  }

  function canvasSaveSettings(documentBounds, pixmap) {
    const output = canvasOutputSize(documentBounds);
    if (pixmap.width === output.width && pixmap.height === output.height) {
      return {
        extract: {
          height: pixmap.height,
          width: pixmap.width,
          x: 0,
          y: 0,
        },
        padding: {
          bottom: 0,
          left: 0,
          right: 0,
          top: 0,
        },
      };
    }
    const canvas = boundsSize(documentBounds);
    const content = pixmapBoundsInDocument(documentBounds, pixmap, output);
    const visibleLeft = Math.max(content.left, documentBounds.left);
    const visibleTop = Math.max(content.top, documentBounds.top);
    const visibleRight = Math.min(content.right, documentBounds.right);
    const visibleBottom = Math.min(content.bottom, documentBounds.bottom);
    if (visibleRight <= visibleLeft || visibleBottom <= visibleTop) {
      return {
        extract: { height: 0, width: 0, x: 0, y: 0 },
        padding: {
          bottom: output.height,
          left: 0,
          right: output.width,
          top: 0,
        },
      };
    }

    const contentWidth = Math.max(1, content.right - content.left);
    const contentHeight = Math.max(1, content.bottom - content.top);
    const pixmapScaleX = pixmap.width / contentWidth;
    const pixmapScaleY = pixmap.height / contentHeight;
    let extractX = Math.max(
      0,
      Math.round((visibleLeft - content.left) * pixmapScaleX)
    );
    let extractY = Math.max(
      0,
      Math.round((visibleTop - content.top) * pixmapScaleY)
    );
    const extractRight = Math.min(
      pixmap.width,
      Math.round((visibleRight - content.left) * pixmapScaleX)
    );
    const extractBottom = Math.min(
      pixmap.height,
      Math.round((visibleBottom - content.top) * pixmapScaleY)
    );
    let extractWidth = Math.max(1, extractRight - extractX);
    let extractHeight = Math.max(1, extractBottom - extractY);
    const padLeft = Math.max(
      0,
      Math.round(
        (visibleLeft - documentBounds.left) * (output.width / canvas.width)
      )
    );
    const padTop = Math.max(
      0,
      Math.round(
        (visibleTop - documentBounds.top) * (output.height / canvas.height)
      )
    );
    if (extractX + extractWidth > pixmap.width) {
      extractX = Math.max(0, pixmap.width - extractWidth);
    }
    if (extractY + extractHeight > pixmap.height) {
      extractY = Math.max(0, pixmap.height - extractHeight);
    }
    if (padLeft + extractWidth > output.width) {
      extractWidth = Math.max(1, output.width - padLeft);
    }
    if (padTop + extractHeight > output.height) {
      extractHeight = Math.max(1, output.height - padTop);
    }
    return {
      extract: {
        height: extractHeight,
        width: extractWidth,
        x: extractX,
        y: extractY,
      },
      padding: {
        bottom: Math.max(0, output.height - padTop - extractHeight),
        left: padLeft,
        right: Math.max(0, output.width - padLeft - extractWidth),
        top: padTop,
      },
    };
  }

  function capturePixmapSettings(info) {
    const output = canvasOutputSize(info.bounds);
    const canvasRect = {
      bottom: info.bounds.bottom,
      left: info.bounds.left,
      right: info.bounds.right,
      top: info.bounds.top,
    };
    return {
      inputRect: canvasRect,
      maxDimension: Math.max(output.width, output.height),
      outputRect: canvasRect,
      thread: true,
    };
  }

  function layerNeedsFreshInfo(layer) {
    if (!layer || typeof layer !== "object") {
      return false;
    }
    if (
      layer.added ||
      layer.removed ||
      layer.rasterized ||
      layer.layersAdjusted ||
      layer.clipGroup ||
      layer.adjustment ||
      Object.hasOwn(layer, "visible")
    ) {
      return true;
    }
    return (
      Array.isArray(layer.layers) && layer.layers.some(layerNeedsFreshInfo)
    );
  }

  function needsFreshDocumentInfo(documentId, event) {
    if (!captureInfo || captureInfo.id !== documentId) {
      return true;
    }
    if (!event || event.flattened || event.merged || event.bounds) {
      return true;
    }
    return (
      !Array.isArray(event.layers) || event.layers.some(layerNeedsFreshInfo)
    );
  }

  async function readCaptureInfo(documentId, event) {
    if (!needsFreshDocumentInfo(documentId, event)) {
      return captureInfo;
    }
    const info = await generator.getDocumentInfo(
      documentId,
      CAPTURE_INFO_FLAGS
    );
    captureInfo = info;
    return info;
  }

  async function capturePixmap(documentId, event) {
    const info = await readCaptureInfo(documentId, event);
    if (!info.bounds) {
      info.bounds = {
        bottom: info.height || 1,
        left: 0,
        right: info.width || 1,
        top: 0,
      };
    }
    const pixmapSettings = capturePixmapSettings(info);
    let pixmap = null;
    threadedCapture = true;
    try {
      if (info.layers && info.layers.length > 0) {
        pixmap = await generator.getPixmap(
          documentId,
          {
            firstLayerIndex: 0,
            hidden: computeHiddenLayers(info),
            lastLayerIndex: info.layers[0].index,
          },
          pixmapSettings
        );
      } else {
        pixmap = await generator.getDocumentPixmap(documentId, pixmapSettings);
      }
    } finally {
      threadedCapture = false;
    }
    return { documentBounds: info.bounds, pixmap };
  }

  async function captureFrame(documentId, recordId, event) {
    const frames = listFrames(recordId);
    const filePath = path.join(
      recordDir(recordId),
      `${pad(frames.length + 1)}.jpg`
    );
    const { documentBounds, pixmap } = await capturePixmap(documentId, event);
    await savePixmap(pixmap, filePath, {
      ...canvasSaveSettings(documentBounds, pixmap),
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

  async function runCapture(documentId, recordId, event) {
    if (capturing) {
      pending = { documentId, event, recordId };
      return;
    }
    capturing = true;
    try {
      let current = { documentId, event, recordId };
      while (current) {
        pending = null;
        await captureFrame(current.documentId, current.recordId, current.event);
        current = pending;
        if (current && !isRecordRecording(current.recordId)) {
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
      info = await generator.getDocumentInfo(undefined, DOCUMENT_ID_FLAGS);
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
      documentName: documentDisplayName(info),
      exporting,
      exportPath: active.id === recordId ? active.exportPath : null,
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

  function canvasLooksChanged(event) {
    const ignoredKeys = {
      active: true,
      closed: true,
      count: true,
      file: true,
      generatorSettings: true,
      id: true,
      selection: true,
      timeStamp: true,
      version: true,
    };
    return Object.keys(event).some((key) => !ignoredKeys[key]);
  }

  async function handleImageChanged(event) {
    try {
      if (event.closed) {
        await cleanupClosedDocuments();
        await refreshActive();
        return;
      }
      if (event.id === undefined) {
        return;
      }
      if (event.active) {
        await refreshActive();
      }
      if (!canvasLooksChanged(event)) {
        return;
      }
      let recordId = recordIdByDocumentId[event.id];
      if (!recordId) {
        const resolved = await resolveRecordId(event.id);
        recordId = resolved.recordId;
      }
      if (!isRecordRecording(recordId)) {
        return;
      }
      pending = { documentId: event.id, event, recordId };
      if (captureTimer) {
        return;
      }
      captureTimer = setTimeout(() => {
        captureTimer = null;
        const next = pending;
        pending = null;
        if (!next || !isRecordRecording(next.recordId)) {
          return;
        }
        try {
          void runCapture(next.documentId, next.recordId, next.event);
        } catch (error) {
          generator._logger.error(
            "imageChanged capture error: ",
            error.stack || error
          );
        }
      }, 40);
    } catch (error) {
      generator._logger.error("imageChanged error: ", error.stack || error);
    }
  }

  function enableThreadedPixmaps(nextGenerator) {
    const sendFile = nextGenerator._sendJSXFile;
    if (typeof sendFile !== "function" || sendFile.threadedPixmaps) {
      return;
    }
    const sendThreaded = function sendThreaded(
      jsxPath,
      params,
      sharedEngineSafe
    ) {
      if (
        threadedCapture &&
        params &&
        typeof jsxPath === "string" &&
        jsxPath.includes("getLayerPixmap")
      ) {
        params.thread = true;
      }
      return sendFile.call(nextGenerator, jsxPath, params, sharedEngineSafe);
    };
    sendThreaded.threadedPixmaps = true;
    nextGenerator._sendJSXFile = sendThreaded;
    const { getPixmap } = nextGenerator;
    if (typeof getPixmap === "function" && !getPixmap.threadedPixmaps) {
      const getThreadedPixmap = function getThreadedPixmap(
        documentId,
        layerSpec,
        settings
      ) {
        const nextSettings = threadedCapture
          ? { ...settings, thread: true }
          : settings;
        return getPixmap.call(
          nextGenerator,
          documentId,
          layerSpec,
          nextSettings
        );
      };
      getThreadedPixmap.threadedPixmaps = true;
      nextGenerator.getPixmap = getThreadedPixmap;
    }
  }

  function init(nextGenerator) {
    generator = nextGenerator;
    enableThreadedPixmaps(generator);
    ensureRoot();
    writeJson(ACTIVE, emptyActive());
    setTimeout(() => {
      loop();
    }, 0);
    generator.addPhotoshopEventListener("imageChanged", handleImageChanged);
    generator.addPhotoshopEventListener(
      "generatorDocActivated",
      handleDocumentActivated
    );
  }

  async function handleDocumentActivated() {
    try {
      await refreshActive();
    } catch (error) {
      generator._logger.error(
        "documentActivated error: ",
        error.stack || error
      );
    }
  }

  exports.init = init;
})();
