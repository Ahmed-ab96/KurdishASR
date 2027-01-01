import { LANGUAGES } from "../languages.js";
import { recordSpeechLanguageUse, speechMeta, state } from "./state.js";
import {
  STORE_HISTORY_ENABLED,
  STORE_SPEECH_LANG,
  clearEntryAudio,
  deleteEntryAudio,
  getEntryAudio,
  writeStore,
} from "./store.js";
import {
  copyText,
  downloadFile,
  downloadStamp,
  escapeHtmlText,
  formatHistoryTime,
  saveBlob,
  t,
} from "./utils.js";
import { dom } from "./dom.js";
import { isBusy, renderControls, showToast } from "./ui.js";
import { acceptDraft, renderTranscript, transcript } from "./transcript.js";
import { stopHistoryEntrySpeech, stopSpeech } from "./read-aloud.js";
import { addHistoryEntry, pendingAudioDeletes, persistHistory } from "./history-store.js";
import { finishHistorySelection, historyViewRuntime, renderHistory } from "./history-view.js";
import { switchModelForLanguage } from "./settings.js";

export const historyAudioRuntime = {
  el: null,
  url: null,
  id: null,
};

export const historyActionsRuntime = {
  pendingHistoryTitleId: null,
};

export async function downloadHistoryEntry(id) {
  const item = state.historyItems.find((entry) => entry.id === id);
  if (!item) return;
  try {
    const lang = speechMeta(item.lang);
    const meta = `${formatHistoryTime(item.ts)} · ${lang.label}`;
    const heading = item.title ? `${item.title}\n${meta}` : meta;
    downloadFile(`${heading}\n${item.text}`, "text/plain;charset=utf-8", `deng-${downloadStamp()}.txt`);
    showToast(t("historyEntryDownloaded"));
  } catch {
    showToast(t("historyEntryDownloadFailed"), true);
  }
}

export async function copyHistoryEntry(id) {
  const item = state.historyItems.find((entry) => entry.id === id);
  if (!item) return;
  if (await copyText(item.text)) showToast(t("copied"));
  else showToast(t("copyFailed"), true);
}

export async function shareHistoryEntry(id) {
  const item = state.historyItems.find((entry) => entry.id === id);
  if (!item) return;
  if (navigator.share) {
    try {
      await navigator.share({ text: item.text });
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
  }
  if (await copyText(item.text)) showToast(t("copied"));
  else showToast(t("copyFailed"), true);
}

export function downloadHistoryAll() {
  if (!state.historyAvailable || !state.historyItems.length || isBusy()) return;
  try {
    const text = state.historyItems
      .map((item) => {
        const heading = `${formatHistoryTime(item.ts)} · ${speechMeta(item.lang).label}`;
        const titleLine = item.title ? `${item.title}\n` : "";
        return `${titleLine}${heading}\n${item.text}`;
      })
      .join("\n\n");
    downloadFile(
      text,
      "text/plain;charset=utf-8",
      `deng-history-${downloadStamp()}.txt`,
    );
    showToast(t("historyDownloaded"));
  } catch {
    showToast(t("historyDownloadFailed"), true);
  }
}

function buildHistoryDocHtml() {
  if (!state.historyItems.length) return "";
  const uiMeta = LANGUAGES[state.uiLang] || LANGUAGES.kurmanji;
  const sections = state.historyItems
    .map((item) => {
      const lang = speechMeta(item.lang);
      const heading = `${formatHistoryTime(item.ts)} · ${lang.label}`;
      const paragraphs = String(item.text || "")
        .split(/\n+/)
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => `<p>${escapeHtmlText(part)}</p>`)
        .join("");
      const titleHtml = item.title
        ? `<h1 class="title" dir="auto">${escapeHtmlText(item.title)}</h1>`
        : "";
      return `<div class="entry" dir="${lang.dir}" lang="${lang.htmlLang}">${titleHtml}<h2 dir="auto">${escapeHtmlText(heading)}</h2>${paragraphs}</div>`;
    })
    .join("");
  return (
    "\ufeff" +
    `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40" lang="${uiMeta.htmlLang}" dir="${uiMeta.dir}">
<head>
<meta charset="utf-8">
<meta name="ProgId" content="Word.Document">
<title>Deng</title>
<style>
body { font-family: "Segoe UI", Arial, sans-serif; font-size: 12pt; line-height: 1.6; }
p { margin: 0 0 10pt; }
.title { font-size: 14pt; font-weight: 700; margin: 0 0 4pt; }
h2 { font-size: 10pt; color: #666666; font-weight: 600; margin: 0 0 6pt; }
.entry { margin: 0 0 18pt; }
</style>
</head>
<body>
${sections}
</body>
</html>`
  );
}

