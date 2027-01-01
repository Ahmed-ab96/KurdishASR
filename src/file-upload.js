import { decodeAudioFile } from "../engine/audio.js";
import { speechMeta, state } from "./state.js";
import { buildWavBlob, clamp, estimateFileRemaining, formatClock, t } from "./utils.js";
import { dom } from "./dom.js";
import { renderAll, renderControls, setStatus } from "./ui.js";
import { engineRuntime, ensureModel } from "./engine.js";
import { hidePlayback } from "./playback.js";
import { acceptDraft, renderTranscript, transcript } from "./transcript.js";
import { stopSpeech } from "./read-aloud.js";
import { ensureNotificationPermission, showTranscriptionNotification } from "./notifications.js";
import { acquireWakeLock, releaseWakeLock } from "./recording.js";
import { saveCompletedTranscript, saveEntryAudioBlob } from "./history-store.js";

let fileSeq = 0;

function renderFileQueueText() {
  if (!dom.fileQueueText) return;
  const total = state.fileQueueTotal;
  const show = state.fileJob !== null && total > 1;
  dom.fileQueueText.hidden = !show;
  if (!show) {
    dom.fileQueueText.textContent = "";
    return;
  }
  const current = Math.min(total, state.fileQueueDone + 1);
  const remaining = Math.max(0, total - state.fileQueueDone - 1);
  const parts = [t("fileQueueInfo", { current, total, remaining })];
  const next = state.fileQueue[0];
  if (next) parts.push(t("fileQueueNext", { name: next.name }));
  dom.fileQueueText.textContent = parts.join(" · ");
}

export function renderFileProgress() {
  const job = state.fileJob;
  dom.dropzone.hidden = job !== null;
  dom.fileProgress.hidden = job === null;
  renderFileQueueText();
  if (!job) return;

  dom.fileName.textContent = job.file.name;
  dom.fileCancelBtn.textContent = t("cancel");
  dom.fileCancelBtn.disabled = job.phase === "cancelling";
  dom.fileProgressBar.setAttribute("aria-label", t("fileProgressAria"));

  if (job.phase === "decoding") {
    dom.fileProgressBar.removeAttribute("value");
    dom.fileProgressText.textContent = t("decodingFile");
    return;
  }

  if (job.phase === "preparing") {
    if (state.model === "downloading") {
      const percent = Math.round(clamp(state.modelProgress, 0, 1) * 100);
      dom.fileProgressBar.value = clamp(state.modelProgress, 0, 1);
      dom.fileProgressText.textContent = t("modelDownloading", { percent });
    } else if (state.model === "loading") {
      dom.fileProgressBar.removeAttribute("value");
      dom.fileProgressText.textContent = t("modelLoading");
    } else {
      dom.fileProgressBar.removeAttribute("value");
      dom.fileProgressText.textContent = t("transcribePreparing");
    }
    return;
  }

  if (job.phase === "transcribing" || job.phase === "cancelling") {
    const ratio = clamp(job.progress || 0, 0, 1);
    const percent = Math.round(ratio * 100);
    dom.fileProgressBar.value = ratio;
    const eta = job.phase === "transcribing" ? estimateFileRemaining(job, ratio) : null;
    if (eta !== null) {
      const time = formatClock(eta);
      dom.fileProgressBar.setAttribute("aria-label", t("fileProgressEtaAria", { percent, time }));
      dom.fileProgressText.textContent = `${t("transcribingProgress", { percent })} · ${t("fileTimeRemaining", { time })}`;
    } else {
      dom.fileProgressText.textContent = t("transcribingProgress", { percent });
    }
  }
}

function resetFileQueue() {
  state.fileQueue = [];
  state.fileQueueTotal = 0;
  state.fileQueueDone = 0;
}

