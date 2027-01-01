import {
  captureMicrophone,
  closeMicrophone,
  microphoneAvailability,
  microphoneErrorCode,
} from "../engine/audio.js";
import { SPEECH_LANGUAGES } from "../languages.js";
import { STORE_AUTO_LANG, STORE_SPEECH_LANG, writeStore } from "./store.js";
import { speechMeta, state, recordSpeechLanguageUse } from "./state.js";
import { clamp } from "./utils.js";
import {
  LID_CHECKS,
  LID_MAX_SAMPLES,
  engineRuntime,
  ensureLidLoaded,
  ensureModel,
  lidAudioFromChunks,
  requestDetection,
} from "./engine.js";
import {
  pauseTimer,
  playbackRuntime,
  resetTimer,
  resetWaveform,
  resumeTimer,
  startTimer,
  stopTimer,
  pushLevel,
  hidePlayback,
} from "./playback.js";
import { renderAll, renderControls, setStatus } from "./ui.js";
import { renderTranscript, transcript, acceptDraft } from "./transcript.js";
import { stopSpeech } from "./read-aloud.js";
import { ensureNotificationPermission, showTranscriptionNotification } from "./notifications.js";

let wakeLockSentinel = null;
let wakeLockWanted = false;

export async function acquireWakeLock() {
  wakeLockWanted = true;
  if (!("wakeLock" in navigator)) return;
  if (wakeLockSentinel) {
    if (!wakeLockSentinel.released) return;
    wakeLockSentinel = null;
  }
  if (document.visibilityState !== "visible") return;
  try {
    const sentinel = await navigator.wakeLock.request("screen");
    if (!wakeLockWanted) {
      const release = sentinel.release();
      if (release && typeof release.catch === "function") release.catch(() => {});
      return;
    }
    wakeLockSentinel = sentinel;
    sentinel.addEventListener("release", () => {
      if (wakeLockSentinel === sentinel) wakeLockSentinel = null;
    });
  } catch {
    wakeLockSentinel = null;
  }
}

export function releaseWakeLock() {
  wakeLockWanted = false;
  const sentinel = wakeLockSentinel;
  wakeLockSentinel = null;
  if (!sentinel) return;
  try {
    const result = sentinel.release();
    if (result && typeof result.catch === "function") result.catch(() => {});
  } catch {
    // the lock is already gone
  }
}

function speechKeyForDetectedCode(code) {
  if (!code) return null;
  const lower = String(code).toLowerCase();
  const exact = SPEECH_LANGUAGES.find((language) => language.code.toLowerCase() === lower);
  if (exact) return exact.key;
  const base = lower.split("-")[0];
  const byBase = SPEECH_LANGUAGES.find(
    (language) => language.code.split("-")[0].toLowerCase() === base,
  );
  return byBase ? byBase.key : null;
}

export function setAutoLanguageEnabled(enabled) {
  state.autoLangEnabled = Boolean(enabled);
  writeStore(STORE_AUTO_LANG, state.autoLangEnabled ? "1" : "0");
  const rec = state.activeRecording;
  if (state.phase === "recording" && rec) {
    if (!state.autoLangEnabled) {
      if (state.status.key === "listeningDetected") setStatus("listening", null, "active");
    } else {
      ensureLidLoaded()
        .then((ok) => {
          if (ok && state.activeRecording === rec) maybeRunLid(rec);
        })
        .catch(() => {});
    }
  }
  renderAll();
}

function handleLidResult(rec, result, minP) {
  if (!state.autoLangEnabled) return;
  if (!result || rec.cancelled || rec.manual || rec.switching) return;
  if (state.phase !== "recording" || state.activeRecording !== rec) return;
  if (!(result.p >= minP)) return;
  const langKey = speechKeyForDetectedCode(result.lang);
  if (!langKey) return;
  if (langKey === state.speechLang) {
    setStatus("listeningDetected", { lang: speechMeta(langKey).label }, "active");
    return;
  }
  applyRecordingLanguage(rec, langKey, true);
}

