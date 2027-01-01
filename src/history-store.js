import { state, validSpeechLang } from "./state.js";
import {
  HISTORY_KEY,
  MAX_HISTORY,
  deleteEntryAudio,
  pruneEntryAudio,
  putEntryAudio,
  readStore,
} from "./store.js";
import {
  buildWavBlob,
  downloadFile,
  downloadStamp,
  t,
  wavDurationSeconds,
} from "./utils.js";
import { emit } from "./bus.js";
import { isBusy, showToast } from "./ui.js";
import { transcript } from "./transcript.js";
import { renderHistory } from "./history-view.js";

export const pendingAudioDeletes = new Set();

export function historyStorageAvailable() {
  try {
    const key = "__kstt_history_test__";
    localStorage.setItem(key, "1");
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function loadHistoryItems() {
  const raw = readStore(HISTORY_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.items) ? parsed.items : [];
    return list
      .filter(
        (item) =>
          item &&
          typeof item.id === "string" &&
          typeof item.ts === "number" &&
          typeof item.text === "string" &&
          item.text.trim().length > 0,
      )
      .map((item) => ({
        id: item.id,
        ts: item.ts,
        lang: validSpeechLang(item.lang) || "kurmanji",
        hasAudio: item.hasAudio === true,
        audioDuration:
          typeof item.audioDuration === "number" &&
          Number.isFinite(item.audioDuration) &&
          item.audioDuration > 0
            ? item.audioDuration
            : null,
        pinned: item.pinned === true,
        title:
          typeof item.title === "string" && item.title.trim()
            ? item.title.trim().slice(0, 80)
            : undefined,
        text: item.text.trim(),
      }))
      .slice(0, MAX_HISTORY);
  } catch {
    return [];
  }
}

export function persistHistory() {
  if (!state.historyAvailable) return false;
  let items = state.historyItems.slice();
  for (;;) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(items));
      state.historyItems = items;
      const keep = new Set(state.historyItems.map((item) => item.id));
      for (const id of pendingAudioDeletes) keep.add(id);
      pruneEntryAudio(keep);
      emit("history-changed");
      return true;
    } catch {
      if (items.length > 1) items.pop();
      else return false;
    }
  }
}

export function saveEntryAudioBlob(entryId, blob) {
  if (!entryId || !blob) return;
  const seconds = Math.round(wavDurationSeconds(blob));
  putEntryAudio(entryId, blob)
    .then(() => {
      const item = state.historyItems.find((entry) => entry.id === entryId);
      if (!item) {
        deleteEntryAudio(entryId);
        return;
      }
      if (item.hasAudio === true) return;
      item.hasAudio = true;
      if (seconds > 0) item.audioDuration = seconds;
      persistHistory();
      renderHistory();
    })
    .catch(() => {});
}

export function saveEntryAudio(entryId, chunks) {
  if (!entryId || !chunks || !chunks.length) return;
  let blob;
  try {
    blob = buildWavBlob(chunks);
  } catch {
    return;
  }
  saveEntryAudioBlob(entryId, blob);
}

export function addHistoryEntry(text, lang = state.speechLang) {
  const clean = String(text || "").trim();
  if (!clean || !state.historyEnabled || !state.historyAvailable) return null;
  const normalizedLang = validSpeechLang(lang) || state.speechLang;
  const last = state.historyItems[0];
  if (last && last.text === clean && last.lang === normalizedLang) return null;
  const entry = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    ts: Date.now(),
    lang: normalizedLang,
    text: clean,
  };
  state.historyItems.unshift(entry);
  if (state.historyItems.length > MAX_HISTORY) state.historyItems.length = MAX_HISTORY;
  const saved = persistHistory();
  renderHistory();
  if (saved) showToast(t("historySaved"));
  else showToast(t("historySaveFailed"), true);
  return saved ? entry : null;
}

export function saveCompletedTranscript(baselineText = "") {
  if (!state.historyEnabled || !state.historyAvailable) return null;
  const full = transcript.toText().trim();
  if (!full) return null;
  let text = full;
  const base = String(baselineText || "").trim();
  if (base && full.startsWith(base)) {
    text = full.slice(base.length).replace(/^\s+/, "").trim();
  }
  if (text) return addHistoryEntry(text, state.speechLang);
  return null;
}

function buildHistoryBackup() {
  return JSON.stringify(
    {
      app: "deng",
      kind: "history-backup",
      version: 1,
      exportedAt: new Date().toISOString(),
      entries: state.historyItems.map((item) => ({
        id: item.id,
        ts: item.ts,
        lang: item.lang,
        text: item.text,
        ...(item.title ? { title: item.title } : {}),
        pinned: item.pinned === true,
      })),
    },
    null,
    2,
  );
}

export function backupHistory() {
  if (!state.historyAvailable || !state.historyItems.length || isBusy()) return;
  try {
    downloadFile(
      buildHistoryBackup(),
      "application/json;charset=utf-8",
      `deng-history-backup-${downloadStamp()}.json`,
    );
    showToast(t("historyBackupDone"));
  } catch {
    showToast(t("historyBackupFailed"), true);
  }
}

export async function restoreHistoryFile(file) {
  if (!file || !state.historyAvailable || isBusy()) return;
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    showToast(t("historyRestoreFailed"), true);
    return;
  }
  const rawEntries = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray(parsed.entries)
      ? parsed.entries
      : null;
  if (!rawEntries) {
    showToast(t("historyRestoreFailed"), true);
    return;
  }
  const existingIds = new Set(state.historyItems.map((item) => item.id));
  const existingEntries = new Set(
    state.historyItems.map((item) => `${item.ts}|${item.lang}|${item.text}`),
  );
  let restored = 0;
  for (const raw of rawEntries) {
    if (!raw || typeof raw !== "object") continue;
    const text = typeof raw.text === "string" ? raw.text.trim() : "";
    if (!text) continue;
    const lang = validSpeechLang(raw.lang) || "kurmanji";
    const ts = typeof raw.ts === "number" && Number.isFinite(raw.ts) ? raw.ts : Date.now();
    const id =
      typeof raw.id === "string" && raw.id
        ? raw.id
        : `${ts.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const key = `${ts}|${lang}|${text}`;
    if (existingIds.has(id) || existingEntries.has(key)) continue;
    const entry = { id, ts, lang, text };
    const title = typeof raw.title === "string" ? raw.title.trim().slice(0, 80) : "";
    if (title) entry.title = title;
    if (raw.pinned === true) entry.pinned = true;
    state.historyItems.push(entry);
    existingIds.add(id);
    existingEntries.add(key);
    restored += 1;
  }
  if (!restored) {
    showToast(t("historyRestoreNone"));
    return;
  }
  state.historyItems.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  if (state.historyItems.length > MAX_HISTORY) state.historyItems.length = MAX_HISTORY;
  const saved = persistHistory();
  renderHistory();
  if (saved) showToast(t("historyRestored", { count: restored }));
  else showToast(t("historySaveFailed"), true);
}
