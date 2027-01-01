import { SPEECH_LANGUAGES, SPEECH_MODELS } from "../languages.js";
import { speechMeta, state } from "./state.js";
import { clamp, t } from "./utils.js";
import { isBusy, renderAll, setStatus, showToast } from "./ui.js";
import { handleEvents, renderTranscript, transcript } from "./transcript.js";
import { playbackRuntime, resetTimer, resetWaveform, setupPlayback } from "./playback.js";
import { handleLiveError, releaseWakeLock } from "./recording.js";
import { finishFileJob, renderFileProgress } from "./file-upload.js";
import { renderModelCard } from "./models.js";
import { saveCompletedTranscript, saveEntryAudio } from "./history-store.js";
import { showTranscriptionNotification } from "./notifications.js";

const LID_MODEL_URL =
  "https://huggingface.co/TelegramMessenger/TinyASR/resolve/688bb321efd4609a4ff1378647faba0a6ce4e48e/models/tinylid.bin.gz";
const LID_MODEL_CACHE = "kstt-model-tinylid-v1";
export const LID_MAX_SAMPLES = 30 * 16000;
// Seconds of audio heard before each language check, and how sure tinyasr's tinylid must be to switch.
export const LID_CHECKS = [
  [2.5, 0.8],
  [6, 0.7],
  [12, 0.6],
  [20, 0.6],
];
const LID_CANDIDATES = Array.from(
  new Set(SPEECH_LANGUAGES.map((language) => language.code.split("-")[0].toLowerCase())),
).join(",");

const VENDOR_BASE = new URL("../vendor/tinyasr/", import.meta.url);
const WORKER_URL = new URL("../engine/tinyasr-worker.js", import.meta.url);

export const engineRuntime = {
  worker: null,
  modelCacheScan: null,
  recordSeq: 0,
};

let pendingModel = null;
let pendingInit = null;
let initAssets = null;
let modelPromise = null;
let pendingLidLoad = null;
let lidPromise = null;
let pendingDetect = null;
let detectSeq = 0;

function browserSupported() {
  if (!("WebAssembly" in window) || !("DecompressionStream" in window)) return false;
  if (!window.AudioContext && !window.webkitAudioContext) return false;
  if (!window.OfflineAudioContext && !window.webkitOfflineAudioContext) return false;
  if (!window.AudioWorkletNode) return false;
  return true;
}

async function fetchVendor(name) {
  const res = await fetch(new URL(name, VENDOR_BASE));
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  return res.arrayBuffer();
}

async function gunzip(buffer) {
  if (!(buffer instanceof ArrayBuffer)) buffer = await buffer.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) return buffer;
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}

async function pickWasm() {
  try {
    const relaxed = await fetchVendor("tinyasr-relaxed.wasm");
    if (WebAssembly.validate(relaxed)) return relaxed;
  } catch {
    // fall back to the non-relaxed build
  }
  const plain = await fetchVendor("tinyasr.wasm");
  if (!WebAssembly.validate(plain)) throw new Error("Invalid WASM build");
  return plain;
}

