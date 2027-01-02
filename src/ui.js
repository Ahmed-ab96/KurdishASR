import { state } from "./state.js";
import {
  STORE_TEXT_SIZE,
  STORE_WELCOME_SEEN,
  TEXT_SIZES,
  TEXT_SIZE_LABEL_KEYS,
  readStore,
  writeStore,
} from "./store.js";
import { t } from "./utils.js";
import { dom, ICONS } from "./dom.js";
import { transcript, renderEditButton } from "./transcript.js";
import { renderPlayback } from "./playback.js";
import { renderModelCard, renderModelsCard } from "./models.js";
import { renderFileProgress } from "./file-upload.js";
import { renderSpeechControls } from "./read-aloud.js";
import { currentThemeLabel } from "./theme.js";
import { renderAutoStop, renderSpeechOptions, renderUiLangPicker } from "./settings.js";

export const toastRuntime = {
  toastAction: null,
};

let toastTimer = null;

export function hideToast(runExpire = true) {
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
  dom.toast.classList.remove("show", "has-action");
  if (dom.toastAction) dom.toastAction.hidden = true;
  const current = toastRuntime.toastAction;
  toastRuntime.toastAction = null;
  if (runExpire && current && typeof current.onExpire === "function") {
    try {
      current.onExpire();
    } catch {
      // nothing else to do
    }
  }
}

export function showToast(message, isError = false, action = null) {
  if (toastRuntime.toastAction) hideToast(true);
  if (dom.toastText) dom.toastText.textContent = message;
  else dom.toast.textContent = message;
  dom.toast.dataset.tone = isError ? "error" : "success";
  dom.toast.classList.add("show");
  if (action && dom.toastAction) {
    dom.toastAction.hidden = false;
    dom.toastAction.textContent = action.label;
    dom.toastAction.setAttribute("aria-label", action.ariaLabel || action.label);
    dom.toast.classList.add("has-action");
    toastRuntime.toastAction = action;
  } else {
    if (dom.toastAction) dom.toastAction.hidden = true;
    dom.toast.classList.remove("has-action");
    toastRuntime.toastAction = null;
  }
  clearTimeout(toastTimer);
  const duration = action && action.duration ? action.duration : 2400;
  toastTimer = setTimeout(() => hideToast(true), duration);
}

export function setStatus(key, vars = null, tone = "neutral") {
  state.status = { key, vars, tone };
  renderStatus();
}

export function renderStatus() {
  dom.statusText.textContent = t(state.status.key, state.status.vars);
  dom.statusBar.dataset.tone = state.status.tone;
  dom.offlineChip.hidden = navigator.onLine !== false;
  dom.offlineChip.textContent = t("offlineBadge");
}

export function isBusy() {
  return state.phase !== "idle" || state.fileJob !== null || state.editing;
}

export function renderActions() {
  const blocked = isBusy();
  const hasText = transcript.hasText();
  dom.copyBtn.disabled = blocked || !hasText;
  dom.downloadBtn.disabled = blocked || !hasText;
  dom.downloadSrtBtn.disabled = blocked || !hasText;
  dom.downloadWordSrtBtn.disabled = blocked || !hasText;
  dom.downloadDocBtn.disabled = blocked || !hasText;
  dom.printBtn.hidden = typeof window.print !== "function";
  dom.printBtn.disabled = blocked || !hasText;
  dom.shareBtn.disabled = blocked || !hasText;
  dom.clearBtn.disabled = blocked || !hasText;
  dom.copyBtn.setAttribute("aria-label", t("copyAria"));
  dom.downloadBtn.setAttribute("aria-label", t("downloadAria"));
  dom.downloadSrtBtn.setAttribute("aria-label", t("downloadSrtAria"));
  dom.downloadWordSrtBtn.setAttribute("aria-label", t("downloadWordSrtAria"));
  dom.downloadDocBtn.setAttribute("aria-label", t("downloadDocAria"));
  dom.printBtn.setAttribute("aria-label", t("printAria"));
  dom.printBtn.title = t("printAria");
  dom.shareBtn.setAttribute("aria-label", t("shareAria"));
  dom.importBtn.disabled = blocked;
  dom.importBtn.setAttribute("aria-label", t("importAria"));
  dom.pasteBtn.disabled = blocked;
  dom.pasteBtn.setAttribute("aria-label", t("pasteAria"));
  dom.pasteBtn.title = t("pasteAria");
  if (dom.findBtn) {
    dom.findBtn.disabled = state.editing || !hasText;
    dom.findBtn.setAttribute("aria-label", t("findInTranscript"));
    dom.findBtn.title = t("findInTranscript");
    dom.findBtn.setAttribute("aria-pressed", String(state.findOpen));
  }
  dom.clearBtn.setAttribute("aria-label", t("clearAria"));
  if (dom.transcriptMoreBtn) {
    const moreAria = t("transcriptMoreAria");
    dom.transcriptMoreBtn.setAttribute("aria-label", moreAria);
    dom.transcriptMoreBtn.title = moreAria;
  }
  renderSpeechControls(blocked, hasText);
  updateHistoryDownloadButton();
  renderEditButton();
}