function maybeRunLid(rec) {
  if (!state.autoLangEnabled) return;
  if (!rec || rec.cancelled || rec.manual || rec.switching || rec.lidBusy) return;
  if (state.phase !== "recording" || state.activeRecording !== rec) return;
  if (!state.lidLoaded) return;
  if (rec.lidStep >= LID_CHECKS.length) return;
  if ((rec.peak || 0) < 0.001) return;
  if (rec.audioSamples > LID_MAX_SAMPLES) return;
  const [minSeconds, minP] = LID_CHECKS[rec.lidStep];
  if (rec.audioSamples < minSeconds * 16000) return;
  rec.lidBusy = true;
  const pcm = lidAudioFromChunks(rec.chunks || []);
  requestDetection(pcm)
    .then((result) => {
      rec.lidBusy = false;
      rec.lidStep++;
      handleLidResult(rec, result, minP);
    })
    .catch(() => {
      rec.lidBusy = false;
      rec.lidStep++;
    });
}

function restartRecordingSession(rec, langKey) {
  if (!engineRuntime.worker || rec.cancelled) return;
  rec.sid = ++engineRuntime.recordSeq;
  transcript.restore(rec.beforeStartSnapshot);
  transcript.newParagraph();
  renderTranscript();
  engineRuntime.worker.postMessage({ type: "start", lang: speechMeta(langKey).code, sid: rec.sid });
  for (const chunk of rec.chunks || []) {
    const copy = chunk.slice();
    engineRuntime.worker.postMessage({ type: "audio", pcm: copy }, [copy.buffer]);
  }
}

export async function applyRecordingLanguage(rec, langKey, auto) {
  if (!rec || rec.switching || state.activeRecording !== rec) return;
  if (state.phase !== "recording") return;
  const previous = state.speechLang;
  rec.switching = true;
  state.speechLang = langKey;
  writeStore(STORE_SPEECH_LANG, langKey);
  renderControls();
  renderTranscript();
  const detectedVars = auto ? { lang: speechMeta(langKey).label } : null;
  setStatus(auto ? "listeningDetected" : "listening", detectedVars, "active");
  try {
    await ensureModel();
    if (state.activeRecording !== rec || rec.cancelled) return;
    await ensureLidLoaded();
    if (state.activeRecording !== rec || rec.cancelled) return;
    restartRecordingSession(rec, langKey);
    recordSpeechLanguageUse(langKey);
    setStatus(auto ? "listeningDetected" : "listening", detectedVars, "active");
  } catch {
    if (state.activeRecording !== rec || rec.cancelled) return;
    state.speechLang = previous;
    writeStore(STORE_SPEECH_LANG, previous);
    renderControls();
    renderTranscript();
    try {
      await ensureModel();
      if (state.activeRecording !== rec || rec.cancelled) return;
      await ensureLidLoaded();
      if (state.activeRecording !== rec || rec.cancelled) return;
      restartRecordingSession(rec, previous);
      setStatus("listening", null, "active");
    } catch {
      if (state.activeRecording === rec) {
        rec.switching = false;
        stopRecording();
      }
      return;
    }
  } finally {
    if (state.activeRecording === rec) {
      rec.switching = false;
      renderControls();
    }
  }
}

export function handleLiveError(statusKey) {
  const rec = state.activeRecording || state.pendingRecord;
  releaseWakeLock();
  if (rec && rec.micHandle) {
    closeMicrophone(rec.micHandle);
    rec.micHandle = null;
  }
  if (state.pendingRecord) {
    state.pendingRecord.cancelled = true;
    state.pendingRecord = null;
  }
  state.phase = "idle";
  state.activeRecording = null;
  resetTimer();
  resetWaveform();
  setStatus(statusKey, null, "error");
  renderAll();
  showTranscriptionNotification("error");
}