function onWorkerMessage(event) {
  const m = event.data;
  if (!m || !m.type) return;

  if (m.type === "ready") {
    state.engine = "ready";
    state.engineError = null;
    state.activeModel = null;
    state.lidLoaded = false;
    pendingInitResolve();
    renderAll();
    refreshIdleStatus();
    return;
  }

  if (m.type === "lid-ready") {
    if (pendingLidLoad) {
      const pending = pendingLidLoad;
      pendingLidLoad = null;
      pending.resolve(Boolean(m.ok));
    }
    return;
  }

  if (m.type === "detected") {
    if (pendingDetect && pendingDetect.id === m.id) {
      const pending = pendingDetect;
      pendingDetect = null;
      pending.resolve(m.ok ? { lang: m.lang, p: Number(m.p) || 0 } : null);
    }
    return;
  }

  if (m.type === "model-ready") {
    if (pendingModel) {
      const pending = pendingModel;
      pendingModel = null;
      pending.resolve();
    }
    return;
  }

  if (m.type === "error") {
    if (pendingInit) {
      rejectInit(Object.assign(new Error(m.text || "engine error"), { code: "engine" }));
      return;
    }
    if (pendingModel && m.code === "model") {
      const pending = pendingModel;
      pendingModel = null;
      pending.reject(Object.assign(new Error(m.text || "model load failed"), { code: "load" }));
      return;
    }
    if (m.id && state.fileJob && state.fileJob.id === m.id) {
      finishFileJob("error", m.code === "file" ? "transcribeFailed" : "genericError");
      return;
    }
    if (state.engine === "loading" && state.phase === "idle" && !state.fileJob) {
      state.engine = "error";
      state.engineError = "statusEngineFailed";
      setStatus("statusEngineFailed", null, "error");
      renderAll();
      return;
    }
    if (state.phase !== "idle") {
      handleLiveError("transcribeFailed");
      return;
    }
    setStatus("genericError", null, "error");
    return;
  }

  if (m.type === "events") {
    if (m.id !== undefined) {
      if (!state.fileJob || state.fileJob.id !== m.id) return;
    } else {
      if (state.phase !== "recording" && state.phase !== "stopping") return;
      if (m.sid !== undefined) {
        const rec = state.activeRecording;
        if (!rec || rec.sid !== m.sid) return;
      }
    }
    handleEvents(m.ev, m.sid);
    return;
  }

  if (m.type === "progress") {
    if (!state.fileJob || state.fileJob.id !== m.id) return;
    state.fileJob.progress = clamp(Number(m.done) || 0, 0, 1);
    const percent = Math.round(state.fileJob.progress * 100);
    setStatus("transcribingProgress", { percent }, "active");
    renderFileProgress();
    return;
  }

  if (m.type === "filedone") {
    if (!state.fileJob || state.fileJob.id !== m.id) return;
    finishFileJob("done");
    return;
  }

  if (m.type === "filecancelled") {
    if (!state.fileJob || state.fileJob.id !== m.id) return;
    finishFileJob("cancelled");
    return;
  }

  if (m.type === "stopped") {
    if (state.phase !== "stopping") return;
    const rec = state.activeRecording;
    const finishKey = rec && rec.finishStatusKey ? rec.finishStatusKey : null;
    transcript.commitPartial();
    transcript.clearPartial();
    state.phase = "idle";
    state.activeRecording = null;
    resetTimer();
    resetWaveform();
    releaseWakeLock();
    setupPlayback(rec ? rec.chunks : null, rec ? rec.sid : null);
    renderAll();
    renderTranscript();
    const savedEntry = saveCompletedTranscript(rec && rec.baselineText ? rec.baselineText : "");
    if (savedEntry) saveEntryAudio(savedEntry.id, rec ? rec.chunks : null);
    if (finishKey) setStatus(finishKey, null, "error");
    else if (transcript.hasCommitted()) setStatus("statusStopped", null, "success");
    else setStatus("noSpeech", null, "neutral");
    if (playbackRuntime.autoStopTriggered && !finishKey) {
      setStatus("autoStopReached", null, "neutral");
      showToast(t("autoStopReached"));
    }
    playbackRuntime.autoStopTriggered = false;
    showTranscriptionNotification(finishKey ? "error" : "done");
  }
}

function onWorkerError(event) {
  if (pendingInit) {
    rejectInit(Object.assign(new Error(event.message || "worker error"), { code: "engine" }));
    return;
  }
  if (pendingModel) {
    const pending = pendingModel;
    pendingModel = null;
    pending.reject(Object.assign(new Error(event.message || "worker error"), { code: "load" }));
    return;
  }
  if (state.engine === "loading") {
    state.engine = "error";
    state.engineError = "statusEngineFailed";
    setStatus("statusEngineFailed", null, "error");
    renderAll();
    return;
  }
  if (state.fileJob) {
    finishFileJob("error", "transcribeFailed");
    return;
  }
  if (state.phase !== "idle") {
    handleLiveError("transcribeFailed");
    return;
  }
  setStatus("genericError", null, "error");
}

