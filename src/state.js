import { SPEECH_BY_KEY } from "../languages.js";
import {
  ACCENTS,
  AUTO_STOP_OPTIONS,
  SPEECH_RATES,
  STORE_ACCENT,
  STORE_AUTO_LANG,
  STORE_AUTO_STOP,
  STORE_HISTORY_ENABLED,
  STORE_HISTORY_SORT,
  STORE_RECENT_SPEECH,
  STORE_SPEECH_LANG,
  STORE_SPEECH_RATE,
  STORE_SPEECH_VOICE,
  STORE_TEXT_SIZE,
  STORE_THEME,
  STORE_UI_LANG,
  TEXT_SIZES,
  THEMES,
  readStore,
  writeStore,
} from "./store.js";

export function validUiLang(value) {
  return value === "kurmanji" ||
    value === "sorani" ||
    value === "english" ||
    value === "arabic" ||
    value === "persian"
    ? value
    : null;
}

export function validSpeechLang(value) {
  return SPEECH_BY_KEY.has(value) ? value : null;
}

export function speechMeta(key) {
  return SPEECH_BY_KEY.get(key) || SPEECH_BY_KEY.get("sorani");
}

export function loadRecentSpeechLangs() {
  const raw = readStore(STORE_RECENT_SPEECH);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const key of list) {
      if (typeof key !== "string" || !SPEECH_BY_KEY.has(key) || seen.has(key)) continue;
      seen.add(key);
      out.push(key);
    }
    return out;
  } catch {
    return [];
  }
}

export function recordSpeechLanguageUse(langKey) {
  if (!validSpeechLang(langKey)) return;
  const next = [langKey, ...state.recentSpeechLangs.filter((key) => key !== langKey)];
  state.recentSpeechLangs = next;
  writeStore(STORE_RECENT_SPEECH, JSON.stringify(next));
}

// Default language is Sorani when nothing is saved.

const savedUi = validUiLang(readStore(STORE_UI_LANG));
const savedSpeech = validSpeechLang(readStore(STORE_SPEECH_LANG));
const fallbackLang = "sorani";

export const state = {
  uiLang: savedUi || validUiLang(savedSpeech) || fallbackLang,
  speechLang: savedSpeech || savedUi || fallbackLang,
  theme: THEMES.includes(readStore(STORE_THEME)) ? readStore(STORE_THEME) : "system",
  accent: ACCENTS.includes(readStore(STORE_ACCENT)) ? readStore(STORE_ACCENT) : "red",
  mode: "speak",
  engine: "loading",
  engineError: null,
  model: "checking",
  modelProgress: 0,
  modelError: "modelFailed",
  modelCache: {},
  activeModel: null,
  modelsScanned: false,
  lidLoaded: false,
  playbackRecordingId: null,
  transcriptSize: TEXT_SIZES.includes(readStore(STORE_TEXT_SIZE))
    ? readStore(STORE_TEXT_SIZE)
    : "normal",
  recentSpeechLangs: loadRecentSpeechLangs(),
  autoLangEnabled: readStore(STORE_AUTO_LANG) !== "0",
  autoStopMinutes: AUTO_STOP_OPTIONS.includes(Number(readStore(STORE_AUTO_STOP)))
    ? Number(readStore(STORE_AUTO_STOP))
    : 0,
  speechRate: SPEECH_RATES.includes(Number(readStore(STORE_SPEECH_RATE)))
    ? Number(readStore(STORE_SPEECH_RATE))
    : 1,
  speechVoiceURI: readStore(STORE_SPEECH_VOICE) || null,
  historySort: readStore(STORE_HISTORY_SORT) === "oldest" ? "oldest" : "newest",
  historySelectMode: false,
  phase: "idle", // idle | preparing | recording | stopping
  status: { key: "statusEngineLoading", vars: null, tone: "active" },
  pendingRecord: null,
  activeRecording: null,
  fileJob: null,
  fileQueue: [],
  fileQueueTotal: 0,
  fileQueueDone: 0,
  followTranscript: true,
  historyAvailable: true,
  historyEnabled: readStore(STORE_HISTORY_ENABLED) === "1",
  historyItems: [],
  historyQuery: "",
  historyLangFilter: null,
  editing: false,
  editBaseline: "",
  findOpen: false,
  findQuery: "",
  findActive: 0,
  findTotal: 0,
};

writeStore(STORE_UI_LANG, state.uiLang);
writeStore(STORE_SPEECH_LANG, state.speechLang);
