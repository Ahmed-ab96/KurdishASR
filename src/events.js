import { dom } from "./dom.js";
import { state } from "./state.js";
import { clamp, t } from "./utils.js";
import {
  cycleTextSize,
  dismissWelcome,
  hideToast,
  isBusy,
  renderAll,
  renderMode,
  renderControls,
  renderStatus,
  toastRuntime,
} from "./ui.js";
import { cycleTheme, openAccentDialog, setAccent, updateThemeColor } from "./theme.js";
import {
  backupSettings,
  restoreSettingsFile,
  setAutoStopMinutes,
  setSpeechLanguage,
  setUiLanguage,
} from "./settings.js";
import {
  acquireWakeLock,
  onPauseClick,
  onRecordClick,
  setAutoLanguageEnabled,
} from "./recording.js";
import {
  clearPlaybackHighlight,
  downloadLastRecording,
  onTranscriptWordClick,
  renderPlayback,
  togglePlayback,
  updatePlaybackHighlight,
} from "./playback.js";
import { cancelFileJob, onFilesChosen } from "./file-upload.js";
import {
  discardDraft,
  finishEditing,
  flushDraftSave,
  keepDraft,
  onTranscriptKeydown,
  onTranscriptPaste,
  startEditing,
  transcript,
  updateTranscriptCount,
} from "./transcript.js";
import { closeFind, setFindQuery, stepFind, toggleFind } from "./find.js";
import {
  clearTranscript,
  confirmImport,
  confirmPaste,
  copyTranscript,
  downloadDoc,
  downloadSubtitles,
  downloadTranscript,
  downloadWordSubtitles,
  onImportChosen,
  onPasteClick,
  shareTranscript,
  transcriptActionsRuntime,
} from "./transcript-actions.js";
import { printHistoryEntry, printTranscript } from "./print.js";
import {
  cycleSpeechRate,
  openVoiceDialog,
  renderSpeechControls,
  renderVoiceChoices,
  selectSpeechVoice,
  speechSupported,
  stopHistoryEntrySpeech,
  stopSpeech,
  toggleHistoryEntrySpeech,
  toggleSpeech,
} from "./read-aloud.js";
import {
  applyHistoryTitle,
  bulkDeleteSelectedHistory,
  bulkDownloadSelectedHistory,
  bulkRemoveAudioSelectedHistory,
  clearAllHistory,
  copyHistoryEntry,
  deleteHistoryEntry,
  deleteHistoryEntryAudio,
  downloadHistoryAll,
  downloadHistoryDoc,
  downloadHistoryEntry,
  downloadHistoryEntryAudio,
  historyActionsRuntime,
  openHistoryEntry,
  openHistoryTitleDialog,
  setHistoryEnabled,
  shareHistoryEntry,
  shareHistoryEntryAudio,
  toggleHistoryAudio,
  toggleHistoryPinned,
} from "./history-actions.js";
import {
  closeHistoryEntrySheet,
  openHistoryEntrySheet,
  renderHistory,
  toggleHistorySelectAll,
  toggleHistorySelectMode,
  toggleHistorySelection,
  toggleHistorySort,
} from "./history-view.js";
import { backupHistory, restoreHistoryFile } from "./history-store.js";
import { ensureModel, refreshIdleStatus } from "./engine.js";
import { confirmModelDelete, modelsRuntime, openModelDeleteDialog } from "./models.js";
import { closeSheet, initSheet, openSheet } from "./sheets.js";

function switchMode(mode) {
  if (isBusy() || (mode !== "speak" && mode !== "upload")) return;
  state.mode = mode;
  renderMode();
  renderControls();
}

