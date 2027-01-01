import { LANGUAGES } from "../i18n.js";
import { SPEECH_LANGUAGES, SPEECH_MODELS } from "../languages.js";
import {
  speechMeta,
  state,
  recordSpeechLanguageUse,
  validSpeechLang,
  validUiLang,
} from "./state.js";
import {
  ACCENTS,
  AUTO_STOP_OPTIONS,
  SPEECH_RATES,
  STORE_ACCENT,
  STORE_AUTO_STOP,
  STORE_HISTORY_SORT,
  STORE_SPEECH_LANG,
  STORE_SPEECH_RATE,
  STORE_THEME,
  STORE_UI_LANG,
  THEMES,
  writeStore,
} from "./store.js";
import { downloadFile, downloadStamp, t } from "./utils.js";
import { dom } from "./dom.js";
import { emit } from "./bus.js";
import { applyAccent, applyTheme } from "./theme.js";
import { isBusy, renderAll, renderControls, showToast } from "./ui.js";
import { ensureModel, engineRuntime, refreshIdleStatus } from "./engine.js";
import { applyRecordingLanguage } from "./recording.js";
import { finishEditing, renderTranscript } from "./transcript.js";
import { renderHistory } from "./history-view.js";

let autoStopLangSignature = "";

export function buildAutoStopOptions() {
  if (!dom.autoStopSelect) return;
  dom.autoStopSelect.innerHTML = "";
  for (const minutes of AUTO_STOP_OPTIONS) {
    const option = document.createElement("option");
    option.value = String(minutes);
    option.textContent = minutes === 0 ? t("autoStopOff") : t("autoStopMinutes", { minutes });
    dom.autoStopSelect.appendChild(option);
  }
  autoStopLangSignature = state.uiLang;
}

export function renderAutoStop() {
  if (!dom.autoStopRow) return;
  const show = state.mode === "speak";
  dom.autoStopRow.hidden = !show;
  if (!show) return;
  if (autoStopLangSignature !== state.uiLang) buildAutoStopOptions();
  const minutes = state.autoStopMinutes;
  if (dom.autoStopSelect) {
    dom.autoStopSelect.value = String(minutes);
    dom.autoStopSelect.disabled = state.phase !== "idle" || state.engine !== "ready";
  }
  dom.autoStopRow.classList.toggle("is-off", minutes === 0);
  if (dom.autoStopValue) {
    dom.autoStopValue.textContent = minutes > 0 ? t("autoStopMinutes", { minutes }) : t("autoStopOff");
  }
}

export function setAutoStopMinutes(minutes) {
  if (!AUTO_STOP_OPTIONS.includes(minutes)) return;
  if (state.phase !== "idle") {
    renderAutoStop();
    return;
  }
  state.autoStopMinutes = minutes;
  writeStore(STORE_AUTO_STOP, String(minutes));
  renderAutoStop();
}

let speechOptionEls = null;
let speechOrderSignature = "";

export function buildSpeechOptions() {
  if (!dom.speechLangSelect) return;
  speechOptionEls = new Map();
  for (const language of SPEECH_LANGUAGES) {
    const option = document.createElement("option");
    option.value = language.key;
    option.lang = language.htmlLang;
    option.dir = language.dir;
    speechOptionEls.set(language.key, option);
  }
  arrangeSpeechOptions();
  speechOrderSignature = `${state.uiLang}|${state.recentSpeechLangs.join(",")}`;
}

function arrangeSpeechOptions() {
  if (!dom.speechLangSelect || !speechOptionEls) return;
  const select = dom.speechLangSelect;
  select.innerHTML = "";
  const recentKeys = state.recentSpeechLangs.filter((key) => speechOptionEls.has(key));
  const recentSet = new Set(recentKeys);
  if (recentKeys.length) {
    const group = document.createElement("optgroup");
    group.label = t("speechRecentGroup");
    for (const key of recentKeys) {
      const option = speechOptionEls.get(key);
      if (option) group.appendChild(option);
    }
    if (group.children.length) select.appendChild(group);
  }
  for (const language of SPEECH_LANGUAGES) {
    if (recentSet.has(language.key)) continue;
    const option = speechOptionEls.get(language.key);
    if (option) select.appendChild(option);
  }
  select.value = state.speechLang;
}