export function downloadHistoryDoc() {
  if (!state.historyAvailable || !state.historyItems.length || isBusy()) return;
  try {
    const html = buildHistoryDocHtml();
    if (!html) return;
    downloadFile(html, "application/msword;charset=utf-8", `deng-history-${downloadStamp()}.doc`);
    showToast(t("historyDocDownloaded"));
  } catch {
    showToast(t("historyDocDownloadFailed"), true);
  }
}

export function stopHistoryAudio() {
  const audio = historyAudioRuntime.el;
  historyAudioRuntime.el = null;
  historyAudioRuntime.id = null;
  if (historyAudioRuntime.url) {
    URL.revokeObjectURL(historyAudioRuntime.url);
    historyAudioRuntime.url = null;
  }
  if (audio) {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }
  renderHistory();
}

export async function deleteHistoryEntryAudio(entryId) {
  const item = state.historyItems.find((entry) => entry.id === entryId);
  if (!item || item.hasAudio !== true) return;
  const previousDuration = item.audioDuration;
  if (historyAudioRuntime.id === entryId) stopHistoryAudio();
  pendingAudioDeletes.add(entryId);
  item.hasAudio = false;
  delete item.audioDuration;
  persistHistory();
  renderHistory();
  showToast(t("historyAudioDeleted"), false, {
    label: t("undo"),
    ariaLabel: t("historyUndoAudioDeleteAria"),
    duration: 6000,
    onAction: () => {
      pendingAudioDeletes.delete(entryId);
      const entry = state.historyItems.find((candidate) => candidate.id === entryId);
      if (entry) {
        entry.hasAudio = true;
        if (typeof previousDuration === "number" && Number.isFinite(previousDuration) && previousDuration > 0) {
          entry.audioDuration = previousDuration;
        }
        persistHistory();
        renderHistory();
      }
      showToast(t("historyAudioRestored"));
    },
    onExpire: () => {
      pendingAudioDeletes.delete(entryId);
      deleteEntryAudio(entryId);
    },
  });
}

export async function downloadHistoryEntryAudio(entryId) {
  const item = state.historyItems.find((entry) => entry.id === entryId);
  if (!item || item.hasAudio !== true) return;
  const blob = await getEntryAudio(entryId);
  if (!blob) {
    item.hasAudio = false;
    persistHistory();
    renderHistory();
    showToast(t("recordingSaveFailed"), true);
    return;
  }
  try {
    saveBlob(blob, `deng-${downloadStamp()}.wav`);
    showToast(t("recordingSaved"));
  } catch {
    showToast(t("recordingSaveFailed"), true);
  }
}

export async function shareHistoryEntryAudio(entryId) {
  const item = state.historyItems.find((entry) => entry.id === entryId);
  if (!item || item.hasAudio !== true) return;
  const blob = await getEntryAudio(entryId);
  if (!blob) {
    item.hasAudio = false;
    persistHistory();
    renderHistory();
    showToast(t("recordingSaveFailed"), true);
    return;
  }
  let file = null;
  try {
    file = new File([blob], `deng-${downloadStamp()}.wav`, { type: blob.type || "audio/wav" });
  } catch {
    file = null;
  }
  const canShareFiles = Boolean(
    navigator.share &&
      file &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [file] }),
  );
  if (!canShareFiles) {
    showToast(t("historyAudioShareUnavailable"));
    return;
  }
  try {
    await navigator.share({ files: [file], title: file.name });
  } catch (err) {
    if (err && err.name === "AbortError") return;
    showToast(t("historyAudioShareUnavailable"));
  }
}

export async function toggleHistoryAudio(entryId) {
  if (!entryId) return;
  if (historyAudioRuntime.el && historyAudioRuntime.id === entryId) {
    if (!historyAudioRuntime.el.paused) {
      historyAudioRuntime.el.pause();
      renderHistory();
      return;
    }
    const resume = historyAudioRuntime.el.play();
    if (resume && typeof resume.catch === "function") resume.catch(() => renderHistory());
    renderHistory();
    return;
  }
  stopHistoryAudio();
  const blob = await getEntryAudio(entryId);
  if (!blob) {
    const item = state.historyItems.find((entry) => entry.id === entryId);
    if (item && item.hasAudio === true) {
      item.hasAudio = false;
      persistHistory();
      renderHistory();
    }
    return;
  }
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  historyAudioRuntime.el = audio;
  historyAudioRuntime.url = url;
  historyAudioRuntime.id = entryId;
  audio.addEventListener("play", renderHistory);
  audio.addEventListener("pause", renderHistory);
  audio.addEventListener("ended", () => stopHistoryAudio());
  const attempt = audio.play();
  if (attempt && typeof attempt.catch === "function") {
    attempt.catch(() => stopHistoryAudio());
  }
  renderHistory();
}