function pendingInitResolve() {
  if (!pendingInit) return;
  const pending = pendingInit;
  pendingInit = null;
  pending.resolve();
}

function rejectInit(error) {
  if (!pendingInit) return;
  const pending = pendingInit;
  pendingInit = null;
  pending.reject(error);
}

export function spawnWorker() {
  return new Promise((resolve, reject) => {
    if (!initAssets) {
      reject(Object.assign(new Error("engine assets are missing"), { code: "engine" }));
      return;
    }
    try {
      engineRuntime.worker = new Worker(WORKER_URL);
      engineRuntime.worker.onmessage = onWorkerMessage;
      engineRuntime.worker.onerror = onWorkerError;
      engineRuntime.worker.onmessageerror = onWorkerError;
      pendingInit = { resolve, reject };
      const wasm = initAssets.wasm.slice(0);
      const vad = initAssets.vad.slice(0);
      const message = { type: "init", wasm, vad, para: null };
      const transfer = [wasm, vad];
      if (initAssets.para) {
        message.para = initAssets.para.slice(0);
        transfer.push(message.para);
      }
      engineRuntime.worker.postMessage(message, transfer);
    } catch (err) {
      pendingInit = null;
      reject(Object.assign(err, { code: "engine" }));
    }
  });
}

export function closeWorker() {
  if (pendingModel) {
    const pending = pendingModel;
    pendingModel = null;
    pending.reject(Object.assign(new Error("worker restarted"), { code: "engine" }));
  }
  if (pendingLidLoad) {
    const pending = pendingLidLoad;
    pendingLidLoad = null;
    pending.resolve(false);
  }
  if (pendingDetect) {
    const pending = pendingDetect;
    pendingDetect = null;
    pending.resolve(null);
  }
  state.lidLoaded = false;
  rejectInit(Object.assign(new Error("worker restarted"), { code: "engine" }));
  if (engineRuntime.worker) {
    engineRuntime.worker.terminate();
    engineRuntime.worker = null;
  }
}

export function refreshIdleStatus() {
  if (state.engine !== "ready") return;
  if (modelPromise) return;
  if (isBusy()) return;
  if (state.model === "downloading" || state.model === "loading") return;
  if (state.model === "error") {
    setStatus(state.modelError, null, "error");
    return;
  }
  if (state.model === "missing" && navigator.onLine === false) {
    setStatus("modelNeedsNetwork", null, "error");
    return;
  }
  setStatus("statusReady", null, "success");
}

export async function initEngine() {
  state.engine = "loading";
  state.engineError = null;
  state.activeModel = null;
  renderAll();
  setStatus("statusEngineLoading", null, "active");

  if (!browserSupported()) {
    state.engine = "error";
    state.engineError = "engineUnsupported";
    setStatus("engineUnsupported", null, "error");
    renderAll();
    return;
  }

  try {
    if (!initAssets) {
      const [wasm, vadGz, paraGz] = await Promise.all([
        pickWasm(),
        fetchVendor("silero_vad.onnx"),
        fetchVendor("tinypar.tpar").catch(() => null),
      ]);
      const [vad, para] = await Promise.all([
        gunzip(vadGz),
        paraGz ? gunzip(paraGz).catch(() => null) : Promise.resolve(null),
      ]);
      initAssets = { wasm, vad, para };
    }
    await spawnWorker();
  } catch (err) {
    state.engine = "error";
    state.engineError = "statusEngineFailed";
    setStatus("statusEngineFailed", null, "error");
    renderAll();
  }
}

export async function readModelCacheState() {
  const present = {};
  let names = [];
  try {
    if ("caches" in window) names = await caches.keys();
  } catch {
    names = [];
  }
  for (const [id, model] of Object.entries(SPEECH_MODELS)) {
    let cached = false;
    if (names.includes(model.cache)) {
      try {
        const cache = await caches.open(model.cache);
        cached = Boolean(await cache.match(model.url));
      } catch {
        cached = false;
      }
    }
    present[id] = cached;
  }
  state.modelCache = present;
  state.modelsScanned = true;
  if (state.model === "checking") {
    state.model = present[speechMeta(state.speechLang).model] ? "cached" : "missing";
  }
  renderAll();
  refreshIdleStatus();
}