export function wireEvents() {
  [dom.modelsSheet, dom.historyMenuSheet, dom.historyEntrySheet, dom.transcriptMoreSheet].forEach(
    initSheet,
  );
  dom.modelsOpenBtn.addEventListener("click", () => openSheet(dom.modelsSheet, dom.modelsOpenBtn));
  dom.historyMenuBtn.addEventListener("click", () =>
    openSheet(dom.historyMenuSheet, dom.historyMenuBtn),
  );
  dom.transcriptMoreBtn.addEventListener("click", () =>
    openSheet(dom.transcriptMoreSheet, dom.transcriptMoreBtn),
  );
  dom.historyMenuSheet.addEventListener("click", (event) => {
    const btn = event.target.closest("button");
    if (!btn || btn.disabled) return;
    closeSheet(dom.historyMenuSheet);
  });
  dom.transcriptMoreSheet.addEventListener("click", (event) => {
    const btn = event.target.closest("button");
    if (!btn || btn.disabled) return;
    const openedFind = btn.id === "findBtn";
    closeSheet(dom.transcriptMoreSheet);
    if (openedFind && state.findOpen) {
      setTimeout(() => {
        if (dom.findInput) dom.findInput.focus();
      }, 0);
    }
  });
  dom.historyEntrySheet.addEventListener("close", closeHistoryEntrySheet);

  dom.transcript.addEventListener("scroll", () => {
    const el = dom.transcript;
    state.followTranscript = el.scrollTop + el.clientHeight >= el.scrollHeight - 28;
  });

  dom.toastAction.addEventListener("click", () => {
    const current = toastRuntime.toastAction;
    if (!current) return;
    hideToast(false);
    if (typeof current.onAction === "function") current.onAction();
  });
  dom.themeBtn.addEventListener("click", cycleTheme);
  dom.accentBtn.addEventListener("click", openAccentDialog);
  dom.accentCloseBtn.addEventListener("click", () => dom.accentDialog.close());
  dom.accentDialog.addEventListener("click", (event) => {
    if (event.target === dom.accentDialog) dom.accentDialog.close();
  });
  dom.accentChoices.addEventListener("click", (event) => {
    const swatch = event.target.closest("[data-accent-choice]");
    if (!swatch) return;
    setAccent(swatch.dataset.accentChoice);
    dom.accentDialog.close();
  });

  dom.uiLangSelect.addEventListener("change", () => {
    setUiLanguage(dom.uiLangSelect.value);
  });

  dom.speechLangSelect.addEventListener("change", () => {
    setSpeechLanguage(dom.speechLangSelect.value);
  });

  dom.modeToggleBtn.addEventListener("click", () => {
    switchMode(state.mode === "speak" ? "upload" : "speak");
  });

  dom.recordBtn.addEventListener("click", onRecordClick);
  dom.pauseBtn.addEventListener("click", onPauseClick);

  dom.playbackBtn.addEventListener("click", togglePlayback);
  dom.playbackDownloadBtn.addEventListener("click", downloadLastRecording);
  dom.playbackAudio.addEventListener("play", renderPlayback);
  dom.playbackAudio.addEventListener("pause", () => {
    renderPlayback();
    clearPlaybackHighlight();
  });
  dom.playbackAudio.addEventListener("ended", () => {
    dom.playbackAudio.currentTime = 0;
    renderPlayback();
    clearPlaybackHighlight();
  });
  dom.playbackAudio.addEventListener("timeupdate", () => {
    const duration = dom.playbackAudio.duration;
    const ratio =
      Number.isFinite(duration) && duration > 0 ? dom.playbackAudio.currentTime / duration : 0;
    dom.playbackProgress.value = clamp(ratio, 0, 1);
    updatePlaybackHighlight();
  });
  dom.playbackAudio.addEventListener("loadedmetadata", renderPlayback);

  dom.chooseFileBtn.addEventListener("click", () => dom.fileInput.click());
  dom.fileInput.addEventListener("change", () => {
    const files = dom.fileInput.files ? Array.from(dom.fileInput.files) : [];
    dom.fileInput.value = "";
    onFilesChosen(files);
  });
  dom.fileCancelBtn.addEventListener("click", cancelFileJob);

  dom.dropzone.addEventListener("click", (event) => {
    if (event.target.closest("button")) return;
    if (dom.chooseFileBtn.disabled) return;
    dom.fileInput.click();
  });
  dom.dropzone.addEventListener("keydown", (event) => {
    if (event.target !== dom.dropzone) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!dom.chooseFileBtn.disabled) dom.fileInput.click();
    }
  });

  let dragDepth = 0;
  const isFileDrag = (event) => {
    const types = event.dataTransfer && event.dataTransfer.types;
    return types && Array.from(types).includes("Files");
  };
  window.addEventListener("dragenter", (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    dragDepth++;
    dom.dropzone.classList.add("is-dragging");
  });
  window.addEventListener("dragover", (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
  });
  window.addEventListener("dragleave", (event) => {
    if (!isFileDrag(event)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) dom.dropzone.classList.remove("is-dragging");
  });
  window.addEventListener("drop", (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    dragDepth = 0;
    dom.dropzone.classList.remove("is-dragging");
    if (state.mode !== "upload" || isBusy() || dom.fileInput.disabled) return;
    const files = event.dataTransfer.files ? Array.from(event.dataTransfer.files) : [];
    onFilesChosen(files);
  });

  dom.copyBtn.addEventListener("click", copyTranscript);
  dom.textSizeBtn.addEventListener("click", cycleTextSize);
  dom.downloadBtn.addEventListener("click", downloadTranscript);
  dom.downloadSrtBtn.addEventListener("click", downloadSubtitles);
  dom.downloadWordSrtBtn.addEventListener("click", downloadWordSubtitles);
  dom.downloadDocBtn.addEventListener("click", downloadDoc);
  dom.printBtn.addEventListener("click", printTranscript);
  dom.shareBtn.addEventListener("click", shareTranscript);
  dom.readAloudBtn.addEventListener("click", toggleSpeech);
  dom.readAloudStopBtn.addEventListener("click", stopSpeech);
  dom.readAloudSpeedBtn.addEventListener("click", cycleSpeechRate);
  dom.readAloudVoiceBtn.addEventListener("click", openVoiceDialog);
  dom.voiceCloseBtn.addEventListener("click", () => dom.voiceDialog.close());
  dom.voiceDialog.addEventListener("click", (event) => {
    if (event.target === dom.voiceDialog) dom.voiceDialog.close();
  });
  dom.voiceList.addEventListener("click", (event) => {
    const option = event.target.closest("[data-voice-key]");
    if (!option) return;
    selectSpeechVoice(option.dataset.voiceKey || null);
  });
  if (speechSupported() && typeof window.speechSynthesis.addEventListener === "function") {
    window.speechSynthesis.addEventListener("voiceschanged", () => {
      renderSpeechControls();
      if (dom.voiceDialog && dom.voiceDialog.open) renderVoiceChoices();
    });
  }
  dom.importBtn.addEventListener("click", () => {
    if (isBusy()) return;
    dom.importInput.click();
  });
  dom.importInput.addEventListener("change", () => {
    const file = dom.importInput.files && dom.importInput.files[0];
    dom.importInput.value = "";
    onImportChosen(file);
  });
  dom.importCancelBtn.addEventListener("click", () => {
    transcriptActionsRuntime.pendingImportFile = null;
    dom.importDialog.close();
  });
  dom.importConfirmBtn.addEventListener("click", () => {
    dom.importDialog.close();
    confirmImport();
  });
  dom.importDialog.addEventListener("click", (event) => {
    if (event.target === dom.importDialog) dom.importDialog.close();
  });
  dom.pasteBtn.addEventListener("click", onPasteClick);
  dom.pasteCancelBtn.addEventListener("click", () => {
    transcriptActionsRuntime.pendingPasteText = null;
    dom.pasteDialog.close();
  });
  dom.pasteConfirmBtn.addEventListener("click", () => {
    dom.pasteDialog.close();
    confirmPaste();
  });
  dom.pasteDialog.addEventListener("click", (event) => {
    if (event.target === dom.pasteDialog) {
      transcriptActionsRuntime.pendingPasteText = null;
      dom.pasteDialog.close();
    }
  });
  dom.editBtn.addEventListener("click", () => {
    if (state.editing) finishEditing(true);
    else startEditing();
  });
  dom.findBtn.addEventListener("click", toggleFind);
  dom.findInput.addEventListener("input", () => setFindQuery(dom.findInput.value));
  dom.findInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      stepFind(event.shiftKey ? -1 : 1);
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeFind();
      if (!dom.findBtn.disabled) dom.findBtn.focus();
    }
  });
  dom.findPrevBtn.addEventListener("click", () => stepFind(-1));
  dom.findNextBtn.addEventListener("click", () => stepFind(1));
  dom.findCloseBtn.addEventListener("click", () => {
    closeFind();
    if (!dom.findBtn.disabled) dom.findBtn.focus();
  });
  dom.transcript.addEventListener("paste", onTranscriptPaste);
  dom.transcript.addEventListener("keydown", onTranscriptKeydown);
  dom.transcript.addEventListener("input", () => {
    if (state.editing) updateTranscriptCount(dom.transcript.innerText);
  });
  dom.transcript.addEventListener("click", onTranscriptWordClick);

  dom.clearBtn.addEventListener("click", () => {
    if (isBusy() || !transcript.hasText()) return;
    if (dom.clearDialog && typeof dom.clearDialog.showModal === "function") {
      dom.clearDialog.showModal();
    } else if (window.confirm(t("clearDialogTitle"))) {
      clearTranscript();
    }
  });
  dom.clearCancelBtn.addEventListener("click", () => dom.clearDialog.close());
  dom.clearConfirmBtn.addEventListener("click", () => {
    dom.clearDialog.close();
    clearTranscript();
  });
  dom.clearDialog.addEventListener("click", (event) => {
    if (event.target === dom.clearDialog) dom.clearDialog.close();
  });

  dom.historyToggle.addEventListener("change", () => setHistoryEnabled(dom.historyToggle.checked));
  dom.historySearch.addEventListener("input", () => {
    state.historyQuery = dom.historySearch.value;
    renderHistory();
  });
  dom.historySearchClear.addEventListener("click", () => {
    state.historyQuery = "";
    dom.historySearch.value = "";
    renderHistory();
    dom.historySearch.focus();
  });
  dom.historyFilters.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-history-filter]");
    if (!btn) return;
    state.historyLangFilter = btn.dataset.historyFilter || null;
    renderHistory();
  });
  dom.historySortBtn.addEventListener("click", toggleHistorySort);
  dom.historySelectBtn.addEventListener("click", toggleHistorySelectMode);
  dom.historySelectAllBtn.addEventListener("click", toggleHistorySelectAll);
  dom.historyBulkDeleteBtn.addEventListener("click", bulkDeleteSelectedHistory);
  dom.historyBulkDownloadBtn.addEventListener("click", bulkDownloadSelectedHistory);
  dom.historyBulkAudioBtn.addEventListener("click", bulkRemoveAudioSelectedHistory);
  dom.autoLangToggle.addEventListener("change", () => {
    setAutoLanguageEnabled(dom.autoLangToggle.checked);
  });
  dom.autoStopSelect.addEventListener("change", () => {
    setAutoStopMinutes(Number(dom.autoStopSelect.value));
  });
  const handleHistoryAction = (action, id, opener = null) => {
    if (action === "select") toggleHistorySelection(id);
    else if (action === "audio") toggleHistoryAudio(id);
    else if (action === "more") openHistoryEntrySheet(id, opener);
    else if (action === "audio-download") downloadHistoryEntryAudio(id);
    else if (action === "audio-share") shareHistoryEntryAudio(id);
    else if (action === "audio-delete") deleteHistoryEntryAudio(id);
    else if (action === "open") {
      if (state.historySelectMode) toggleHistorySelection(id);
      else openHistoryEntry(id);
    } else if (action === "speak") toggleHistoryEntrySpeech(id);
    else if (action === "speak-stop") stopHistoryEntrySpeech(id);
    else if (action === "pin") toggleHistoryPinned(id);
    else if (action === "title") openHistoryTitleDialog(id);
    else if (action === "copy") copyHistoryEntry(id);
    else if (action === "share") shareHistoryEntry(id);
    else if (action === "download") downloadHistoryEntry(id);
    else if (action === "print") printHistoryEntry(id);
    else if (action === "delete") deleteHistoryEntry(id);
  };
  dom.historyList.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-history-action]");
    if (!btn || btn.disabled) return;
    handleHistoryAction(btn.dataset.historyAction, btn.dataset.historyId, btn);
  });
  dom.historyEntryActions.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-history-action]");
    if (!btn || btn.disabled) return;
    const action = btn.dataset.historyAction;
    const id = btn.dataset.historyId;
    closeSheet(dom.historyEntrySheet);
    handleHistoryAction(action, id, btn);
  });
  dom.historyDownloadAllBtn.addEventListener("click", downloadHistoryAll);
  dom.historyDownloadDocBtn.addEventListener("click", downloadHistoryDoc);
  dom.historyBackupBtn.addEventListener("click", backupHistory);
  dom.historyRestoreBtn.addEventListener("click", () => {
    if (isBusy()) return;
    dom.historyRestoreInput.click();
  });
  dom.historyRestoreInput.addEventListener("change", () => {
    const file = dom.historyRestoreInput.files && dom.historyRestoreInput.files[0];
    dom.historyRestoreInput.value = "";
    restoreHistoryFile(file);
  });
  dom.settingsBackupBtn.addEventListener("click", backupSettings);
  dom.settingsRestoreBtn.addEventListener("click", () => {
    if (dom.settingsRestoreBtn.disabled) return;
    dom.settingsRestoreInput.click();
  });
  dom.settingsRestoreInput.addEventListener("change", () => {
    const file = dom.settingsRestoreInput.files && dom.settingsRestoreInput.files[0];
    dom.settingsRestoreInput.value = "";
    restoreSettingsFile(file);
  });
  dom.welcomeStartBtn.addEventListener("click", dismissWelcome);
  dom.historyTitleCancelBtn.addEventListener("click", () => {
    historyActionsRuntime.pendingHistoryTitleId = null;
    dom.historyTitleDialog.close();
  });
  dom.historyTitleSaveBtn.addEventListener("click", () => {
    const id = historyActionsRuntime.pendingHistoryTitleId;
    if (!id) return;
    applyHistoryTitle(id, dom.historyTitleInput.value);
  });
  dom.historyTitleClearBtn.addEventListener("click", () => {
    const id = historyActionsRuntime.pendingHistoryTitleId;
    if (!id) return;
    applyHistoryTitle(id, "");
  });
  dom.historyTitleInput.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const id = historyActionsRuntime.pendingHistoryTitleId;
    if (!id) return;
    applyHistoryTitle(id, dom.historyTitleInput.value);
  });
  dom.historyTitleDialog.addEventListener("click", (event) => {
    if (event.target === dom.historyTitleDialog) {
      historyActionsRuntime.pendingHistoryTitleId = null;
      dom.historyTitleDialog.close();
    }
  });
  dom.historyClearAllBtn.addEventListener("click", () => {
    if (!state.historyItems.length) return;
    if (dom.historyClearDialog && typeof dom.historyClearDialog.showModal === "function") {
      dom.historyClearDialog.showModal();
    } else if (window.confirm(t("historyClearTitle"))) {
      clearAllHistory();
    }
  });
  dom.historyClearCancelBtn.addEventListener("click", () => dom.historyClearDialog.close());
  dom.historyClearConfirmBtn.addEventListener("click", () => {
    dom.historyClearDialog.close();
    clearAllHistory();
  });
  dom.historyClearDialog.addEventListener("click", (event) => {
    if (event.target === dom.historyClearDialog) dom.historyClearDialog.close();
  });

  dom.modelActionBtn.addEventListener("click", async () => {
    if (dom.modelActionBtn.disabled) return;
    try {
      await ensureModel();
    } catch {
      // ensureModel already updated the card and status message
    }
  });

  dom.modelsList.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-model-delete]");
    if (!btn || btn.disabled) return;
    openModelDeleteDialog(btn.dataset.modelDelete);
  });
  dom.modelDeleteCancelBtn.addEventListener("click", () => {
    modelsRuntime.pendingModelDelete = null;
    dom.modelDeleteDialog.close();
  });
  dom.modelDeleteConfirmBtn.addEventListener("click", () => {
    dom.modelDeleteDialog.close();
    confirmModelDelete();
  });
  dom.modelDeleteDialog.addEventListener("click", (event) => {
    if (event.target === dom.modelDeleteDialog) dom.modelDeleteDialog.close();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && (state.phase === "recording" || state.fileJob)) {
      acquireWakeLock();
    } else if (document.visibilityState === "hidden") {
      flushDraftSave();
    }
  });
  window.addEventListener("pagehide", flushDraftSave);
  window.addEventListener("afterprint", () => {
    document.body.classList.remove("printing-entry");
    if (dom.printSheet) {
      dom.printSheet.innerHTML = "";
      dom.printSheet.removeAttribute("dir");
      dom.printSheet.removeAttribute("lang");
    }
  });
  dom.draftKeepBtn.addEventListener("click", keepDraft);
  dom.draftDiscardBtn.addEventListener("click", discardDraft);

  window.addEventListener("online", () => {
    renderStatus();
    renderAll();
    refreshIdleStatus();
  });
  window.addEventListener("offline", () => {
    renderStatus();
    renderAll();
    refreshIdleStatus();
  });

  if (window.matchMedia) {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (state.theme === "system") updateThemeColor();
    };
    if (mq.addEventListener) mq.addEventListener("change", onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  if (dom.clearDialog) {
    dom.clearDialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      dom.clearDialog.close();
    });
  }
  if (dom.historyClearDialog) {
    dom.historyClearDialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      dom.historyClearDialog.close();
    });
  }
  if (dom.modelDeleteDialog) {
    dom.modelDeleteDialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      dom.modelDeleteDialog.close();
    });
  }
  if (dom.importDialog) {
    dom.importDialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      dom.importDialog.close();
    });
  }
  if (dom.historyTitleDialog) {
    dom.historyTitleDialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      historyActionsRuntime.pendingHistoryTitleId = null;
      dom.historyTitleDialog.close();
    });
  }
  if (dom.pasteDialog) {
    dom.pasteDialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      transcriptActionsRuntime.pendingPasteText = null;
      dom.pasteDialog.close();
    });
  }
  if (dom.accentDialog) {
    dom.accentDialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      dom.accentDialog.close();
    });
  }
  if (dom.voiceDialog) {
    dom.voiceDialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      dom.voiceDialog.close();
    });
  }
}