export function finishFileJob(kind, statusKey = null) {
  const job = state.fileJob;
  if (!job) return;
  if (kind !== "done") {
    transcript.restore(job.snapshot);
    renderTranscript();
  } else {
    transcript.commitPartial();
    transcript.clearPartial();
    renderTranscript();
  }
  state.fileJob = null;
  state.fileQueueDone += 1;
  if (kind === "done") {
    const savedEntry = saveCompletedTranscript();
    if (savedEntry && job.audioBlob) saveEntryAudioBlob(savedEntry.id, job.audioBlob);
  }
  const nextFile = kind === "done" && state.fileQueue.length ? state.fileQueue.shift() : null;
  if (!nextFile) {
    resetFileQueue();
    releaseWakeLock();
  }
  if (kind === "cancelled") setStatus("cancelled", null, "neutral");
  else if (kind === "error") {
    if (statusKey) setStatus(statusKey, null, "error");
  } else {
    setStatus("statusDone", null, "success");
  }
  renderFileProgress();
  renderControls();
  if (nextFile) {
    transcribeFileFlow(nextFile);
  } else if (kind === "done") {
    showTranscriptionNotification("done");
  } else if (kind === "error") {
    showTranscriptionNotification("error");
  }
}

async function transcribeFileFlow(file) {
  if (!file || state.fileJob || state.phase !== "idle") return;
  if (state.engine !== "ready") return;
  stopSpeech();
  hidePlayback();
  acceptDraft();

  const job = {
    id: ++fileSeq,
    file,
    phase: "decoding",
    progress: 0,
    cancelled: false,
    started: false,
    snapshot: transcript.snapshot(),
  };
  state.fileJob = job;
  acquireWakeLock();
  setStatus("decodingFile", null, "active");
  renderAll();

  try {
    let pcm;
    try {
      pcm = await decodeAudioFile(file);
    } catch {
      throw Object.assign(new Error("decode failed"), { code: "decode" });
    }
    if (job.cancelled || state.fileJob !== job) return;

    try {
      job.audioBlob = buildWavBlob([pcm]);
    } catch {
      job.audioBlob = null;
    }

    job.phase = "preparing";
    renderFileProgress();
    setStatus("transcribePreparing", null, "active");
    await ensureModel();
    if (job.cancelled || state.fileJob !== job) return;

    transcript.reset();
    state.followTranscript = true;
    renderTranscript();

    job.phase = "transcribing";
    job.started = true;
    job.progress = 0;
    job.startedAt = performance.now();
    renderFileProgress();
    setStatus("transcribePreparing", null, "active");
    if (!engineRuntime.worker) throw Object.assign(new Error("engine missing"), { code: "engine" });

    engineRuntime.worker.postMessage(
      {
        type: "file",
        id: job.id,
        pcm,
        lang: speechMeta(state.speechLang).code,
        startedAt: job.startedAt,
      },
      [pcm.buffer],
    );
  } catch (err) {
    if (job.cancelled || state.fileJob !== job) return;
    if (err && err.code === "decode") finishFileJob("error", "fileUnreadable");
    else if (err && err.code === "offlineNoModel") finishFileJob("error", "modelNeedsNetwork");
    else if (err && (err.code === "download" || err.code === "load" || err.code === "engine")) {
      finishFileJob("error", null);
    } else finishFileJob("error", "genericError");
  }
}

export function cancelFileJob() {
  const job = state.fileJob;
  if (!job) return;
  state.fileQueue = [];
  if (job.phase === "transcribing") {
    job.phase = "cancelling";
    job.cancelled = true;
    if (engineRuntime.worker) engineRuntime.worker.postMessage({ type: "cancel", id: job.id });
    renderFileProgress();
    return;
  }
  job.cancelled = true;
  finishFileJob("cancelled");
}

function enqueueFiles(files) {
  const list = Array.from(files || []).filter(Boolean);
  if (!list.length) return;
  if (state.fileJob || state.phase !== "idle" || state.engine !== "ready") return;
  ensureNotificationPermission();
  state.fileQueue = list.slice(1);
  state.fileQueueTotal = list.length;
  state.fileQueueDone = 0;
  transcribeFileFlow(list[0]);
}

export function onFilesChosen(files) {
  if (!files || !files.length) return;
  enqueueFiles(files);
}