function speechOptionText(language) {
  const model = SPEECH_MODELS[language.model];
  if (state.modelCache[language.model] === true) {
    return `${language.label} · ${t("langOnDevice")}`;
  }
  const mb = Math.max(1, Math.round(model.bytes / 1e6));
  return `${language.label} · ${t("langDownload", { mb })}`;
}

export function renderUiLangPicker() {
  if (!dom.uiLangSelect) return;
  dom.uiLangSelect.value = state.uiLang;
  const meta = LANGUAGES[state.uiLang];
  if (dom.uiLangName && meta) {
    dom.uiLangName.textContent = meta.label;
    dom.uiLangName.lang = meta.htmlLang;
    dom.uiLangName.dir = meta.dir;
  }
}

export function renderSpeechOptions() {
  if (!dom.speechLangSelect || !speechOptionEls) return;
  for (const language of SPEECH_LANGUAGES) {
    const option = speechOptionEls.get(language.key);
    if (option) option.textContent = speechOptionText(language);
  }
  const signature = `${state.uiLang}|${state.recentSpeechLangs.join(",")}`;
  if (signature !== speechOrderSignature) {
    speechOrderSignature = signature;
    arrangeSpeechOptions();
  }
  dom.speechLangSelect.value = state.speechLang;
  const rec = state.activeRecording;
  const live = state.phase === "recording" && rec && !rec.switching;
  dom.speechLangSelect.disabled =
    state.engine !== "ready" ||
    state.model === "downloading" ||
    state.model === "loading" ||
    (isBusy() && !live);
  const current = speechMeta(state.speechLang);
  if (dom.speechLangName) {
    dom.speechLangName.textContent = current.label;
    dom.speechLangName.lang = current.htmlLang;
    dom.speechLangName.dir = current.dir;
  }
}