function handleMicChunk(rec, pcm) {
  if (rec.cancelled || rec.paused || !rec.ready || state.activeRecording !== rec) return;
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) {
    const v = Math.abs(pcm[i]);
    if (v > peak) peak = v;
  }
  rec.peak = Math.max(rec.peak || 0, peak);
  rec.heard = (rec.heard || 0) + pcm.length;
  rec.audioSamples = (rec.audioSamples || 0) + pcm.length;
  if (rec.chunks) rec.chunks.push(pcm.slice());

  if (engineRuntime.worker && !rec.switching) {
    engineRuntime.worker.postMessage({ type: "audio", pcm }, [pcm.buffer]);
  }

  if ((rec.heard || 0) >= 32000 && (rec.peak || 0) < 0.001 && !rec.fallbackStarted) {
    rec.fallbackStarted = true;
    rec.heard = 0;
    rec.peak = 0;
    const oldHandle = rec.micHandle;
    rec.micHandle = null;
    closeMicrophone(oldHandle);
    captureMicrophone({
      raw: false,
      onChunk: (chunk) => handleMicChunk(rec, chunk),
      onLevel: (level) => handleMicLevel(rec, level),
    })
      .then((handle) => {
        if (rec.cancelled || state.activeRecording !== rec) closeMicrophone(handle);
        else rec.micHandle = handle;
      })
      .catch((err) => {
        if (state.activeRecording !== rec) return;
        rec.ready = false;
        rec.finishStatusKey = microphoneErrorCode(err);
        state.phase = "stopping";
        setStatus(rec.finishStatusKey, null, "error");
        if (rec.micHandle) closeMicrophone(rec.micHandle);
        rec.micHandle = null;
        if (engineRuntime.worker) engineRuntime.worker.postMessage({ type: "stop" });
        renderAll();
      });
  } else if ((rec.heard || 0) >= 32000 && (rec.peak || 0) < 0.001 && !rec.silentWarned) {
    rec.silentWarned = true;
    setStatus("micSilent", null, "error");
  }
  maybeRunLid(rec);
}

function handleMicLevel(rec, level) {
  if (rec.cancelled || !rec.ready || state.activeRecording !== rec) return;
  pushLevel(level);
}

function makeMicCallbacks(pending) {
  return {
    onChunk: (pcm) => {
      if (!pending.ready) return;
      handleMicChunk(pending, pcm);
    },
    onLevel: (level) => {
      if (!pending.ready) return;
      handleMicLevel(pending, level);
    },
  };
}

export async function startRecordingFlow() {
  if (state.phase !== "idle" || state.engine !== "ready" || state.fileJob) return;
  stopSpeech();
  playbackRuntime.autoStopTriggered = false;
  ensureNotificationPermission();
  hidePlayback();
  acceptDraft();
  const pending = {
    cancelled: false,
    ready: false,
    micHandle: null,
    peak: 0,
    heard: 0,
    fallbackStarted: false,
    silentWarned: false,
    startedAt: 0,
    chunks: [],
    audioSamples: 0,
    switching: false,
    manual: false,
    lidStep: 0,
    lidBusy: false,
    beforeStartSnapshot: null,
  };
  state.pendingRecord = pending;
  state.phase = "preparing";
  setStatus("recordPreparing", null, "active");
  renderAll();

  let callbacks = makeMicCallbacks(pending);

  try {
    const availability = microphoneAvailability();
    if (availability === "insecure") throw Object.assign(new Error("insecure"), { code: "micInsecure" });
    if (availability !== "ok") throw Object.assign(new Error("unsupported"), { code: "micUnsupported" });

    const handle = await captureMicrophone({
      raw: true,
      onChunk: (pcm) => callbacks.onChunk(pcm),
      onLevel: (level) => callbacks.onLevel(level),
    });
    if (pending.cancelled || state.pendingRecord !== pending) {
      closeMicrophone(handle);
      return;
    }
    pending.micHandle = handle;

    await ensureModel();
    if (pending.cancelled || state.pendingRecord !== pending) {
      if (pending.micHandle) closeMicrophone(pending.micHandle);
      pending.micHandle = null;
      return;
    }

    if (!engineRuntime.worker) throw Object.assign(new Error("engine missing"), { code: "micUnsupported" });
    pending.sid = ++engineRuntime.recordSeq;
    pending.baselineText = transcript.toText();
    pending.beforeStartSnapshot = transcript.snapshot();
    engineRuntime.worker.postMessage({
      type: "start",
      lang: speechMeta(state.speechLang).code,
      sid: pending.sid,
    });
    transcript.newParagraph();
    renderTranscript();

    pending.ready = true;
    pending.startedAt = performance.now();
    state.activeRecording = pending;
    state.pendingRecord = null;
    state.phase = "recording";
    acquireWakeLock();
    startTimer();
    setStatus("listening", null, "active");
    renderAll();
    if (state.autoLangEnabled) {
      ensureLidLoaded()
        .then((ok) => {
          if (ok && state.activeRecording === pending) maybeRunLid(pending);
        })
        .catch(() => {});
    }
  } catch (err) {
    const stillCurrent = state.pendingRecord === pending;
    if (pending.micHandle) {
      closeMicrophone(pending.micHandle);
      pending.micHandle = null;
    }
    if (stillCurrent) {
      state.pendingRecord = null;
      state.phase = "idle";
    }
    if (!pending.cancelled) {
      let key = null;
      if (err && ["micInsecure", "micUnsupported", "micDenied", "micNotFound", "micBusy"].includes(err.code)) {
        key = err.code;
      } else if (err && err.code === "offlineNoModel") {
        key = "modelNeedsNetwork";
      } else if (err && (err.code === "download" || err.code === "load" || err.code === "engine")) {
        key = null; // ensureModel already set the message
      } else if (err && err.name) {
        key = microphoneErrorCode(err);
      } else {
        key = "genericError";
      }
      if (key) setStatus(key, null, "error");
    }
    resetTimer();
    resetWaveform();
    releaseWakeLock();
    renderAll();
  }
}

