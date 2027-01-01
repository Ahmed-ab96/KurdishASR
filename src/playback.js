import { state } from "./state.js";
import { buildWavBlob, clamp, downloadStamp, formatClock, saveBlob, t } from "./utils.js";
import { dom, ICONS } from "./dom.js";
import { isBusy, showToast } from "./ui.js";
import { renderTranscript } from "./transcript.js";
import { stopRecording } from "./recording.js";

export const playbackRuntime = {
  playbackUrl: null,
  playbackBlob: null,
  playbackActiveWord: null,
  autoStopTriggered: false,
};

let timerInterval = null;
let timerStart = 0;
let timerBase = 0;
let lastLevelPaint = 0;
let levelCount = 0;
const levelHistory = new Array(24).fill(0);

export function buildWaveform() {
  dom.waveform.innerHTML = "";
  for (let i = 0; i < levelHistory.length; i++) {
    const bar = document.createElement("span");
    bar.className = "wave-bar";
    bar.style.transform = "scaleY(0.12)";
    dom.waveform.appendChild(bar);
  }
}

function paintWaveform(active) {
  const bars = dom.waveform.children;
  for (let i = 0; i < bars.length; i++) {
    const value = active ? levelHistory[i] : 0;
    bars[i].style.transform = `scaleY(${(0.12 + value * 0.88).toFixed(3)})`;
  }
  dom.waveform.classList.toggle("is-active", Boolean(active));
}

export function resetWaveform() {
  levelHistory.fill(0);
  paintWaveform(false);
}

export function pushLevel(level) {
  const shaped = Math.pow(clamp(level, 0, 1), 0.72);
  levelHistory.shift();
  levelHistory.push(shaped);
  levelCount++;
  const now = performance.now();
  if (levelCount % 2 === 0 || now - lastLevelPaint > 80) {
    lastLevelPaint = now;
    paintWaveform(true);
  }
}

function updateTimer() {
  const elapsed = Math.max(0, Math.floor(timerBase + (performance.now() - timerStart) / 1000));
  dom.timer.textContent = formatClock(elapsed);
  checkAutoStop(elapsed);
}

function checkAutoStop(elapsed) {
  if (playbackRuntime.autoStopTriggered || state.phase !== "recording") return;
  const limit = state.autoStopMinutes * 60;
  if (!limit || elapsed < limit) return;
  playbackRuntime.autoStopTriggered = true;
  stopRecording();
}

export function startTimer() {
  stopTimer();
  timerBase = 0;
  timerStart = performance.now();
  dom.timer.textContent = "00:00";
  timerInterval = setInterval(updateTimer, 250);
}

export function pauseTimer() {
  if (!timerInterval) return;
  timerBase += (performance.now() - timerStart) / 1000;
  stopTimer();
  updateTimer();
}

export function resumeTimer() {
  if (timerInterval) return;
  timerStart = performance.now();
  timerInterval = setInterval(updateTimer, 250);
}

export function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

export function resetTimer() {
  stopTimer();
  timerBase = 0;
  dom.timer.textContent = "00:00";
}

export function renderPlayback() {
  if (!dom.playback) return;
  const audio = dom.playbackAudio;
  const playing = audio && !audio.paused && !audio.ended && playbackRuntime.playbackUrl !== null;
  dom.playback.hidden = !playbackRuntime.playbackUrl || state.mode !== "speak";
  if (!playbackRuntime.playbackUrl) return;
  dom.playbackIcon.innerHTML = playing ? ICONS.pause : ICONS.play;
  const label = t(playing ? "playbackPauseAria" : "playbackPlayAria");
  dom.playbackBtn.setAttribute("aria-label", label);
  dom.playbackBtn.title = label;
  dom.playbackBtn.setAttribute("aria-pressed", String(playing));
  dom.playbackProgress.setAttribute("aria-label", t("playbackProgressAria"));
  const downloadLabel = t("recordingDownloadAria");
  dom.playbackDownloadBtn.setAttribute("aria-label", downloadLabel);
  dom.playbackDownloadBtn.title = downloadLabel;
  dom.playbackDownloadBtn.disabled = !playbackRuntime.playbackUrl || isBusy();
  const duration = audio ? audio.duration : NaN;
  const ratio = Number.isFinite(duration) && duration > 0 ? audio.currentTime / duration : 0;
  dom.playbackProgress.value = clamp(ratio, 0, 1);
}