function applyStaticI18n() {
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-aria-label]").forEach((el) => {
    el.setAttribute("aria-label", t(el.dataset.i18nAriaLabel));
  });
  document.querySelectorAll("[data-i18n-title]").forEach((el) => {
    el.title = t(el.dataset.i18nTitle);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
}

export function applyLanguage(options = {}) {
  if (options.save !== false) {
    writeStore(STORE_UI_LANG, state.uiLang);
    writeStore(STORE_SPEECH_LANG, state.speechLang);
  }
  const uiMeta = LANGUAGES[state.uiLang];
  dom.html.lang = uiMeta.htmlLang;
  dom.html.dir = uiMeta.dir;
  document.title = `${t("appName")} — ${t("tagline")}`;
  applyStaticI18n();
  applyTheme(false);
  applyAccent(false);
  renderAll();
  renderTranscript();
  renderHistory();
  emit("language-changed", { uiLang: state.uiLang, speechLang: state.speechLang });
}

export function setUiLanguage(lang) {
  if (!validUiLang(lang) || state.uiLang === lang) return;
  if (state.editing) finishEditing(true);
  state.uiLang = lang;
  writeStore(STORE_UI_LANG, state.uiLang);
  applyLanguage({ save: false });
}

export function setSpeechLanguage(lang) {
  if (!validSpeechLang(lang) || state.speechLang === lang) return;
  const rec = state.activeRecording;
  const live = state.phase === "recording" && rec && !rec.switching;
  if (!live && isBusy()) return;
  if (state.model === "downloading" || state.model === "loading") return;
  if (live) {
    rec.manual = true;
    applyRecordingLanguage(rec, lang, false);
    return;
  }
  state.speechLang = lang;
  writeStore(STORE_SPEECH_LANG, state.speechLang);
  recordSpeechLanguageUse(lang);
  renderControls();
  renderTranscript();
  switchModelForLanguage();
}

export async function switchModelForLanguage() {
  const modelId = speechMeta(state.speechLang).model;
  if (state.activeModel === modelId) {
    state.model = "ready";
    renderAll();
    refreshIdleStatus();
    return;
  }
  if (engineRuntime.modelCacheScan) await engineRuntime.modelCacheScan.catch(() => {});
  if (state.modelCache[modelId] === true) {
    state.model = "cached";
    renderAll();
    refreshIdleStatus();
    return;
  }
  state.model = "missing";
  renderAll();
  if (navigator.onLine === false) {
    refreshIdleStatus();
    return;
  }
  if (state.engine !== "ready") {
    refreshIdleStatus();
    return;
  }
  try {
    await ensureModel();
  } catch {
    // ensureModel already updated the card and status message
  }
}

function settingsSnapshot() {
  return {
    uiLang: state.uiLang,
    speechLang: state.speechLang,
    theme: state.theme,
    accent: state.accent,
    autoStopMinutes: state.autoStopMinutes,
    speechRate: state.speechRate,
    historySort: state.historySort,
  };
}

export function backupSettings() {
  if (isBusy()) return;
  try {
    const payload = JSON.stringify(
      {
        app: "deng",
        kind: "settings-backup",
        version: 1,
        exportedAt: new Date().toISOString(),
        settings: settingsSnapshot(),
      },
      null,
      2,
    );
    downloadFile(payload, "application/json;charset=utf-8", `deng-settings-${downloadStamp()}.json`);
    showToast(t("settingsBackupDone"));
  } catch {
    showToast(t("settingsBackupFailed"), true);
  }
}

export async function restoreSettingsFile(file) {
  if (!file || isBusy()) return;
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    showToast(t("settingsRestoreFailed"), true);
    return;
  }
  const settings =
    parsed && typeof parsed === "object" && parsed.settings && typeof parsed.settings === "object"
      ? parsed.settings
      : null;
  if (!settings) {
    showToast(t("settingsRestoreFailed"), true);
    return;
  }
  const next = {};
  if (validUiLang(settings.uiLang)) next.uiLang = settings.uiLang;
  if (validSpeechLang(settings.speechLang)) next.speechLang = settings.speechLang;
  if (THEMES.includes(settings.theme)) next.theme = settings.theme;
  if (ACCENTS.includes(settings.accent)) next.accent = settings.accent;
  if (AUTO_STOP_OPTIONS.includes(Number(settings.autoStopMinutes))) {
    next.autoStopMinutes = Number(settings.autoStopMinutes);
  }
  if (SPEECH_RATES.includes(Number(settings.speechRate))) {
    next.speechRate = Number(settings.speechRate);
  }
  if (settings.historySort === "newest" || settings.historySort === "oldest") {
    next.historySort = settings.historySort;
  }
  if (!Object.keys(next).length) {
    showToast(t("settingsRestoreFailed"), true);
    return;
  }
  const speechChanged = next.speechLang !== undefined && next.speechLang !== state.speechLang;
  if (next.uiLang !== undefined) {
    state.uiLang = next.uiLang;
    writeStore(STORE_UI_LANG, state.uiLang);
  }
  if (next.speechLang !== undefined) {
    state.speechLang = next.speechLang;
    writeStore(STORE_SPEECH_LANG, state.speechLang);
    recordSpeechLanguageUse(state.speechLang);
  }
  if (next.theme !== undefined) {
    state.theme = next.theme;
    writeStore(STORE_THEME, state.theme);
  }
  if (next.accent !== undefined) {
    state.accent = next.accent;
    writeStore(STORE_ACCENT, state.accent);
  }
  if (next.autoStopMinutes !== undefined) {
    state.autoStopMinutes = next.autoStopMinutes;
    writeStore(STORE_AUTO_STOP, String(state.autoStopMinutes));
  }
  if (next.speechRate !== undefined) {
    state.speechRate = next.speechRate;
    writeStore(STORE_SPEECH_RATE, String(state.speechRate));
  }
  if (next.historySort !== undefined) {
    state.historySort = next.historySort;
    writeStore(STORE_HISTORY_SORT, state.historySort);
  }
  applyLanguage({ save: false });
  if (speechChanged && state.engine === "ready") switchModelForLanguage();
  showToast(t("settingsRestored"));
}