async function getLidModelBuffer() {
  try {
    if ("caches" in window) {
      const names = await caches.keys();
      if (names.includes(LID_MODEL_CACHE)) {
        const cache = await caches.open(LID_MODEL_CACHE);
        const hit = await cache.match(LID_MODEL_URL);
        if (hit) return await hit.arrayBuffer();
      }
    }
  } catch {
    // fall through to the network
  }
  if (navigator.onLine === false) return null;
  const response = await fetch(LID_MODEL_URL, { mode: "cors", credentials: "omit" });
  if (!response.ok) throw new Error(`tinylid download failed: ${response.status}`);
  const buffer = await response.arrayBuffer();
  try {
    if ("caches" in window) {
      const cache = await caches.open(LID_MODEL_CACHE);
      await cache.put(
        LID_MODEL_URL,
        new Response(new Blob([buffer]), {
          headers: {
            "Content-Type": "application/gzip",
            "Content-Length": String(buffer.byteLength),
          },
        }),
      );
    }
  } catch {
    // detection can still run from memory when the download cannot be cached
  }
  return buffer;
}

function loadLidInWorker(raw) {
  return new Promise((resolve) => {
    if (!engineRuntime.worker) {
      resolve(false);
      return;
    }
    pendingLidLoad = { resolve };
    try {
      const copy = raw.slice(0);
      engineRuntime.worker.postMessage({ type: "lid-model", buffer: copy }, [copy]);
    } catch {
      pendingLidLoad = null;
      resolve(false);
    }
  });
}

export function ensureLidLoaded() {
  if (!engineRuntime.worker || state.engine !== "ready") return Promise.resolve(false);
  if (state.lidLoaded) return Promise.resolve(true);
  if (lidPromise) return lidPromise;
  lidPromise = (async () => {
    try {
      const gz = await getLidModelBuffer();
      if (!gz) return false;
      const raw = await gunzip(gz);
      if (!engineRuntime.worker) return false;
      const ok = await loadLidInWorker(raw);
      state.lidLoaded = ok;
      return ok;
    } catch {
      return false;
    } finally {
      lidPromise = null;
    }
  })();
  return lidPromise;
}

export function requestDetection(pcm) {
  return new Promise((resolve) => {
    if (!engineRuntime.worker || !state.lidLoaded) {
      resolve(null);
      return;
    }
    const id = ++detectSeq;
    pendingDetect = { id, resolve };
    try {
      engineRuntime.worker.postMessage(
        { type: "detect", id, pcm, candidates: LID_CANDIDATES },
        [pcm.buffer],
      );
    } catch {
      pendingDetect = null;
      resolve(null);
    }
  });
}

export function lidAudioFromChunks(chunks) {
  const total = Math.min(
    chunks.reduce((sum, chunk) => sum + chunk.length, 0),
    LID_MAX_SAMPLES,
  );
  const audio = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    if (offset >= total) break;
    const take = Math.min(chunk.length, total - offset);
    audio.set(take === chunk.length ? chunk : chunk.subarray(0, take), offset);
    offset += take;
  }
  return audio;
}

async function getCachedModelBuffer(model) {
  try {
    if (!("caches" in window)) return null;
    const names = await caches.keys();
    if (!names.includes(model.cache)) return null;
    const cache = await caches.open(model.cache);
    const hit = await cache.match(model.url);
    if (!hit) return null;
    return await hit.arrayBuffer();
  } catch {
    return null;
  }
}