export function updateHistoryDownloadButton() {
  if (!dom.historyDownloadAllBtn) return;
  const has = state.historyAvailable && state.historyItems.length > 0;
  const blocked = !has || isBusy();
  dom.historyDownloadAllBtn.hidden = !has;
  dom.historyDownloadAllBtn.disabled = blocked;
  if (dom.historyDownloadDocBtn) {
    dom.historyDownloadDocBtn.hidden = !has;
    dom.historyDownloadDocBtn.disabled = blocked;
    dom.historyDownloadDocBtn.setAttribute("aria-label", t("historyDownloadDocAria"));
    dom.historyDownloadDocBtn.title = t("historyDownloadDocAria");
  }
  if (dom.historyBackupBtn) {
    dom.historyBackupBtn.hidden = !has;
    dom.historyBackupBtn.disabled = blocked;
    dom.historyBackupBtn.setAttribute("aria-label", t("historyBackupAria"));
    dom.historyBackupBtn.title = t("historyBackupAria");
  }
  if (dom.historyRestoreBtn) {
    dom.historyRestoreBtn.hidden = !state.historyAvailable;
    dom.historyRestoreBtn.disabled = !state.historyAvailable || isBusy();
    dom.historyRestoreBtn.setAttribute("aria-label", t("historyRestoreAria"));
    dom.historyRestoreBtn.title = t("historyRestoreAria");
  }
}

export function renderMode() {
  const speak = state.mode === "speak";
  dom.speakPanel.hidden = !speak;
  dom.uploadPanel.hidden = speak;
  const label = t(speak ? "modeUpload" : "modeSpeak");
  dom.modeSwitchIcon.innerHTML = speak ? ICONS.upload : ICONS.mic;
  dom.modeSwitchLabel.textContent = label;
  dom.modeToggleBtn.setAttribute("aria-label", label);
  dom.modeToggleBtn.title = label;
  renderPlayback();
  renderAutoStop();
}

export function renderRecordPanel() {
  const ready = state.engine === "ready";
  const recording = state.phase === "recording";
  const paused = state.phase === "paused";
  const preparing = state.phase === "preparing";
  const stopping = state.phase === "stopping";
  const blockedByFile = state.fileJob !== null;

  dom.recordBtn.classList.toggle("is-recording", recording);
  dom.recordBtn.classList.toggle("is-paused", paused);
  dom.recordBtn.classList.toggle("is-preparing", preparing);
  dom.recordBtn.classList.toggle("is-stopping", stopping);
  dom.speakPanel.classList.toggle("is-recording", recording);
  dom.speakPanel.classList.toggle("is-preparing", preparing);
  dom.recordBtn.disabled = !ready || stopping || blockedByFile || state.editing;

  if (recording) {
    dom.recordIcon.innerHTML = ICONS.stop;
    dom.recordLabel.textContent = t("recordStop");
    dom.recordBtn.setAttribute("aria-label", t("recordStopAria"));
  } else if (paused) {
    dom.recordIcon.innerHTML = ICONS.pause;
    dom.recordLabel.textContent = t("recordPaused");
    dom.recordBtn.setAttribute("aria-label", t("recordPausedAria"));
  } else if (preparing) {
    dom.recordIcon.innerHTML = ICONS.stop;
    dom.recordLabel.textContent = t("recordCancel");
    dom.recordBtn.setAttribute("aria-label", t("recordCancelAria"));
  } else {
    dom.recordIcon.innerHTML = ICONS.mic;
    dom.recordLabel.textContent = t("recordStart");
    dom.recordBtn.setAttribute("aria-label", t("recordStartAria"));
  }
  dom.recordBtn.setAttribute("aria-pressed", String(recording));

  if (dom.pauseBtn) {
    const rec = state.activeRecording;
    const showPause = ready && (recording || paused) && rec && !rec.switching && !blockedByFile;
    dom.pauseBtn.hidden = !showPause;
    dom.pauseBtn.disabled = !showPause || Boolean(rec && rec.resuming);
    const pauseLabel = t(paused ? "recordResumeAria" : "recordPauseAria");
    dom.pauseBtn.setAttribute("aria-label", pauseLabel);
    dom.pauseBtn.title = pauseLabel;
    dom.pauseBtn.setAttribute("aria-pressed", String(paused));
    dom.pauseBtnIcon.innerHTML = paused ? ICONS.play : ICONS.pause;
    dom.pauseBtnLabel.textContent = t(paused ? "recordResume" : "recordPause");
  }
  dom.speakHint.textContent = t("speakHint");
}