export function clearPlaybackHighlight() {
  if (playbackRuntime.playbackActiveWord) {
    playbackRuntime.playbackActiveWord.classList.remove("is-playing");
    playbackRuntime.playbackActiveWord = null;
  }
}

export function updatePlaybackHighlight() {
  const audio = dom.playbackAudio;
  if (!audio || audio.paused || audio.ended || playbackRuntime.playbackUrl === null) {
    clearPlaybackHighlight();
    return;
  }
  const t = audio.currentTime;
  let active = null;
  for (const span of dom.transcript.querySelectorAll(".word-seek")) {
    const start = Number(span.dataset.wordStart);
    if (!Number.isFinite(start) || start > t) continue;
    const endRaw = Number(span.dataset.wordEnd);
    const end = Number.isFinite(endRaw) ? endRaw : start + 0.4;
    if (t >= start && t < end) {
      active = span;
      break;
    }
  }
  if (active === playbackRuntime.playbackActiveWord) return;
  clearPlaybackHighlight();
  if (active) {
    active.classList.add("is-playing");
    playbackRuntime.playbackActiveWord = active;
  }
}

function seekPlaybackTo(seconds) {
  if (playbackRuntime.playbackUrl === null) return;
  const audio = dom.playbackAudio;
  try {
    audio.currentTime = seconds;
  } catch {
    return;
  }
  const attempt = audio.play();
  if (attempt && typeof attempt.catch === "function") attempt.catch(() => renderPlayback());
}

export function onTranscriptWordClick(event) {
  if (state.editing || playbackRuntime.playbackUrl === null) return;
  const span = event.target.closest(".word-seek");
  if (!span || !dom.transcript.contains(span)) return;
  const start = Number(span.dataset.wordStart);
  if (!Number.isFinite(start)) return;
  seekPlaybackTo(Math.max(0, start));
}

export function hidePlayback() {
  clearPlaybackHighlight();
  const hadRecording = state.playbackRecordingId !== null;
  state.playbackRecordingId = null;
  if (dom.playbackAudio) {
    dom.playbackAudio.pause();
    dom.playbackAudio.removeAttribute("src");
    dom.playbackAudio.load();
  }
  if (playbackRuntime.playbackUrl) {
    URL.revokeObjectURL(playbackRuntime.playbackUrl);
    playbackRuntime.playbackUrl = null;
  }
  playbackRuntime.playbackBlob = null;
  if (dom.playbackProgress) dom.playbackProgress.value = 0;
  renderPlayback();
  if (hadRecording) renderTranscript();
}

export function setupPlayback(chunks, recordingId = null) {
  hidePlayback();
  const total = chunks ? chunks.reduce((sum, chunk) => sum + chunk.length, 0) : 0;
  if (!chunks || !total) return;
  try {
    playbackRuntime.playbackBlob = buildWavBlob(chunks);
    playbackRuntime.playbackUrl = URL.createObjectURL(playbackRuntime.playbackBlob);
    state.playbackRecordingId = recordingId;
    dom.playbackAudio.src = playbackRuntime.playbackUrl;
    dom.playbackAudio.load();
    renderPlayback();
  } catch {
    hidePlayback();
  }
}

export function downloadLastRecording() {
  if (!playbackRuntime.playbackBlob || isBusy()) return;
  try {
    saveBlob(playbackRuntime.playbackBlob, `deng-${downloadStamp()}.wav`);
    showToast(t("recordingSaved"));
  } catch {
    showToast(t("recordingSaveFailed"), true);
  }
}

export function togglePlayback() {
  if (!playbackRuntime.playbackUrl) return;
  const audio = dom.playbackAudio;
  if (audio.paused) {
    const attempt = audio.play();
    if (attempt && typeof attempt.catch === "function") attempt.catch(() => renderPlayback());
  } else {
    audio.pause();
  }
}