export function bulkDeleteSelectedHistory() {
  if (!state.historyAvailable) return;
  const selected = new Set(historyViewRuntime.selectedIds);
  const removed = [];
  state.historyItems.forEach((item, index) => {
    if (selected.has(item.id)) removed.push({ item: { ...item }, index });
  });
  if (!removed.length) return;
  const removedIds = new Set(removed.map((entry) => entry.item.id));
  state.historyItems = state.historyItems.filter((item) => !removedIds.has(item.id));
  for (const id of removedIds) {
    stopHistoryEntrySpeech(id);
    if (historyAudioRuntime.id === id) stopHistoryAudio();
    pendingAudioDeletes.add(id);
  }
  finishHistorySelection();
  const saved = persistHistory();
  renderHistory();
  if (!saved) {
    for (const id of removedIds) {
      pendingAudioDeletes.delete(id);
      deleteEntryAudio(id);
    }
    showToast(t("historySaveFailed"), true);
    return;
  }
  const count = removed.length;
  showToast(t("historyBulkDeleted", { count }), false, {
    label: t("undo"),
    ariaLabel: t("historyUndoBulkDeleteAria"),
    duration: 6000,
    onAction: () => {
      for (const snap of removed.slice().sort((a, b) => a.index - b.index)) {
        pendingAudioDeletes.delete(snap.item.id);
        if (!state.historyItems.some((item) => item.id === snap.item.id)) {
          state.historyItems.splice(Math.min(snap.index, state.historyItems.length), 0, snap.item);
        }
      }
      persistHistory();
      renderHistory();
      showToast(t("historyBulkRestored", { count }));
    },
    onExpire: () => {
      for (const id of removedIds) {
        pendingAudioDeletes.delete(id);
        deleteEntryAudio(id);
      }
    },
  });
}

export function bulkDownloadSelectedHistory() {
  if (!state.historyAvailable) return;
  const selectedItems = state.historyItems.filter((item) => historyViewRuntime.selectedIds.has(item.id));
  if (!selectedItems.length) return;
  try {
    const text = selectedItems
      .map((item) => {
        const heading = `${formatHistoryTime(item.ts)} · ${speechMeta(item.lang).label}`;
        const titleLine = item.title ? `${item.title}\n` : "";
        return `${titleLine}${heading}\n${item.text}`;
      })
      .join("\n\n");
    downloadFile(text, "text/plain;charset=utf-8", `deng-history-${downloadStamp()}.txt`);
    finishHistorySelection();
    renderHistory();
    showToast(t("historyBulkDownloaded"));
  } catch {
    showToast(t("historyBulkDownloadFailed"), true);
  }
}

export function bulkRemoveAudioSelectedHistory() {
  if (!state.historyAvailable) return;
  const targets = state.historyItems.filter(
    (item) => historyViewRuntime.selectedIds.has(item.id) && item.hasAudio === true,
  );
  if (!targets.length) return;
  const savedAudio = targets.map((item) => ({ id: item.id, duration: item.audioDuration }));
  for (const item of targets) {
    if (historyAudioRuntime.id === item.id) stopHistoryAudio();
    pendingAudioDeletes.add(item.id);
    item.hasAudio = false;
    delete item.audioDuration;
  }
  finishHistorySelection();
  persistHistory();
  renderHistory();
  showToast(t("historyBulkAudioDeleted"), false, {
    label: t("undo"),
    ariaLabel: t("historyUndoBulkAudioAria"),
    duration: 6000,
    onAction: () => {
      let restoredAny = false;
      for (const saved of savedAudio) {
        pendingAudioDeletes.delete(saved.id);
        const entry = state.historyItems.find((candidate) => candidate.id === saved.id);
        if (!entry) continue;
        entry.hasAudio = true;
        if (
          typeof saved.duration === "number" &&
          Number.isFinite(saved.duration) &&
          saved.duration > 0
        ) {
          entry.audioDuration = saved.duration;
        }
        restoredAny = true;
      }
      if (restoredAny) {
        persistHistory();
        renderHistory();
      }
      showToast(t("historyBulkAudioRestored"));
    },
    onExpire: () => {
      for (const saved of savedAudio) {
        pendingAudioDeletes.delete(saved.id);
        deleteEntryAudio(saved.id);
      }
    },
  });
}

export function setHistoryEnabled(enabled) {
  if (!state.historyAvailable) return;
  state.historyEnabled = Boolean(enabled);
  writeStore(STORE_HISTORY_ENABLED, state.historyEnabled ? "1" : "0");
  if (state.historyEnabled && !isBusy()) {
    const text = transcript.toText().trim();
    if (text) addHistoryEntry(text, state.speechLang);
  }
  renderHistory();
}