export function renderControls() {
  const busy = isBusy();
  const ready = state.engine === "ready";

  renderUiLangPicker();
  renderSpeechOptions();
  const rec = state.activeRecording;
  const live = state.phase === "recording" && rec && !rec.switching;
  dom.autoLangToggle.checked = state.autoLangEnabled;
  dom.autoLangToggle.disabled = state.engine !== "ready" || (isBusy() && !live);

  dom.modeToggleBtn.disabled = busy;
  dom.chooseFileBtn.disabled = !ready || busy;
  dom.fileInput.disabled = !ready || busy;
  dom.dropzone.classList.toggle("is-disabled", !ready || busy);
  if (dom.settingsBackupBtn) dom.settingsBackupBtn.disabled = busy;
  if (dom.settingsRestoreBtn) {
    dom.settingsRestoreBtn.disabled =
      busy || state.model === "downloading" || state.model === "loading";
  }

  renderMode();
  renderRecordPanel();
  renderActions();
  renderThemeButtonOnly();
}

export function renderThemeButtonOnly() {
  const label = currentThemeLabel();
  dom.themeIcon.innerHTML = ICONS[state.theme];
  dom.themeBtn.setAttribute("aria-label", t("themeAria", { mode: label }));
  dom.themeBtn.title = t("themeAria", { mode: label });
}

export function renderTextSize() {
  if (dom.transcript) dom.transcript.dataset.size = state.transcriptSize;
  if (!dom.textSizeBtn) return;
  const current = t(TEXT_SIZE_LABEL_KEYS[state.transcriptSize]);
  const label = t("textSizeAria", { size: current });
  dom.textSizeBtn.setAttribute("aria-label", label);
  dom.textSizeBtn.title = label;
  if (dom.textSizeGlyph) dom.textSizeGlyph.dataset.size = state.transcriptSize;
  if (dom.textSizeLabel) dom.textSizeLabel.textContent = current;
}

export function cycleTextSize() {
  const index = TEXT_SIZES.indexOf(state.transcriptSize);
  state.transcriptSize = TEXT_SIZES[(index + 1) % TEXT_SIZES.length];
  writeStore(STORE_TEXT_SIZE, state.transcriptSize);
  renderTextSize();
  showToast(t("textSizeChanged", { size: t(TEXT_SIZE_LABEL_KEYS[state.transcriptSize]) }));
}

export function renderAll() {
  renderControls();
  renderModelCard();
  renderModelsCard();
  renderFileProgress();
  renderPlayback();
  renderTextSize();
  renderStatus();
  renderThemeButtonOnly();
  if (dom.speakHint) dom.speakHint.textContent = t("speakHint");
}

export function maybeShowWelcome() {
  if (!dom.welcomeSheet) return;
  if (readStore(STORE_WELCOME_SEEN) === "1") return;
  dom.welcomeSheet.hidden = false;
  if (dom.welcomeStartBtn) dom.welcomeStartBtn.focus({ preventScroll: true });
}

export function dismissWelcome() {
  writeStore(STORE_WELCOME_SEEN, "1");
  if (dom.welcomeSheet) dom.welcomeSheet.hidden = true;
  if (dom.recordBtn && !dom.recordBtn.disabled) {
    dom.recordBtn.focus({ preventScroll: true });
  }
}