async function downloadModelBuffer(model) {
  let response;
  try {
    response = await fetch(model.url, { mode: "cors", credentials: "omit" });
  } catch (err) {
    throw Object.assign(new Error("model download failed"), { code: "download", cause: err });
  }
  if (!response.ok) {
    throw Object.assign(new Error(`model download failed: ${response.status}`), { code: "download" });
  }
  const total = Number(response.headers.get("content-length")) || model.bytes;
  let buffer;
  if (response.body && response.body.getReader) {
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;
    let lastPercent = -1;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      const percent = Math.round(clamp(received / total, 0, 1) * 100);
      if (percent !== lastPercent) {
        lastPercent = percent;
        state.modelProgress = clamp(received / total, 0, 1);
        setStatus("modelDownloading", { percent }, "active");
        renderModelCard();
        renderFileProgress();
      }
    }
    buffer = await new Blob(chunks).arrayBuffer();
  } else {
    buffer = await response.arrayBuffer();
  }
  state.modelProgress = 1;
  try {
    if ("caches" in window) {
      const cache = await caches.open(model.cache);
      await cache.put(
        model.url,
        new Response(new Blob([buffer]), {
          headers: {
            "Content-Type": "application/gzip",
            "Content-Length": String(buffer.byteLength),
          },
        }),
      );
      state.modelCache[model.id] = true;
    }
  } catch {
    // Cache storage may be full or blocked; transcription can still continue online.
  }
  return buffer;
}

function loadModelInWorker(buffer) {
  return new Promise((resolve, reject) => {
    if (!engineRuntime.worker) {
      reject(Object.assign(new Error("engine is not ready"), { code: "load" }));
      return;
    }
    pendingModel = { resolve, reject };
    try {
      engineRuntime.worker.postMessage({ type: "model", buffer }, [buffer]);
    } catch (err) {
      pendingModel = null;
      reject(Object.assign(err, { code: "load" }));
    }
  });
}

export function ensureModel() {
  const modelId = speechMeta(state.speechLang).model;
  if (state.model === "ready" && state.activeModel === modelId) return Promise.resolve();
  if (modelPromise) return modelPromise;

  modelPromise = (async () => {
    const model = SPEECH_MODELS[modelId];
    try {
      if (state.model === "error") state.model = "missing";
      let gz = await getCachedModelBuffer(model);
      if (gz) {
        state.modelCache[modelId] = true;
      } else {
        if (state.engine !== "ready") {
          throw Object.assign(new Error("engine is not ready"), { code: "engine" });
        }
        if (navigator.onLine === false) {
          state.model = "missing";
          renderAll();
          setStatus("modelNeedsNetwork", null, "error");
          throw Object.assign(new Error("offline without model"), { code: "offlineNoModel" });
        }
        state.model = "downloading";
        state.modelProgress = 0;
        renderAll();
        setStatus("modelDownloading", { percent: 0 }, "active");
        gz = await downloadModelBuffer(model);
      }
      if (state.engine !== "ready") {
        throw Object.assign(new Error("engine is not ready"), { code: "engine" });
      }
      state.model = "loading";
      state.modelProgress = 1;
      renderAll();
      setStatus("modelLoading", null, "active");
      if (state.activeModel !== null && state.activeModel !== modelId) {
        closeWorker();
        state.activeModel = null;
        state.engine = "loading";
        await spawnWorker();
      }
      const raw = await gunzip(gz);
      await loadModelInWorker(raw);
      state.activeModel = modelId;
      state.model = "ready";
      state.modelProgress = 1;
      renderAll();
      if (!isBusy()) setStatus("statusReady", null, "success");
    } catch (err) {
      if (state.engine === "loading") {
        state.engine = "error";
        state.engineError = "statusEngineFailed";
      }
      if (err && err.code === "offlineNoModel") throw err;
      if (err && (err.code === "download" || err.code === "load" || err.code === "engine")) {
        state.model = "error";
        state.modelError = err.code === "load" ? "modelLoadFailed" : "modelFailed";
        renderAll();
        setStatus(state.modelError, null, "error");
        throw err;
      }
      state.model = "error";
      state.modelError = "modelFailed";
      renderAll();
      setStatus("modelFailed", null, "error");
      throw err;
    } finally {
      modelPromise = null;
    }
  })();

  return modelPromise;
}