export function cancelPendingRecord() {
  releaseWakeLock();
  const pending = state.pendingRecord;
  if (pending) {
    pending.cancelled = true;
    if (pending.micHandle) {
      closeMicrophone(pending.micHandle);
      pending.micHandle = null;
    }
    state.pendingRecord = null;
  }
  state.phase = "idle";
  resetTimer();
  resetWaveform();
  if (state.model === "missing" && navigator.onLine === false) {
    setStatus("modelNeedsNetwork", null, "error");
  } else if (state.model === "downloading") {
    setStatus("modelDownloading", { percent: Math.round(clamp(state.modelProgress, 0, 1) * 100) }, "active");
  } else if (state.model === "loading") {
    setStatus("modelLoading", null, "active");
  } else {
    setStatus("statusReady", null, "neutral");
  }
  renderAll();
}

export function pauseRecording() {
  if (state.phase !== "recording" || !state.activeRecording) return;
  const rec = state.activeRecording;
  if (rec.switching) return;
  rec.paused = true;
  if (rec.micHandle) {
    closeMicrophone(rec.micHandle);
    rec.micHandle = null;
  }
  pauseTimer();
  resetWaveform();
  releaseWakeLock();
  state.phase = "paused";
  setStatus("recordPaused", null, "neutral");
  renderAll();
}

export async function resumeRecording() {
  if (state.phase !== "paused" || !state.activeRecording) return;
  const rec = state.activeRecording;
  if (rec.resuming) return;
  rec.resuming = true;
  renderAll();
  try {
    const handle = await captureMicrophone({
      raw: true,
      onChunk: (pcm) => handleMicChunk(rec, pcm),
      onLevel: (level) => handleMicLevel(rec, level),
    });
    if (state.activeRecording !== rec || state.phase !== "paused" || rec.cancelled) {
      closeMicrophone(handle);
      return;
    }
    rec.micHandle = handle;
    rec.paused = false;
    rec.ready = true;
    state.phase = "recording";
    resumeTimer();
    acquireWakeLock();
    setStatus("listening", null, "active");
    renderAll();
  } catch (err) {
    if (state.activeRecording !== rec) return;
    rec.finishStatusKey = microphoneErrorCode(err);
    rec.ready = false;
    if (rec.micHandle) closeMicrophone(rec.micHandle);
    rec.micHandle = null;
    state.phase = "stopping";
    setStatus(rec.finishStatusKey || "genericError", null, "error");
    if (engineRuntime.worker) engineRuntime.worker.postMessage({ type: "stop" });
    renderAll();
  } finally {
    rec.resuming = false;
    renderAll();
  }
}

export function onPauseClick() {
  if (state.phase === "recording") pauseRecording();
  else if (state.phase === "paused") resumeRecording();
}

export function stopRecording() {
  if ((state.phase !== "recording" && state.phase !== "paused") || !state.activeRecording) return;
  releaseWakeLock();
  const rec = state.activeRecording;
  rec.ready = false;
  rec.cancelled = true;
  if (rec.micHandle) {
    closeMicrophone(rec.micHandle);
    rec.micHandle = null;
  }
  stopTimer();
  state.phase = "stopping";
  setStatus("stopping", null, "active");
  if (engineRuntime.worker) engineRuntime.worker.postMessage({ type: "stop" });
  renderAll();
}

export function onRecordClick() {
  if (state.phase === "recording" || state.phase === "paused") {
    stopRecording();
  } else if (state.phase === "preparing") {
    cancelPendingRecord();
  } else if (state.phase === "idle") {
    startRecordingFlow();
  }
}