export function applyHistoryTitle(id, value) {
  const item = state.historyItems.find((entry) => entry.id === id);
  if (!item) return;
  const title = String(value || "").trim().slice(0, 80);
  const hadTitle = Boolean(item.title);
  if (!title) {
    if (!hadTitle) {
      historyActionsRuntime.pendingHistoryTitleId = null;
      if (dom.historyTitleDialog && dom.historyTitleDialog.open) dom.historyTitleDialog.close();
      return;
    }
    delete item.title;
  } else {
    if (item.title === title) {
      historyActionsRuntime.pendingHistoryTitleId = null;
      if (dom.historyTitleDialog && dom.historyTitleDialog.open) dom.historyTitleDialog.close();
      return;
    }
    item.title = title;
  }
  const saved = persistHistory();
  historyActionsRuntime.pendingHistoryTitleId = null;
  if (dom.historyTitleDialog && dom.historyTitleDialog.open) dom.historyTitleDialog.close();
  renderHistory();
  if (!saved) {
    showToast(t("historySaveFailed"), true);
    return;
  }
  showToast(t(title ? "historyTitleSaved" : "historyTitleCleared"));
}

export function openHistoryTitleDialog(id) {
  if (!state.historyAvailable) return;
  const item = state.historyItems.find((entry) => entry.id === id);
  if (!item) return;
  historyActionsRuntime.pendingHistoryTitleId = id;
  if (dom.historyTitleDialog && typeof dom.historyTitleDialog.showModal === "function") {
    if (dom.historyTitleInput) dom.historyTitleInput.value = item.title || "";
    if (dom.historyTitleClearBtn) dom.historyTitleClearBtn.hidden = !item.title;
    dom.historyTitleDialog.showModal();
    if (dom.historyTitleInput) {
      dom.historyTitleInput.focus();
      dom.historyTitleInput.select();
    }
    return;
  }
  const value = window.prompt(t("historyTitlePrompt"), item.title || "");
  if (value === null) {
    historyActionsRuntime.pendingHistoryTitleId = null;
    return;
  }
  applyHistoryTitle(id, value);
}

export function toggleHistoryPinned(id) {
  if (!state.historyAvailable) return;
  const item = state.historyItems.find((entry) => entry.id === id);
  if (!item) return;
  const next = item.pinned !== true;
  if (next) item.pinned = true;
  else delete item.pinned;
  const saved = persistHistory();
  renderHistory();
  if (!saved) {
    showToast(t("historySaveFailed"), true);
    return;
  }
  showToast(t(next ? "historyPinned" : "historyUnpinned"));
}

export function deleteHistoryEntry(id) {
  if (!state.historyAvailable) return;
  const index = state.historyItems.findIndex((item) => item.id === id);
  if (index === -1) return;
  const snapshot = { ...state.historyItems[index] };
  state.historyItems.splice(index, 1);
  historyViewRuntime.selectedIds.delete(id);
  stopHistoryEntrySpeech(id);
  if (historyAudioRuntime.id === id) stopHistoryAudio();
  pendingAudioDeletes.add(id);
  const saved = persistHistory();
  renderHistory();
  if (!saved) {
    pendingAudioDeletes.delete(id);
    deleteEntryAudio(id);
    showToast(t("historySaveFailed"), true);
    return;
  }
  showToast(t("historyDeleted"), false, {
    label: t("undo"),
    ariaLabel: t("historyUndoDeleteAria"),
    duration: 6000,
    onAction: () => {
      pendingAudioDeletes.delete(id);
      if (!state.historyItems.some((item) => item.id === id)) {
        state.historyItems.splice(Math.min(index, state.historyItems.length), 0, snapshot);
      }
      persistHistory();
      renderHistory();
      showToast(t("historyRestoredUndo"));
    },
    onExpire: () => {
      pendingAudioDeletes.delete(id);
      deleteEntryAudio(id);
    },
  });
}

export function clearAllHistory() {
  if (!state.historyAvailable) return;
  stopHistoryAudio();
  stopSpeech();
  finishHistorySelection();
  state.historyItems = [];
  clearEntryAudio();
  const saved = persistHistory();
  renderHistory();
  if (saved) showToast(t("historyCleared"));
  else showToast(t("historySaveFailed"), true);
}

export function openHistoryEntry(id) {
  if (isBusy()) return;
  const item = state.historyItems.find((entry) => entry.id === id);
  if (!item) return;
  stopSpeech();
  acceptDraft();
  if (state.speechLang !== item.lang) {
    state.speechLang = item.lang;
    writeStore(STORE_SPEECH_LANG, state.speechLang);
    recordSpeechLanguageUse(item.lang);
  }
  transcript.loadText(item.text);
  state.followTranscript = true;
  renderControls();
  renderTranscript();
  switchModelForLanguage();
  showToast(t("historyLoaded"));
  if (dom.transcript && dom.transcript.scrollIntoView) {
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    dom.transcript.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  }
}
