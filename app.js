import { LANGUAGES, translate } from "./i18n.js";
import { SPEECH_BY_KEY, SPEECH_LANGUAGES, SPEECH_MODELS } from "./languages.js";
import {
  captureMicrophone,
  closeMicrophone,
  decodeAudioFile,
  microphoneAvailability,
  microphoneErrorCode,
} from "./engine/audio.js";

const STORE_THEME = "kstt-theme";
const STORE_UI_LANG = "kstt-ui-lang";
const STORE_SPEECH_LANG = "kstt-speech-lang";
const STORE_AUTO_LANG = "kstt-auto-lang";
const STORE_RECENT_SPEECH = "kstt-recent-langs";
const STORE_HISTORY_ENABLED = "kstt-history-enabled";
const STORE_TEXT_SIZE = "kstt-text-size";
const STORE_AUTO_STOP = "kstt-auto-stop";
const STORE_SPEECH_RATE = "kstt-speech-rate";
const STORE_SPEECH_VOICE = "kstt-speech-voice";
const STORE_HISTORY_SORT = "kstt-history-sort";
const STORE_ACCENT = "kstt-accent";
const STORE_WELCOME_SEEN = "kstt-welcome-seen";
const STORE_DRAFT = "kstt-draft-v1";
const HISTORY_KEY = "kstt-history-v1";
const MAX_HISTORY = 50;
const AUDIO_DB = "kstt-audio-v1";
const AUDIO_STORE = "audio";
const THEMES = ["system", "light", "dark"];
const ACCENTS = ["red", "blue", "green", "purple"];
const ACCENT_LABEL_KEYS = {
  red: "accentRed",
  blue: "accentBlue",
  green: "accentGreen",
  purple: "accentPurple",
};
const TEXT_SIZES = ["small", "normal", "large"];
const AUTO_STOP_OPTIONS = [0, 1, 5, 10, 30];
const SPEECH_RATES = [0.75, 1, 1.25, 1.5];
const TEXT_SIZE_LABEL_KEYS = {
  small: "textSizeSmall",
  normal: "textSizeNormal",
  large: "textSizeLarge",
};
const LID_MODEL_URL =
  "https://huggingface.co/TelegramMessenger/TinyASR/resolve/688bb321efd4609a4ff1378647faba0a6ce4e48e/models/tinylid.bin.gz";
const LID_MODEL_CACHE = "kstt-model-tinylid-v1";
const LID_MAX_SAMPLES = 30 * 16000;
// Seconds of audio heard before each language check, and how sure tinyasr's tinylid must be to switch.
const LID_CHECKS = [
  [2.5, 0.8],
  [6, 0.7],
  [12, 0.6],
  [20, 0.6],
];
const LID_CANDIDATES = Array.from(
  new Set(SPEECH_LANGUAGES.map((language) => language.code.split("-")[0].toLowerCase())),
).join(",");

const VENDOR_BASE = new URL("./vendor/tinyasr/", import.meta.url);
const WORKER_URL = new URL("./engine/tinyasr-worker.js", import.meta.url);

const $ = (id) => document.getElementById(id);

const dom = {
  html: document.documentElement,
  metaTheme: document.querySelector('meta[name="theme-color"]'),
  themeBtn: $("themeBtn"),
  themeIcon: $("themeIcon"),
  accentBtn: $("accentBtn"),
  accentDialog: $("accentDialog"),
  accentChoices: $("accentChoices"),
  accentCloseBtn: $("accentCloseBtn"),
  uiLangSelect: $("uiLangSelect"),
  uiLangName: $("uiLangName"),
  speechLangSelect: $("speechLangSelect"),
  speechLangName: $("speechLangName"),
  autoLangToggle: $("autoLangToggle"),
  autoStopRow: $("autoStopRow"),
  autoStopValue: $("autoStopValue"),
  autoStopSelect: $("autoStopSelect"),
  modelCard: $("modelCard"),
  modelTitle: $("modelTitle"),
  modelBadge: $("modelBadge"),
  modelDesc: $("modelDesc"),
  modelNote: $("modelNote"),
  modelProgressWrap: $("modelProgressWrap"),
  modelProgress: $("modelProgress"),
  modelProgressText: $("modelProgressText"),
  modelActionBtn: $("modelActionBtn"),
  modelsCard: $("modelsCard"),
  modelsTotal: $("modelsTotal"),
  modelsFlag: $("modelsFlag"),
  modelsList: $("modelsList"),
  modelsEmpty: $("modelsEmpty"),
  modelDeleteDialog: $("modelDeleteDialog"),
  modelDeleteBody: $("modelDeleteBody"),
  modelDeleteCancelBtn: $("modelDeleteCancelBtn"),
  modelDeleteConfirmBtn: $("modelDeleteConfirmBtn"),
  modeToggleBtn: $("modeToggleBtn"),
  modeSwitchIcon: $("modeSwitchIcon"),
  modeSwitchLabel: $("modeSwitchLabel"),
  speakPanel: $("speakPanel"),
  playback: $("playback"),
  playbackBtn: $("playbackBtn"),
  playbackIcon: $("playbackIcon"),
  playbackProgress: $("playbackProgress"),
  playbackDownloadBtn: $("playbackDownloadBtn"),
  playbackAudio: $("playbackAudio"),
  uploadPanel: $("uploadPanel"),
  waveform: $("waveform"),
  recordBtn: $("recordBtn"),
  recordIcon: $("recordIcon"),
  recordLabel: $("recordLabel"),
  pauseBtn: $("pauseBtn"),
  pauseBtnIcon: $("pauseBtnIcon"),
  pauseBtnLabel: $("pauseBtnLabel"),
  timer: $("timer"),
  speakHint: $("speakHint"),
  dropzone: $("dropzone"),
  chooseFileBtn: $("chooseFileBtn"),
  fileInput: $("fileInput"),
  fileProgress: $("fileProgress"),
  fileName: $("fileName"),
  fileCancelBtn: $("fileCancelBtn"),
  fileProgressBar: $("fileProgressBar"),
  fileProgressText: $("fileProgressText"),
  fileQueueText: $("fileQueueText"),
  statusBar: $("statusBar"),
  statusDot: $("statusDot"),
  statusText: $("statusText"),
  offlineChip: $("offlineChip"),
  transcript: $("transcript"),
  transcriptCount: $("transcriptCount"),
  findBtn: $("findBtn"),
  findBar: $("findBar"),
  findInput: $("findInput"),
  findCount: $("findCount"),
  findPrevBtn: $("findPrevBtn"),
  findNextBtn: $("findNextBtn"),
  findCloseBtn: $("findCloseBtn"),
  draftNotice: $("draftNotice"),
  draftKeepBtn: $("draftKeepBtn"),
  draftDiscardBtn: $("draftDiscardBtn"),
  copyBtn: $("copyBtn"),
  textSizeBtn: $("textSizeBtn"),
  textSizeGlyph: $("textSizeGlyph"),
  textSizeLabel: $("textSizeLabel"),
  downloadBtn: $("downloadBtn"),
  downloadSrtBtn: $("downloadSrtBtn"),
  downloadDocBtn: $("downloadDocBtn"),
  printBtn: $("printBtn"),
  shareBtn: $("shareBtn"),
  readAloudBtn: $("readAloudBtn"),
  readAloudIcon: $("readAloudIcon"),
  readAloudLabel: $("readAloudLabel"),
  readAloudStopBtn: $("readAloudStopBtn"),
  readAloudStopLabel: $("readAloudStopLabel"),
  readAloudSpeedBtn: $("readAloudSpeedBtn"),
  readAloudSpeedValue: $("readAloudSpeedValue"),
  readAloudVoiceBtn: $("readAloudVoiceBtn"),
  voiceDialog: $("voiceDialog"),
  voiceList: $("voiceList"),
  voiceCloseBtn: $("voiceCloseBtn"),
  importBtn: $("importBtn"),
  pasteBtn: $("pasteBtn"),
  pasteDialog: $("pasteDialog"),
  pasteCancelBtn: $("pasteCancelBtn"),
  pasteConfirmBtn: $("pasteConfirmBtn"),
  importInput: $("importInput"),
  importDialog: $("importDialog"),
  importCancelBtn: $("importCancelBtn"),
  importConfirmBtn: $("importConfirmBtn"),
  clearBtn: $("clearBtn"),
  editBtn: $("editBtn"),
  editIcon: $("editIcon"),
  editLabel: $("editLabel"),
  toast: $("toast"),
  toastText: $("toastText"),
  toastAction: $("toastAction"),
  printSheet: $("printSheet"),
  clearDialog: $("clearDialog"),
  clearCancelBtn: $("clearCancelBtn"),
  clearConfirmBtn: $("clearConfirmBtn"),
  historyToggle: $("historyToggle"),
  historySearch: $("historySearch"),
  historySearchWrap: $("historySearchWrap"),
  historySearchClear: $("historySearchClear"),
  historyFilters: $("historyFilters"),
  historyTools: $("historyTools"),
  historySortBtn: $("historySortBtn"),
  historySortLabel: $("historySortLabel"),
  historySelectBtn: $("historySelectBtn"),
  historySelectLabel: $("historySelectLabel"),
  historyBulk: $("historyBulk"),
  historyBulkCount: $("historyBulkCount"),
  historySelectAllBtn: $("historySelectAllBtn"),
  historyBulkDownloadBtn: $("historyBulkDownloadBtn"),
  historyBulkAudioBtn: $("historyBulkAudioBtn"),
  historyBulkDeleteBtn: $("historyBulkDeleteBtn"),
  historySummary: $("historySummary"),
  historyDownloadAllBtn: $("historyDownloadAllBtn"),
  historyDownloadDocBtn: $("historyDownloadDocBtn"),
  historyBackupBtn: $("historyBackupBtn"),
  historyRestoreBtn: $("historyRestoreBtn"),
  historyRestoreInput: $("historyRestoreInput"),
  historyClearAllBtn: $("historyClearAllBtn"),
  historyNote: $("historyNote"),
  historyList: $("historyList"),
  historyEmpty: $("historyEmpty"),
  historyClearDialog: $("historyClearDialog"),
  historyTitleDialog: $("historyTitleDialog"),
  historyTitleInput: $("historyTitleInput"),
  historyTitleClearBtn: $("historyTitleClearBtn"),
  historyTitleCancelBtn: $("historyTitleCancelBtn"),
  historyTitleSaveBtn: $("historyTitleSaveBtn"),
  historyClearCancelBtn: $("historyClearCancelBtn"),
  historyClearConfirmBtn: $("historyClearConfirmBtn"),
  attributionLink: $("attributionLink"),
  settingsBackupBtn: $("settingsBackupBtn"),
  settingsRestoreBtn: $("settingsRestoreBtn"),
  settingsRestoreInput: $("settingsRestoreInput"),
  welcomeSheet: $("welcomeSheet"),
  welcomeStartBtn: $("welcomeStartBtn"),
};

const ICONS = {
  mic: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/><path d="M8.5 21h7"/></svg>`,
  upload: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 16V4"/><path d="m8 8 4-4 4 4"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>`,
  stop: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="6.5" y="6.5" width="11" height="11" rx="2"/></svg>`,
  system: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8"/><path d="M12 16v4"/></svg>`,
  light: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`,
  dark: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>`,
  check: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>`,
  historyOpen: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 12h11"/><path d="m11 8 4 4-4 4"/><path d="M18 5v14"/></svg>`,
  historyCopy: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="8" y="8" width="11" height="12" rx="2"/><path d="M5 16V6a2 2 0 0 1 2-2h8"/></svg>`,
  historyShare: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 15V4"/><path d="m8 8 4-4 4 4"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>`,
  historyDownload: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3v12"/><path d="m8 11 4 4 4-4"/><path d="M5 20h14"/></svg>`,
  historyDelete: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/></svg>`,
  historyAudioShare: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M17 12V5"/><path d="m14.5 7.5 2.5-2.5 2.5 2.5"/></svg>`,
  pushpin: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 4h6l-1 5 3 3v2H7v-2l3-3-1-5Z"/><path d="M12 14v6"/></svg>`,
  tag: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 11V5a1 1 0 0 1 1-1h6l9 9-7 7-9-9Z"/><circle cx="8.5" cy="8.5" r="1.2"/></svg>`,
  printer: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v6H7z"/></svg>`,
  historyTextDownload: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M12 17v-6"/><path d="m9 14 3 3 3-3"/></svg>`,
  audioRemove: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="m16 9 5 5"/><path d="m21 9-5 5"/></svg>`,
  speaker: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M18.5 6.5a7.5 7.5 0 0 1 0 11"/></svg>`,
  edit: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="m13.5 6.5 3 3"/></svg>`,
  play: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5.5v13l10-6.5-10-6.5Z"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5v14"/><path d="M16 5v14"/></svg>`,
};

const THEME_LABEL_KEYS = {
  system: "themeLabelSystem",
  light: "themeLabelLight",
  dark: "themeLabelDark",
};

function readStore(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage can be unavailable in private mode
  }
}

function validUiLang(value) {
  return value === "kurmanji" ||
    value === "sorani" ||
    value === "english" ||
    value === "arabic" ||
    value === "persian"
    ? value
    : null;
}

function validSpeechLang(value) {
  return SPEECH_BY_KEY.has(value) ? value : null;
}

function speechMeta(key) {
  return SPEECH_BY_KEY.get(key) || SPEECH_BY_KEY.get("sorani");
}

function loadRecentSpeechLangs() {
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

function recordSpeechLanguageUse(langKey) {
  if (!validSpeechLang(langKey)) return;
  const next = [langKey, ...state.recentSpeechLangs.filter((key) => key !== langKey)];
  state.recentSpeechLangs = next;
  writeStore(STORE_RECENT_SPEECH, JSON.stringify(next));
}

// Default language is Sorani when nothing is saved.

const savedUi = validUiLang(readStore(STORE_UI_LANG));
const savedSpeech = validSpeechLang(readStore(STORE_SPEECH_LANG));
const fallbackLang = "sorani";

const state = {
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

let worker = null;
let pendingModel = null;
let pendingInit = null;
let initAssets = null;
let modelPromise = null;
let modelCacheScan = null;
let pendingModelDelete = null;
let pendingImportFile = null;
let pendingPasteText = null;
let pendingHistoryTitleId = null;
let lidPromise = null;
let pendingLidLoad = null;
let pendingDetect = null;
let detectSeq = 0;
let recordSeq = 0;
let playbackUrl = null;
let playbackBlob = null;
let playbackActiveWord = null;
let draftTimer = null;
let draftRestorePending = false;
let audioDbPromise = null;
const pendingAudioDeletes = new Set();
const selectedHistoryIds = new Set();
let historyVisibleIds = [];
let historyAudioEl = null;
let historyAudioUrl = null;
let historyAudioId = null;
let fileSeq = 0;
let autoStopTriggered = false;
let toastTimer = null;
let toastAction = null;
let timerInterval = null;
let timerStart = 0;
let timerBase = 0;
let lastLevelPaint = 0;
let levelCount = 0;
const levelHistory = new Array(24).fill(0);

writeStore(STORE_UI_LANG, state.uiLang);
writeStore(STORE_SPEECH_LANG, state.speechLang);

function t(key, vars) {
  return translate(state.uiLang, key, vars);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function formatClock(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

// ---------- Transcript model ----------

const SENTENCE_END = /[.!?…؟۔։।]["'»”’)\]]*$/u;

function isWord(value) {
  return value && typeof value.text === "string";
}

function isBreakWord(word) {
  return word.text === "\n" || word.text === "\n\n";
}

function endsSentence(text) {
  return SENTENCE_END.test(text.trim());
}

function paragraphLength(words) {
  let n = 0;
  for (const word of words) n += word.text.length;
  return n;
}

function paragraphSentenceCount(words) {
  let n = 0;
  for (const word of words) {
    if (!isBreakWord(word) && endsSentence(word.text)) n++;
  }
  return n;
}

function shouldBreakParagraph(words) {
  return paragraphSentenceCount(words) >= 3 || paragraphLength(words) >= 300;
}

function wordsToText(words) {
  let out = "";
  let hasWord = false;
  for (const word of words) {
    if (!isWord(word)) continue;
    if (isBreakWord(word)) {
      out += word.text;
      hasWord = false;
      continue;
    }
    if (hasWord && !word.join) out += " ";
    out += word.text;
    hasWord = true;
  }
  return out;
}

const transcript = {
  paragraphs: [[]],
  open: [],
  tail: [],

  reset() {
    this.paragraphs = [[]];
    this.open = [];
    this.tail = [];
  },

  snapshot() {
    return {
      paragraphs: this.paragraphs.map((paragraph) => paragraph.slice()),
      open: this.open.slice(),
      tail: this.tail.slice(),
    };
  },

  restore(snapshot) {
    if (!snapshot) {
      this.reset();
      return;
    }
    this.paragraphs = snapshot.paragraphs.map((paragraph) => paragraph.slice());
    this.open = snapshot.open.slice();
    this.tail = snapshot.tail.slice();
  },

  clearPartial() {
    this.open = [];
    this.tail = [];
  },

  setPartial(open, tail) {
    this.open = Array.isArray(open) ? open.slice() : [];
    this.tail = Array.isArray(tail) ? tail.slice() : [];
  },

  lastParagraph() {
    return this.paragraphs[this.paragraphs.length - 1];
  },

  newParagraph() {
    if (this.lastParagraph().length) this.paragraphs.push([]);
    this.open = [];
    this.tail = [];
  },

  addWords(paragraphs, words) {
    let current = paragraphs[paragraphs.length - 1];
    for (const word of words || []) {
      if (!isWord(word)) continue;
      if (isBreakWord(word)) {
        if (current.length) {
          paragraphs.push([]);
          current = paragraphs[paragraphs.length - 1];
        }
        continue;
      }
      current.push(word);
      if (endsSentence(word.text) && shouldBreakParagraph(current)) {
        paragraphs.push([]);
        current = paragraphs[paragraphs.length - 1];
      }
    }
  },

  commitWords(words) {
    this.addWords(this.paragraphs, words);
  },

  replaceWords(words) {
    const rebuilt = [[]];
    this.addWords(rebuilt, words);
    this.paragraphs = rebuilt;
  },

  commitPartial() {
    if (!this.open.length && !this.tail.length) return;
    const combined = [...this.open, ...this.tail];
    this.addWords(this.paragraphs, combined);
    this.open = [];
    this.tail = [];
  },

  hasCommitted() {
    return this.paragraphs.some((paragraph) => paragraph.length > 0);
  },

  hasText() {
    return this.hasCommitted() || this.open.length > 0 || this.tail.length > 0;
  },

  toText() {
    const parts = [];
    let lastNonEmpty = [];
    for (const paragraph of this.paragraphs) {
      if (paragraph.length) {
        parts.push(wordsToText(paragraph));
        lastNonEmpty = paragraph;
      }
    }
    if (this.open.length || this.tail.length) {
      const combined = [...this.open, ...this.tail];
      const lastIndex = parts.length - 1;
      if (lastIndex >= 0) {
        const firstPartial = combined[0];
        const needsSpace = lastNonEmpty.length && firstPartial && !firstPartial.join;
        parts[lastIndex] = parts[lastIndex] + (needsSpace ? " " : "") + wordsToText(combined);
      } else {
        parts.push(wordsToText(combined));
      }
    }
    return parts.filter((part) => part.trim().length > 0).join("\n\n");
  },

  loadText(text) {
    const parts = String(text || "")
      .replace(/\r\n/g, "\n")
      .split(/\n+/)
      .map((part) => part.trim())
      .filter(Boolean);
    this.paragraphs = parts.length
      ? parts.map((part) =>
          part
            .split(/\s+/)
            .filter(Boolean)
            .map((word) => ({ text: word, join: false })),
        )
      : [[]];
    this.open = [];
    this.tail = [];
  },
};

function isSeekableWord(word) {
  return Boolean(
    word &&
      state.playbackRecordingId !== null &&
      playbackUrl !== null &&
      word.recording === state.playbackRecordingId &&
      typeof word.start === "number" &&
      Number.isFinite(word.start),
  );
}

function appendCommittedWords(parent, words) {
  let first = true;
  for (const word of words || []) {
    if (!isWord(word) || isBreakWord(word)) continue;
    if (!first && !word.join) parent.appendChild(document.createTextNode(" "));
    if (isSeekableWord(word)) {
      const span = document.createElement("span");
      span.className = "word word-seek";
      span.dataset.wordStart = String(word.start);
      if (typeof word.end === "number" && Number.isFinite(word.end)) {
        span.dataset.wordEnd = String(word.end);
      }
      span.textContent = word.text;
      parent.appendChild(span);
    } else {
      parent.appendChild(document.createTextNode(word.text));
    }
    first = false;
  }
}

function appendWords(parent, words, kind, leadingSpace) {
  let first = true;
  for (const word of words || []) {
    if (!isWord(word) || isBreakWord(word)) continue;
    if ((first && leadingSpace) || (!first && !word.join)) {
      parent.appendChild(document.createTextNode(" "));
    }
    if (kind === "committed") {
      parent.appendChild(document.createTextNode(word.text));
    } else {
      const span = document.createElement("span");
      span.className = kind === "open" ? "word word-live" : "word word-tail";
      span.textContent = word.text;
      parent.appendChild(span);
    }
    first = false;
  }
}

let graphemeSegmenter;

function countGraphemes(text) {
  if (graphemeSegmenter === undefined) {
    try {
      graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    } catch {
      graphemeSegmenter = null;
    }
  }
  let count = 0;
  if (graphemeSegmenter) {
    for (const part of graphemeSegmenter.segment(text)) {
      if (part.segment === "\n" || part.segment === "\r" || part.segment === "\r\n") continue;
      count++;
    }
    return count;
  }
  for (const ch of Array.from(text)) {
    if (ch !== "\n" && ch !== "\r") count++;
  }
  return count;
}

function updateTranscriptCount(sourceText = null) {
  if (!dom.transcriptCount) return;
  const text = (sourceText === null ? transcript.toText() : String(sourceText || "")).trim();
  if (!text) {
    dom.transcriptCount.hidden = true;
    dom.transcriptCount.textContent = "";
    return;
  }
  const words = (text.match(/\S+/gu) || []).length;
  const chars = countGraphemes(text);
  dom.transcriptCount.hidden = false;
  dom.transcriptCount.textContent = `${t("countWords")}: ${words} · ${t("countChars")}: ${chars}`;
}

function saveDraftNow() {
  if (draftRestorePending) return;
  try {
    const text = transcript.toText().trim();
    if (!text) {
      localStorage.removeItem(STORE_DRAFT);
      return;
    }
    localStorage.setItem(
      STORE_DRAFT,
      JSON.stringify({ text, lang: state.speechLang, ts: Date.now() }),
    );
  } catch {
    // storage unavailable
  }
}

function scheduleDraftSave() {
  if (draftRestorePending) return;
  if (draftTimer) return;
  draftTimer = setTimeout(() => {
    draftTimer = null;
    saveDraftNow();
  }, 300);
}

function flushDraftSave() {
  if (draftTimer) {
    clearTimeout(draftTimer);
    draftTimer = null;
  }
  saveDraftNow();
}

function acceptDraft() {
  if (!draftRestorePending) return;
  draftRestorePending = false;
  if (dom.draftNotice) dom.draftNotice.hidden = true;
}

function keepDraft() {
  draftRestorePending = false;
  if (dom.draftNotice) dom.draftNotice.hidden = true;
  flushDraftSave();
}

function discardDraft() {
  draftRestorePending = false;
  if (dom.draftNotice) dom.draftNotice.hidden = true;
  transcript.reset();
  state.followTranscript = true;
  renderTranscript();
  renderAll();
  try {
    localStorage.removeItem(STORE_DRAFT);
  } catch {
    // storage unavailable
  }
}

function restoreDraft() {
  let draft = null;
  try {
    const raw = readStore(STORE_DRAFT);
    if (raw) draft = JSON.parse(raw);
  } catch {
    draft = null;
  }
  if (!draft || typeof draft.text !== "string" || !draft.text.trim()) return;
  draftRestorePending = true;
  const lang = validSpeechLang(draft.lang);
  if (lang) {
    state.speechLang = lang;
    writeStore(STORE_SPEECH_LANG, lang);
    recordSpeechLanguageUse(lang);
    if (state.modelsScanned) {
      const modelId = speechMeta(lang).model;
      if (state.activeModel === modelId) state.model = "ready";
      else state.model = state.modelCache[modelId] === true ? "cached" : "missing";
    }
  }
  transcript.loadText(draft.text);
  state.followTranscript = true;
  renderTranscript();
  renderAll();
  if (dom.draftNotice) dom.draftNotice.hidden = false;
  else draftRestorePending = false;
}

function renderTranscript() {
  updateTranscriptCount();
  scheduleDraftSave();
  const el = dom.transcript;
  const meta = speechMeta(state.speechLang);
  el.dir = meta.dir;
  el.lang = meta.htmlLang;
  el.contentEditable = state.editing ? "true" : "false";
  el.classList.toggle("is-editing", state.editing);
  el.innerHTML = "";

  if (!transcript.hasText()) {
    const empty = document.createElement("p");
    empty.className = "transcript-empty";
    empty.textContent = t("transcriptEmpty");
    el.appendChild(empty);
    if (state.findOpen) closeFind();
    renderActions();
    return;
  }

  const allParagraphs = transcript.paragraphs;
  const visibleParagraphs = allParagraphs.filter((paragraph) => paragraph.length);
  const hasPartial = transcript.open.length > 0 || transcript.tail.length > 0;
  const currentParagraphEmpty =
    allParagraphs.length > 1 && allParagraphs[allParagraphs.length - 1].length === 0;
  const partialInNewParagraph = hasPartial && (currentParagraphEmpty || visibleParagraphs.length === 0);

  visibleParagraphs.forEach((paragraph, index) => {
    const p = document.createElement("p");
    p.className = "transcript-paragraph";
    appendCommittedWords(p, paragraph);
    const isLast = index === visibleParagraphs.length - 1;
    if (isLast && hasPartial && !partialInNewParagraph) {
      const lastWord = paragraph[paragraph.length - 1];
      const firstOpen = transcript.open[0];
      const firstTail = transcript.tail[0];
      if (transcript.open.length) {
        if (!firstOpen.join) p.appendChild(document.createTextNode(" "));
        const openSpan = document.createElement("span");
        openSpan.className = "live-text";
        appendWords(openSpan, transcript.open, "open", false);
        p.appendChild(openSpan);
        if (transcript.tail.length) {
          if (!firstTail.join) p.appendChild(document.createTextNode(" "));
          const tailSpan = document.createElement("span");
          tailSpan.className = "live-tail";
          appendWords(tailSpan, transcript.tail, "tail", false);
          p.appendChild(tailSpan);
        }
      } else if (transcript.tail.length) {
        if (lastWord && !firstTail.join) p.appendChild(document.createTextNode(" "));
        const tailSpan = document.createElement("span");
        tailSpan.className = "live-tail";
        appendWords(tailSpan, transcript.tail, "tail", false);
        p.appendChild(tailSpan);
      }
    }
    el.appendChild(p);
  });

  if (partialInNewParagraph) {
    const p = document.createElement("p");
    p.className = "transcript-paragraph";
    const openSpan = document.createElement("span");
    openSpan.className = "live-text";
    appendWords(openSpan, transcript.open, "open", false);
    const tailSpan = document.createElement("span");
    tailSpan.className = "live-tail";
    const firstTail = transcript.tail[0];
    if (transcript.open.length && transcript.tail.length && firstTail && !firstTail.join) {
      tailSpan.appendChild(document.createTextNode(" "));
    }
    appendWords(tailSpan, transcript.tail, "tail", false);
    p.append(openSpan, tailSpan);
    el.appendChild(p);
  }

  if (state.followTranscript) {
    el.scrollTop = el.scrollHeight;
  }
  if (state.findOpen) applyFindHighlights(false);
  renderEditButton();
  renderActions();
}

dom.transcript.addEventListener("scroll", () => {
  const el = dom.transcript;
  state.followTranscript = el.scrollTop + el.clientHeight >= el.scrollHeight - 28;
});

// ---------- Finding in the transcript ----------

function findHighlightApiSupported() {
  return typeof CSS !== "undefined" && CSS.highlights && typeof Highlight === "function";
}

function transcriptFindBlocks() {
  const blocks = [];
  const children = dom.transcript.children;
  for (let i = 0; i < children.length; i++) {
    const el = children[i];
    if (el.tagName !== "P" || !el.classList.contains("transcript-paragraph")) continue;
    const nodes = [];
    let text = "";
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      if (node.nodeValue) {
        nodes.push(node);
        text += node.nodeValue;
      }
      node = walker.nextNode();
    }
    if (text) blocks.push({ el, nodes, text });
  }
  return blocks;
}

function collectFindMatches(blocks) {
  const needle = state.findQuery.toLocaleLowerCase();
  const matches = [];
  if (!needle) return matches;
  blocks.forEach((block, blockIndex) => {
    const haystack = block.text.toLocaleLowerCase();
    let from = 0;
    while (from <= haystack.length - needle.length) {
      const index = haystack.indexOf(needle, from);
      if (index === -1) break;
      matches.push({ blockIndex, start: index, end: index + needle.length });
      from = index + needle.length;
    }
  });
  return matches;
}

function rangeForFindMatch(match, blocks) {
  const block = blocks[match.blockIndex];
  if (!block) return null;
  const range = document.createRange();
  let position = 0;
  let started = false;
  for (const node of block.nodes) {
    const length = node.nodeValue ? node.nodeValue.length : 0;
    const next = position + length;
    if (!started && match.start >= position && match.start < next) {
      range.setStart(node, match.start - position);
      started = true;
    }
    if (started && match.end <= next) {
      range.setEnd(node, Math.max(0, Math.min(length, match.end - position)));
      return range;
    }
    position = next;
  }
  return null;
}

function clearFindHighlights() {
  if (typeof CSS !== "undefined" && CSS.highlights) {
    CSS.highlights.delete("find-match");
    CSS.highlights.delete("find-active");
  }
  const marks = dom.transcript.querySelectorAll("mark.find-match");
  if (!marks.length) return;
  const parents = new Set();
  marks.forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    parents.add(parent);
  });
  parents.forEach((parent) => {
    if (parent.normalize) parent.normalize();
  });
}

function markFindMatchesFallback(blocks, matches, activeIndex) {
  for (let i = matches.length - 1; i >= 0; i--) {
    const match = matches[i];
    const block = blocks[match.blockIndex];
    if (!block) continue;
    const fragments = [];
    let position = 0;
    for (const node of block.nodes) {
      const length = node.nodeValue ? node.nodeValue.length : 0;
      const start = Math.max(match.start, position);
      const end = Math.min(match.end, position + length);
      if (start < end) fragments.push({ node, start: start - position, end: end - position });
      position += length;
    }
    for (let j = fragments.length - 1; j >= 0; j--) {
      const fragment = fragments[j];
      let node = fragment.node;
      if (!node || !node.nodeValue) continue;
      if (fragment.end < node.nodeValue.length) node.splitText(fragment.end);
      if (fragment.start > 0) node = node.splitText(fragment.start);
      if (!node.nodeValue) continue;
      const mark = document.createElement("mark");
      mark.className = i === activeIndex ? "find-match is-active" : "find-match";
      mark.dataset.findIndex = String(i);
      node.parentNode.insertBefore(mark, node);
      mark.appendChild(node);
    }
  }
}

function updateFindControls() {
  const hasQuery = state.findQuery.length > 0;
  let text = "";
  if (hasQuery) {
    text = state.findTotal
      ? t("findCount", { current: state.findActive + 1, total: state.findTotal })
      : t("findNoMatches");
  }
  if (dom.findCount) dom.findCount.textContent = text;
  const hasMatches = state.findTotal > 0;
  if (dom.findPrevBtn) dom.findPrevBtn.disabled = !hasMatches;
  if (dom.findNextBtn) dom.findNextBtn.disabled = !hasMatches;
}

function scrollTranscriptIntoView(element) {
  if (!element || typeof element.getBoundingClientRect !== "function") return;
  const container = dom.transcript;
  const rect = element.getBoundingClientRect();
  const box = container.getBoundingClientRect();
  if (rect.top < box.top + 8 || rect.bottom > box.bottom - 8) {
    container.scrollTop += rect.top - box.top - box.height / 2 + rect.height / 2;
  }
}

function applyFindHighlights(scrollActive) {
  clearFindHighlights();
  if (!state.findOpen || !state.findQuery) {
    state.findTotal = 0;
    state.findActive = 0;
    updateFindControls();
    return;
  }
  const blocks = transcriptFindBlocks();
  const matches = collectFindMatches(blocks);
  state.findTotal = matches.length;
  if (!matches.length) {
    state.findActive = 0;
    updateFindControls();
    return;
  }
  if (state.findActive >= matches.length) state.findActive = 0;
  if (state.findActive < 0) state.findActive = matches.length - 1;

  if (findHighlightApiSupported()) {
    const all = new Highlight();
    const active = new Highlight();
    let activeRange = null;
    matches.forEach((match, index) => {
      const range = rangeForFindMatch(match, blocks);
      if (!range) return;
      if (index === state.findActive) {
        active.add(range);
        activeRange = range;
      } else {
        all.add(range);
      }
    });
    CSS.highlights.set("find-match", all);
    CSS.highlights.set("find-active", active);
    updateFindControls();
    if (scrollActive) {
      const block = blocks[matches[state.findActive].blockIndex];
      scrollTranscriptIntoView(activeRange || (block && block.el));
    }
    return;
  }

  markFindMatchesFallback(blocks, matches, state.findActive);
  updateFindControls();
  if (scrollActive) {
    const activeMark = dom.transcript.querySelector("mark.find-match.is-active");
    scrollTranscriptIntoView(activeMark);
  }
}

function openFind() {
  if (state.editing || !transcript.hasText()) return;
  state.findOpen = true;
  state.findActive = 0;
  if (dom.findBar) dom.findBar.hidden = false;
  if (dom.findBtn) dom.findBtn.setAttribute("aria-pressed", "true");
  applyFindHighlights(false);
  if (dom.findInput) {
    dom.findInput.value = state.findQuery;
    dom.findInput.focus();
  }
}

function closeFind() {
  state.findOpen = false;
  state.findQuery = "";
  state.findActive = 0;
  state.findTotal = 0;
  if (dom.findBar) dom.findBar.hidden = true;
  if (dom.findInput) dom.findInput.value = "";
  if (dom.findBtn) dom.findBtn.setAttribute("aria-pressed", "false");
  clearFindHighlights();
  updateFindControls();
}

function toggleFind() {
  if (state.findOpen) closeFind();
  else openFind();
}

function setFindQuery(value) {
  state.findQuery = value;
  state.findActive = 0;
  applyFindHighlights(true);
}

function stepFind(delta) {
  if (!state.findTotal) return;
  state.findActive = (state.findActive + delta + state.findTotal) % state.findTotal;
  applyFindHighlights(true);
}

// ---------- Theme and language ----------

function currentThemeLabel() {
  return t(THEME_LABEL_KEYS[state.theme]);
}

function resolvedTheme() {
  if (state.theme === "system") {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return state.theme;
}

function updateThemeColor() {
  if (dom.metaTheme) {
    dom.metaTheme.setAttribute("content", resolvedTheme() === "dark" ? "#12100D" : "#F7F3EC");
  }
}

function currentAccentLabel() {
  return t(ACCENT_LABEL_KEYS[state.accent] || ACCENT_LABEL_KEYS.red);
}

function renderAccentChoices() {
  if (!dom.accentChoices) return;
  dom.accentChoices.innerHTML = "";
  for (const accent of ACCENTS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "accent-swatch";
    button.dataset.accentChoice = accent;
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", String(state.accent === accent));
    const label = t(ACCENT_LABEL_KEYS[accent]);
    button.setAttribute("aria-label", label);
    button.title = label;
    if (state.accent === accent) button.innerHTML = ICONS.check;
    dom.accentChoices.appendChild(button);
  }
}

function applyAccent(announce) {
  dom.html.dataset.accent = state.accent;
  const label = currentAccentLabel();
  if (dom.accentBtn) {
    const aria = t("accentAria", { accent: label });
    dom.accentBtn.setAttribute("aria-label", aria);
    dom.accentBtn.title = aria;
  }
  renderAccentChoices();
  if (announce) showToast(t("accentChanged", { accent: label }));
}

function setAccent(accent) {
  if (!ACCENTS.includes(accent) || state.accent === accent) return;
  state.accent = accent;
  writeStore(STORE_ACCENT, accent);
  applyAccent(true);
}

function openAccentDialog() {
  renderAccentChoices();
  if (dom.accentDialog && typeof dom.accentDialog.showModal === "function") {
    dom.accentDialog.showModal();
  }
}

function applyTheme(announce) {
  dom.html.dataset.theme = state.theme;
  dom.html.style.colorScheme = state.theme === "system" ? "light dark" : state.theme;
  updateThemeColor();
  const label = currentThemeLabel();
  dom.themeIcon.innerHTML = ICONS[state.theme];
  dom.themeBtn.setAttribute("aria-label", t("themeAria", { mode: label }));
  dom.themeBtn.title = t("themeAria", { mode: label });
  if (announce) showToast(t("themeChanged", { mode: label }));
}

function cycleTheme() {
  const index = THEMES.indexOf(state.theme);
  state.theme = THEMES[(index + 1) % THEMES.length];
  writeStore(STORE_THEME, state.theme);
  applyTheme(true);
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

function applyLanguage(options = {}) {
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
}

function setUiLanguage(lang) {
  if (!validUiLang(lang) || state.uiLang === lang) return;
  if (state.editing) finishEditing(true);
  state.uiLang = lang;
  writeStore(STORE_UI_LANG, state.uiLang);
  applyLanguage({ save: false });
}

function setSpeechLanguage(lang) {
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

async function switchModelForLanguage() {
  const modelId = speechMeta(state.speechLang).model;
  if (state.activeModel === modelId) {
    state.model = "ready";
    renderAll();
    refreshIdleStatus();
    return;
  }
  if (modelCacheScan) await modelCacheScan.catch(() => {});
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

// ---------- Toast / status ----------

function hideToast(runExpire = true) {
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
  dom.toast.classList.remove("show", "has-action");
  if (dom.toastAction) dom.toastAction.hidden = true;
  const current = toastAction;
  toastAction = null;
  if (runExpire && current && typeof current.onExpire === "function") {
    try {
      current.onExpire();
    } catch {
      // nothing else to do
    }
  }
}

function showToast(message, isError = false, action = null) {
  if (toastAction) hideToast(true);
  if (dom.toastText) dom.toastText.textContent = message;
  else dom.toast.textContent = message;
  dom.toast.dataset.tone = isError ? "error" : "success";
  dom.toast.classList.add("show");
  if (action && dom.toastAction) {
    dom.toastAction.hidden = false;
    dom.toastAction.textContent = action.label;
    dom.toastAction.setAttribute("aria-label", action.ariaLabel || action.label);
    dom.toast.classList.add("has-action");
    toastAction = action;
  } else {
    if (dom.toastAction) dom.toastAction.hidden = true;
    dom.toast.classList.remove("has-action");
    toastAction = null;
  }
  clearTimeout(toastTimer);
  const duration = action && action.duration ? action.duration : 2400;
  toastTimer = setTimeout(() => hideToast(true), duration);
}

function setStatus(key, vars = null, tone = "neutral") {
  state.status = { key, vars, tone };
  renderStatus();
}

function renderStatus() {
  dom.statusText.textContent = t(state.status.key, state.status.vars);
  dom.statusBar.dataset.tone = state.status.tone;
  dom.offlineChip.hidden = navigator.onLine !== false;
  dom.offlineChip.textContent = t("offlineBadge");
}

// ---------- Background notifications ----------

let notificationPermissionRequested = false;

function notificationsSupported() {
  return typeof Notification === "function";
}

function ensureNotificationPermission() {
  if (!notificationsSupported()) return;
  if (Notification.permission !== "default") return;
  if (notificationPermissionRequested) return;
  notificationPermissionRequested = true;
  try {
    const result = Notification.requestPermission();
    if (result && typeof result.catch === "function") result.catch(() => {});
  } catch {
    // asking for permission is optional
  }
}

function showTranscriptionNotification(kind) {
  if (document.visibilityState === "visible") return;
  if (!notificationsSupported() || Notification.permission !== "granted") return;
  const title = t(kind === "error" ? "notifyFailedTitle" : "notifyReadyTitle");
  const body = t(kind === "error" ? "notifyFailedBody" : "notifyReadyBody");
  const options = { body, tag: "deng-transcription", icon: "./apple-touch-icon.png" };
  try {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      try {
        window.focus();
        notification.close();
      } catch {
        // nothing else to do
      }
    };
    return;
  } catch {
    // some browsers only allow notifications through the service worker
  }
  try {
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
      navigator.serviceWorker
        .getRegistration()
        .then((registration) => {
          if (registration && typeof registration.showNotification === "function") {
            registration.showNotification(title, options);
          }
        })
        .catch(() => {});
    }
  } catch {
    // notifications are optional
  }
}

// ---------- Actions and controls ----------

function isBusy() {
  return state.phase !== "idle" || state.fileJob !== null || state.editing;
}

function renderActions() {
  const blocked = isBusy();
  const hasText = transcript.hasText();
  dom.copyBtn.disabled = blocked || !hasText;
  dom.downloadBtn.disabled = blocked || !hasText;
  dom.downloadSrtBtn.disabled = blocked || !hasText;
  dom.downloadDocBtn.disabled = blocked || !hasText;
  dom.printBtn.hidden = typeof window.print !== "function";
  dom.printBtn.disabled = blocked || !hasText;
  dom.shareBtn.disabled = blocked || !hasText;
  dom.clearBtn.disabled = blocked || !hasText;
  dom.copyBtn.setAttribute("aria-label", t("copyAria"));
  dom.downloadBtn.setAttribute("aria-label", t("downloadAria"));
  dom.downloadSrtBtn.setAttribute("aria-label", t("downloadSrtAria"));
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
  renderSpeechControls(blocked, hasText);
  updateHistoryDownloadButton();
  renderEditButton();
}

function updateHistoryDownloadButton() {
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

function renderMode() {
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

let autoStopLangSignature = "";

function buildAutoStopOptions() {
  if (!dom.autoStopSelect) return;
  dom.autoStopSelect.innerHTML = "";
  for (const minutes of AUTO_STOP_OPTIONS) {
    const option = document.createElement("option");
    option.value = String(minutes);
    option.textContent = minutes === 0 ? t("autoStopOff") : t("autoStopMinutes", { minutes });
    dom.autoStopSelect.appendChild(option);
  }
  dom.autoStopLangSignature = state.uiLang;
}

function renderAutoStop() {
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

function setAutoStopMinutes(minutes) {
  if (!AUTO_STOP_OPTIONS.includes(minutes)) return;
  if (state.phase !== "idle") {
    renderAutoStop();
    return;
  }
  state.autoStopMinutes = minutes;
  writeStore(STORE_AUTO_STOP, String(minutes));
  renderAutoStop();
}

function renderPlayback() {
  if (!dom.playback) return;
  const audio = dom.playbackAudio;
  const playing = audio && !audio.paused && !audio.ended && playbackUrl !== null;
  dom.playback.hidden = !playbackUrl || state.mode !== "speak";
  if (!playbackUrl) return;
  dom.playbackIcon.innerHTML = playing ? ICONS.pause : ICONS.play;
  const label = t(playing ? "playbackPauseAria" : "playbackPlayAria");
  dom.playbackBtn.setAttribute("aria-label", label);
  dom.playbackBtn.title = label;
  dom.playbackBtn.setAttribute("aria-pressed", String(playing));
  dom.playbackProgress.setAttribute("aria-label", t("playbackProgressAria"));
  const downloadLabel = t("recordingDownloadAria");
  dom.playbackDownloadBtn.setAttribute("aria-label", downloadLabel);
  dom.playbackDownloadBtn.title = downloadLabel;
  dom.playbackDownloadBtn.disabled = !playbackUrl || isBusy();
  const duration = audio ? audio.duration : NaN;
  const ratio = Number.isFinite(duration) && duration > 0 ? audio.currentTime / duration : 0;
  dom.playbackProgress.value = clamp(ratio, 0, 1);
}

function buildWavBlob(chunks) {
  const frames = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const buffer = new ArrayBuffer(44 + frames * 2);
  const view = new DataView(buffer);
  const writeText = (offset, text) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + frames * 2, true);
  writeText(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, frames * 2, true);
  let offset = 44;
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i++) {
      const sample = Math.max(-1, Math.min(1, chunk[i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([buffer], { type: "audio/wav" });
}

function clearPlaybackHighlight() {
  if (playbackActiveWord) {
    playbackActiveWord.classList.remove("is-playing");
    playbackActiveWord = null;
  }
}

function updatePlaybackHighlight() {
  const audio = dom.playbackAudio;
  if (!audio || audio.paused || audio.ended || playbackUrl === null) {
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
  if (active === playbackActiveWord) return;
  clearPlaybackHighlight();
  if (active) {
    active.classList.add("is-playing");
    playbackActiveWord = active;
  }
}

function seekPlaybackTo(seconds) {
  if (playbackUrl === null) return;
  const audio = dom.playbackAudio;
  try {
    audio.currentTime = seconds;
  } catch {
    return;
  }
  const attempt = audio.play();
  if (attempt && typeof attempt.catch === "function") attempt.catch(() => renderPlayback());
}

function onTranscriptWordClick(event) {
  if (state.editing || playbackUrl === null) return;
  const span = event.target.closest(".word-seek");
  if (!span || !dom.transcript.contains(span)) return;
  const start = Number(span.dataset.wordStart);
  if (!Number.isFinite(start)) return;
  seekPlaybackTo(Math.max(0, start));
}

function hidePlayback() {
  clearPlaybackHighlight();
  const hadRecording = state.playbackRecordingId !== null;
  state.playbackRecordingId = null;
  if (dom.playbackAudio) {
    dom.playbackAudio.pause();
    dom.playbackAudio.removeAttribute("src");
    dom.playbackAudio.load();
  }
  if (playbackUrl) {
    URL.revokeObjectURL(playbackUrl);
    playbackUrl = null;
  }
  playbackBlob = null;
  if (dom.playbackProgress) dom.playbackProgress.value = 0;
  renderPlayback();
  if (hadRecording) renderTranscript();
}

function setupPlayback(chunks, recordingId = null) {
  hidePlayback();
  const total = chunks ? chunks.reduce((sum, chunk) => sum + chunk.length, 0) : 0;
  if (!chunks || !total) return;
  try {
    playbackBlob = buildWavBlob(chunks);
    playbackUrl = URL.createObjectURL(playbackBlob);
    state.playbackRecordingId = recordingId;
    dom.playbackAudio.src = playbackUrl;
    dom.playbackAudio.load();
    renderPlayback();
  } catch {
    hidePlayback();
  }
}

function downloadLastRecording() {
  if (!playbackBlob || isBusy()) return;
  try {
    saveBlob(playbackBlob, `deng-${downloadStamp()}.wav`);
    showToast(t("recordingSaved"));
  } catch {
    showToast(t("recordingSaveFailed"), true);
  }
}

function togglePlayback() {
  if (!playbackUrl) return;
  const audio = dom.playbackAudio;
  if (audio.paused) {
    const attempt = audio.play();
    if (attempt && typeof attempt.catch === "function") attempt.catch(() => renderPlayback());
  } else {
    audio.pause();
  }
}

function renderRecordPanel() {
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

let speechOptionEls = null;
let speechOrderSignature = "";

function buildSpeechOptions() {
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

function renderUiLangPicker() {
  if (!dom.uiLangSelect) return;
  dom.uiLangSelect.value = state.uiLang;
  const meta = LANGUAGES[state.uiLang];
  if (dom.uiLangName && meta) {
    dom.uiLangName.textContent = meta.label;
    dom.uiLangName.lang = meta.htmlLang;
    dom.uiLangName.dir = meta.dir;
  }
}

function renderSpeechOptions() {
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

function renderControls() {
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

function renderThemeButtonOnly() {
  const label = currentThemeLabel();
  dom.themeIcon.innerHTML = ICONS[state.theme];
  dom.themeBtn.setAttribute("aria-label", t("themeAria", { mode: label }));
  dom.themeBtn.title = t("themeAria", { mode: label });
}

function renderModelCard() {
  const visible =
    state.model === "missing" || state.model === "downloading" || state.model === "error";
  dom.modelCard.hidden = !visible;
  if (!visible) return;

  dom.modelCard.dataset.state = state.model;
  dom.modelTitle.textContent = t("modelTitle");
  dom.modelBadge.hidden = true;
  dom.modelProgressWrap.hidden = true;
  dom.modelNote.hidden = true;
  dom.modelActionBtn.hidden = true;
  dom.modelActionBtn.disabled = true;
  dom.modelActionBtn.dataset.action = state.model === "error" ? "retry" : "download";

  if (state.model === "missing") {
    dom.modelDesc.textContent = t("modelDesc");
    if (navigator.onLine === false) {
      dom.modelNote.hidden = false;
      dom.modelNote.dataset.tone = "warn";
      dom.modelNote.textContent = t("modelNeedsNetwork");
    } else {
      dom.modelActionBtn.hidden = false;
      dom.modelActionBtn.disabled = state.engine !== "ready";
      dom.modelActionBtn.textContent = t("modelDownload");
    }
    return;
  }

  if (state.model === "downloading") {
    const percent = Math.round(clamp(state.modelProgress, 0, 1) * 100);
    dom.modelDesc.textContent = t("modelDesc");
    dom.modelProgressWrap.hidden = false;
    dom.modelProgress.value = clamp(state.modelProgress, 0, 1);
    dom.modelProgress.setAttribute("aria-label", t("modelProgressAria"));
    dom.modelProgressText.textContent = t("modelDownloading", { percent });
    return;
  }

  if (state.model === "error") {
    dom.modelDesc.textContent = t(state.modelError);
    dom.modelActionBtn.hidden = false;
    dom.modelActionBtn.disabled = state.engine !== "ready";
    dom.modelActionBtn.textContent = t("modelRetry");
  }
}

function formatModelSize(bytes) {
  return t("modelsSize", { mb: Math.max(1, Math.round(bytes / 1e6)) });
}

function modelLanguageNames(model) {
  return model.languages.map((language) => language.label).join(", ");
}

function renderModelsCard() {
  if (!dom.modelsCard) return;
  const visible = state.modelsScanned;
  dom.modelsCard.hidden = !visible;
  if (!visible) return;

  const downloaded = Object.values(SPEECH_MODELS).filter(
    (model) => state.modelCache[model.id] === true,
  );
  const totalBytes = downloaded.reduce((sum, model) => sum + model.bytes, 0);
  dom.modelsTotal.textContent = t("modelsUsed", { size: formatModelSize(totalBytes) });

  const currentModel = SPEECH_MODELS[speechMeta(state.speechLang).model];
  const needsDownload = state.modelCache[currentModel.id] !== true;
  dom.modelsFlag.hidden = !needsDownload;
  dom.modelsFlag.removeAttribute("data-tone");
  dom.modelsFlag.textContent = "";
  if (needsDownload) {
    dom.modelsFlag.dataset.tone = "warn";
    dom.modelsFlag.textContent = t("modelsNeedsDownload", {
      lang: speechMeta(state.speechLang).label,
      mb: Math.max(1, Math.round(currentModel.bytes / 1e6)),
    });
  }

  dom.modelsEmpty.hidden = downloaded.length > 0;
  dom.modelsList.hidden = downloaded.length === 0;
  dom.modelsList.innerHTML = "";
  if (!downloaded.length) return;

  const blocked =
    isBusy() ||
    state.engine !== "ready" ||
    state.model === "downloading" ||
    state.model === "loading";
  const fragment = document.createDocumentFragment();
  for (const model of downloaded) {
    const li = document.createElement("li");
    li.className = "models-item";

    const body = document.createElement("div");
    body.className = "models-item-body";
    const names = document.createElement("div");
    names.className = "models-item-languages";
    model.languages.forEach((language, index) => {
      if (index) names.appendChild(document.createTextNode(" · "));
      const name = document.createElement("span");
      name.textContent = language.label;
      name.lang = language.htmlLang;
      name.dir = language.dir;
      names.appendChild(name);
    });
    const meta = document.createElement("div");
    meta.className = "models-item-meta";
    const size = document.createElement("span");
    size.className = "models-item-size";
    size.textContent = formatModelSize(model.bytes);
    meta.appendChild(size);
    if (model.languages.length > 1) {
      const shared = document.createElement("span");
      shared.className = "models-item-shared";
      shared.textContent = t("modelsShared", { count: model.languages.length });
      meta.appendChild(shared);
    }
    body.append(names, meta);

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "chip-btn chip-danger";
    deleteBtn.dataset.modelDelete = model.id;
    deleteBtn.disabled = blocked;
    deleteBtn.setAttribute("aria-label", t("modelDeleteAria", { langs: modelLanguageNames(model) }));
    deleteBtn.textContent = t("modelDelete");
    li.append(body, deleteBtn);
    fragment.appendChild(li);
  }
  dom.modelsList.appendChild(fragment);
}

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

function estimateFileRemaining(job, ratio) {
  if (!job || !job.startedAt) return null;
  if (!(ratio >= 0.03) || ratio >= 1) return null;
  const elapsed = (performance.now() - job.startedAt) / 1000;
  if (!(elapsed >= 1)) return null;
  const remaining = (elapsed * (1 - ratio)) / ratio;
  if (!Number.isFinite(remaining) || remaining < 1) return null;
  return Math.round(remaining);
}

function renderFileProgress() {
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

function renderTextSize() {
  if (dom.transcript) dom.transcript.dataset.size = state.transcriptSize;
  if (!dom.textSizeBtn) return;
  const current = t(TEXT_SIZE_LABEL_KEYS[state.transcriptSize]);
  const label = t("textSizeAria", { size: current });
  dom.textSizeBtn.setAttribute("aria-label", label);
  dom.textSizeBtn.title = label;
  if (dom.textSizeGlyph) dom.textSizeGlyph.dataset.size = state.transcriptSize;
  if (dom.textSizeLabel) dom.textSizeLabel.textContent = current;
}

function cycleTextSize() {
  const index = TEXT_SIZES.indexOf(state.transcriptSize);
  state.transcriptSize = TEXT_SIZES[(index + 1) % TEXT_SIZES.length];
  writeStore(STORE_TEXT_SIZE, state.transcriptSize);
  renderTextSize();
  showToast(t("textSizeChanged", { size: t(TEXT_SIZE_LABEL_KEYS[state.transcriptSize]) }));
}

function renderAll() {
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

// ---------- Waveform and timer ----------

function buildWaveform() {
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

function resetWaveform() {
  levelHistory.fill(0);
  paintWaveform(false);
}

function pushLevel(level) {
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
  if (autoStopTriggered || state.phase !== "recording") return;
  const limit = state.autoStopMinutes * 60;
  if (!limit || elapsed < limit) return;
  autoStopTriggered = true;
  stopRecording();
}

function startTimer() {
  stopTimer();
  timerBase = 0;
  timerStart = performance.now();
  dom.timer.textContent = "00:00";
  timerInterval = setInterval(updateTimer, 250);
}

function pauseTimer() {
  if (!timerInterval) return;
  timerBase += (performance.now() - timerStart) / 1000;
  stopTimer();
  updateTimer();
}

function resumeTimer() {
  if (timerInterval) return;
  timerStart = performance.now();
  timerInterval = setInterval(updateTimer, 250);
}

function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function resetTimer() {
  stopTimer();
  timerBase = 0;
  dom.timer.textContent = "00:00";
}

let wakeLockSentinel = null;
let wakeLockWanted = false;

async function acquireWakeLock() {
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

function releaseWakeLock() {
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

// ---------- Worker ----------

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
    if (autoStopTriggered && !finishKey) {
      setStatus("autoStopReached", null, "neutral");
      showToast(t("autoStopReached"));
    }
    autoStopTriggered = false;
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

function spawnWorker() {
  return new Promise((resolve, reject) => {
    if (!initAssets) {
      reject(Object.assign(new Error("engine assets are missing"), { code: "engine" }));
      return;
    }
    try {
      worker = new Worker(WORKER_URL);
      worker.onmessage = onWorkerMessage;
      worker.onerror = onWorkerError;
      worker.onmessageerror = onWorkerError;
      pendingInit = { resolve, reject };
      const wasm = initAssets.wasm.slice(0);
      const vad = initAssets.vad.slice(0);
      const message = { type: "init", wasm, vad, para: null };
      const transfer = [wasm, vad];
      if (initAssets.para) {
        message.para = initAssets.para.slice(0);
        transfer.push(message.para);
      }
      worker.postMessage(message, transfer);
    } catch (err) {
      pendingInit = null;
      reject(Object.assign(err, { code: "engine" }));
    }
  });
}

function closeWorker() {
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
  if (worker) {
    worker.terminate();
    worker = null;
  }
}

function refreshIdleStatus() {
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

async function initEngine() {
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

// ---------- Model ----------

async function readModelCacheState() {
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

function openModelDeleteDialog(modelId) {
  const model = SPEECH_MODELS[modelId];
  if (!model || isBusy() || state.model === "downloading" || state.model === "loading") return;
  pendingModelDelete = modelId;
  dom.modelDeleteBody.textContent = t("modelDeleteBody", {
    langs: modelLanguageNames(model),
    size: formatModelSize(model.bytes),
  });
  if (dom.modelDeleteDialog && typeof dom.modelDeleteDialog.showModal === "function") {
    dom.modelDeleteDialog.showModal();
  } else if (window.confirm(`${t("modelDeleteTitle")} ${dom.modelDeleteBody.textContent}`)) {
    confirmModelDelete();
  } else {
    pendingModelDelete = null;
  }
}

function confirmModelDelete() {
  const modelId = pendingModelDelete;
  pendingModelDelete = null;
  if (modelId) deleteModel(modelId);
}

async function deleteModel(modelId) {
  const model = SPEECH_MODELS[modelId];
  if (!model) return;
  try {
    if ("caches" in window) await caches.delete(model.cache);
  } catch {
    // Cache storage can be unavailable; the file then stays on the device.
  }
  state.modelCache[modelId] = false;
  if (speechMeta(state.speechLang).model === modelId) state.model = "missing";
  if (state.activeModel === modelId) {
    closeWorker();
    state.activeModel = null;
    state.engine = "loading";
    try {
      await spawnWorker();
    } catch {
      state.engine = "error";
      state.engineError = "statusEngineFailed";
    }
  }
  renderAll();
  refreshIdleStatus();
  showToast(t("modelDeleted"));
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
    if (!worker) {
      resolve(false);
      return;
    }
    pendingLidLoad = { resolve };
    try {
      const copy = raw.slice(0);
      worker.postMessage({ type: "lid-model", buffer: copy }, [copy]);
    } catch {
      pendingLidLoad = null;
      resolve(false);
    }
  });
}

function ensureLidLoaded() {
  if (!worker || state.engine !== "ready") return Promise.resolve(false);
  if (state.lidLoaded) return Promise.resolve(true);
  if (lidPromise) return lidPromise;
  lidPromise = (async () => {
    try {
      const gz = await getLidModelBuffer();
      if (!gz) return false;
      const raw = await gunzip(gz);
      if (!worker) return false;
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

function requestDetection(pcm) {
  return new Promise((resolve) => {
    if (!worker || !state.lidLoaded) {
      resolve(null);
      return;
    }
    const id = ++detectSeq;
    pendingDetect = { id, resolve };
    try {
      worker.postMessage({ type: "detect", id, pcm, candidates: LID_CANDIDATES }, [pcm.buffer]);
    } catch {
      pendingDetect = null;
      resolve(null);
    }
  });
}

function lidAudioFromChunks(chunks) {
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

function setAutoLanguageEnabled(enabled) {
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
  if (!worker || rec.cancelled) return;
  rec.sid = ++recordSeq;
  transcript.restore(rec.beforeStartSnapshot);
  transcript.newParagraph();
  renderTranscript();
  worker.postMessage({ type: "start", lang: speechMeta(langKey).code, sid: rec.sid });
  for (const chunk of rec.chunks || []) {
    const copy = chunk.slice();
    worker.postMessage({ type: "audio", pcm: copy }, [copy.buffer]);
  }
}

async function applyRecordingLanguage(rec, langKey, auto) {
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
    if (!worker) {
      reject(Object.assign(new Error("engine is not ready"), { code: "load" }));
      return;
    }
    pendingModel = { resolve, reject };
    try {
      worker.postMessage({ type: "model", buffer }, [buffer]);
    } catch (err) {
      pendingModel = null;
      reject(Object.assign(err, { code: "load" }));
    }
  });
}

function ensureModel() {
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

// ---------- Live transcription ----------

function handleEvents(events, sid) {
  if (!Array.isArray(events)) return;
  const recording = sid === undefined ? null : sid;
  const tag = (words) => {
    for (const word of words || []) {
      if (isWord(word)) word.recording = recording;
    }
    return words;
  };
  for (const event of events) {
    if (!event || !event.type) continue;
    if (event.type === "commit") {
      transcript.commitWords(tag(event.words || []));
      transcript.clearPartial();
    } else if (event.type === "replace") {
      transcript.replaceWords(tag(event.words || []));
      transcript.clearPartial();
    } else if (event.type === "partial") {
      transcript.setPartial(tag(event.open || []), tag(event.tail || []));
    }
  }
  renderTranscript();
}

function handleLiveError(statusKey) {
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

  if (worker && !rec.switching) worker.postMessage({ type: "audio", pcm }, [pcm.buffer]);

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
        if (worker) worker.postMessage({ type: "stop" });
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

async function startRecordingFlow() {
  if (state.phase !== "idle" || state.engine !== "ready" || state.fileJob) return;
  stopSpeech();
  autoStopTriggered = false;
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

    if (!worker) throw Object.assign(new Error("engine missing"), { code: "micUnsupported" });
    pending.sid = ++recordSeq;
    pending.baselineText = transcript.toText();
    pending.beforeStartSnapshot = transcript.snapshot();
    worker.postMessage({ type: "start", lang: speechMeta(state.speechLang).code, sid: pending.sid });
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

function cancelPendingRecord() {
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

function pauseRecording() {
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

async function resumeRecording() {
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
    if (worker) worker.postMessage({ type: "stop" });
    renderAll();
  } finally {
    rec.resuming = false;
    renderAll();
  }
}

function onPauseClick() {
  if (state.phase === "recording") pauseRecording();
  else if (state.phase === "paused") resumeRecording();
}

function stopRecording() {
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
  if (worker) worker.postMessage({ type: "stop" });
  renderAll();
}

function onRecordClick() {
  if (state.phase === "recording" || state.phase === "paused") {
    stopRecording();
  } else if (state.phase === "preparing") {
    cancelPendingRecord();
  } else if (state.phase === "idle") {
    startRecordingFlow();
  }
}

// ---------- File upload transcription ----------

function resetFileQueue() {
  state.fileQueue = [];
  state.fileQueueTotal = 0;
  state.fileQueueDone = 0;
}

function finishFileJob(kind, statusKey = null) {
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
    if (!worker) throw Object.assign(new Error("engine missing"), { code: "engine" });

    worker.postMessage(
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

function cancelFileJob() {
  const job = state.fileJob;
  if (!job) return;
  state.fileQueue = [];
  if (job.phase === "transcribing") {
    job.phase = "cancelling";
    job.cancelled = true;
    if (worker) worker.postMessage({ type: "cancel", id: job.id });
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

function onFilesChosen(files) {
  if (!files || !files.length) return;
  enqueueFiles(files);
}

// ---------- Transcript editing ----------

function renderEditButton() {
  if (!dom.editBtn || !dom.editIcon || !dom.editLabel) return;
  const editing = state.editing;
  const canEdit = editing || (!isBusy() && transcript.hasText());
  dom.editBtn.disabled = !canEdit;
  dom.editBtn.classList.toggle("is-editing", editing);
  const label = t(editing ? "saveEdit" : "editText");
  const aria = t(editing ? "saveEditAria" : "editAria");
  dom.editIcon.innerHTML = editing ? ICONS.check : ICONS.edit;
  dom.editLabel.textContent = label;
  dom.editBtn.setAttribute("aria-label", aria);
  dom.editBtn.title = aria;
}

function placeCaretAtEnd(el) {
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const selection = window.getSelection();
  if (!selection) return;
  selection.removeAllRanges();
  selection.addRange(range);
}

function insertPlainText(text) {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return;
  const range = selection.getRangeAt(0);
  range.deleteContents();
  const node = document.createTextNode(text);
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

function startEditing() {
  if (state.editing || isBusy() || !transcript.hasText()) return;
  stopSpeech();
  if (state.findOpen) closeFind();
  state.editing = true;
  state.editBaseline = transcript.toText();
  renderControls();
  const el = dom.transcript;
  el.contentEditable = "true";
  el.setAttribute("role", "textbox");
  el.setAttribute("aria-multiline", "true");
  el.classList.add("is-editing");
  el.focus({ preventScroll: true });
  placeCaretAtEnd(el);
  el.scrollTop = el.scrollHeight;
}

function updateHistoryAfterEdit(beforeText, afterText) {
  if (!state.historyEnabled || !state.historyAvailable) return;
  if (!beforeText || !afterText || beforeText === afterText) return;
  const last = state.historyItems[0];
  if (!last || last.text !== beforeText || last.lang !== state.speechLang) return;
  state.historyItems[0] = { ...last, text: afterText, ts: Date.now() };
  const saved = persistHistory();
  renderHistory();
  if (!saved) showToast(t("historySaveFailed"), true);
}

function finishEditing(save = true) {
  if (!state.editing) return;
  if (save) acceptDraft();
  const el = dom.transcript;
  const before = state.editBaseline;
  let changed = false;
  if (save) {
    transcript.loadText(el.innerText);
    const after = transcript.toText();
    changed = after !== before;
    updateHistoryAfterEdit(before, after);
  }
  state.editing = false;
  state.editBaseline = "";
  el.contentEditable = "false";
  el.removeAttribute("role");
  el.removeAttribute("aria-multiline");
  el.classList.remove("is-editing");
  renderAll();
  renderTranscript();
  if (save) {
    if (changed) showToast(t("editSaved"));
    if (state.engine === "ready" && state.model === "ready" && !isBusy()) {
      setStatus("statusReady", null, "neutral");
    }
  }
}

function onTranscriptPaste(event) {
  if (!state.editing) return;
  event.preventDefault();
  const text = event.clipboardData ? event.clipboardData.getData("text/plain") : "";
  if (text) insertPlainText(text);
}

function onTranscriptKeydown(event) {
  if (!state.editing) return;
  if (event.key === "Enter") {
    event.preventDefault();
    insertPlainText("\n");
  } else if (event.key === "Escape") {
    event.preventDefault();
    finishEditing(true);
  }
}

// ---------- Transcript actions ----------

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return fallbackCopy(text);
  } catch {
    return fallbackCopy(text);
  }
}

async function copyTranscript() {
  const text = transcript.toText();
  if (!text) return;
  if (await copyText(text)) showToast(t("copied"));
  else showToast(t("copyFailed"), true);
}

async function shareTranscript() {
  const text = transcript.toText();
  if (!text) return;
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
  }
  if (await copyText(text)) showToast(t("copied"));
  else showToast(t("copyFailed"), true);
}

async function downloadHistoryEntry(id) {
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

async function copyHistoryEntry(id) {
  const item = state.historyItems.find((entry) => entry.id === id);
  if (!item) return;
  if (await copyText(item.text)) showToast(t("copied"));
  else showToast(t("copyFailed"), true);
}

async function shareHistoryEntry(id) {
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

function fallbackCopy(text) {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.top = "0";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  area.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

function downloadStamp() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
    "-",
    String(now.getHours()).padStart(2, "0"),
    String(now.getMinutes()).padStart(2, "0"),
  ].join("");
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function downloadFile(text, type, filename) {
  saveBlob(new Blob([text], { type }), filename);
}

function downloadTranscript() {
  const text = transcript.toText();
  if (!text) return;
  try {
    downloadFile(text, "text/plain;charset=utf-8", `deng-${downloadStamp()}.txt`);
  } catch {
    showToast(t("downloadFailed"), true);
  }
}

const SRT_MAX_CUE_SECONDS = 4;
const SRT_MAX_CUE_CHARS = 84;

function formatSrtTime(seconds) {
  const total = Math.max(0, Math.round(seconds * 1000));
  const ms = total % 1000;
  const s = Math.floor(total / 1000) % 60;
  const m = Math.floor(total / 60000) % 60;
  const h = Math.floor(total / 3600000);
  const pad = (value, width = 2) => String(value).padStart(width, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

function buildSubtitleCues() {
  const known = [];
  for (const paragraph of transcript.paragraphs) {
    for (const word of paragraph) {
      if (isWord(word) && !isBreakWord(word)) known.push(word);
    }
  }
  for (const word of [...transcript.open, ...transcript.tail]) {
    if (isWord(word) && !isBreakWord(word)) known.push(word);
  }
  if (!known.length) return [];

  const cues = [];
  let cue = null;
  let nextAuto = 0;
  for (const word of known) {
    const start =
      typeof word.start === "number" && Number.isFinite(word.start) ? Math.max(0, word.start) : nextAuto;
    const minDuration = Math.max(0.18, String(word.text || "").length * 0.055);
    const end =
      typeof word.end === "number" && Number.isFinite(word.end) && word.end > start
        ? word.end
        : start + minDuration;
    nextAuto = end;

    if (cue) {
      const previousWord = cue.words[cue.words.length - 1];
      const tooLong = wordsToText([...cue.words, word]).length > SRT_MAX_CUE_CHARS;
      const tooLate = start - cue.start > SRT_MAX_CUE_SECONDS;
      const sentenceEnd = endsSentence(previousWord.text || "");
      if (tooLong || tooLate || sentenceEnd) {
        cues.push(cue);
        cue = null;
      }
    }
    if (!cue) cue = { start, end, words: [word] };
    else {
      cue.words.push(word);
      cue.end = Math.max(cue.end, end);
    }
  }
  if (cue) cues.push(cue);

  let previousEnd = 0;
  for (const item of cues) {
    if (item.start < previousEnd) item.start = previousEnd;
    if (!(item.end > item.start)) item.end = item.start + 0.4;
    previousEnd = item.end;
  }
  return cues;
}

function buildSrtText(cues) {
  return cues
    .map((cue, index) => {
      const text = wordsToText(cue.words);
      return `${index + 1}\n${formatSrtTime(cue.start)} --> ${formatSrtTime(cue.end)}\n${text}\n`;
    })
    .join("\n");
}

function downloadSubtitles() {
  const cues = buildSubtitleCues();
  if (!cues.length) return;
  try {
    downloadFile(buildSrtText(cues), "application/x-subrip;charset=utf-8", `deng-${downloadStamp()}.srt`);
    showToast(t("srtSaved"));
  } catch {
    showToast(t("srtFailed"), true);
  }
}

function escapeHtmlText(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildDocHtml() {
  const meta = speechMeta(state.speechLang);
  const paragraphs = transcript
    .toText()
    .split(/\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (!paragraphs.length) return "";
  const body = paragraphs.map((part) => `<p>${escapeHtmlText(part)}</p>`).join("");
  return (
    "\ufeff" +
    `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40" lang="${meta.htmlLang}" dir="${meta.dir}">
<head>
<meta charset="utf-8">
<meta name="ProgId" content="Word.Document">
<title>Deng</title>
<style>
body { font-family: "Segoe UI", Arial, sans-serif; font-size: 12pt; line-height: 1.6; direction: ${meta.dir}; }
p { margin: 0 0 10pt; }
</style>
</head>
<body dir="${meta.dir}" lang="${meta.htmlLang}">
${body}
</body>
</html>`
  );
}

function downloadDoc() {
  const html = buildDocHtml();
  if (!html) return;
  try {
    downloadFile(html, "application/msword;charset=utf-8", `deng-${downloadStamp()}.doc`);
    showToast(t("docSaved"));
  } catch {
    showToast(t("docFailed"), true);
  }
}

function printTranscript() {
  if (isBusy() || !transcript.hasText()) return;
  if (typeof window.print !== "function") return;
  document.body.classList.remove("printing-entry");
  try {
    window.print();
  } catch {
    showToast(t("printFailed"), true);
  }
}

function printHistoryEntry(id) {
  const item = state.historyItems.find((entry) => entry.id === id);
  if (!item || typeof window.print !== "function") return;
  const sheet = dom.printSheet;
  if (!sheet) return;
  const lang = speechMeta(item.lang);
  sheet.innerHTML = "";
  sheet.dir = lang.dir;
  sheet.lang = lang.htmlLang;
  if (item.title) {
    const title = document.createElement("h1");
    title.className = "print-title";
    title.dir = "auto";
    title.textContent = item.title;
    sheet.appendChild(title);
  }
  const meta = document.createElement("p");
  meta.className = "print-meta";
  meta.dir = "auto";
  meta.textContent = `${formatHistoryTime(item.ts)} · ${lang.label}`;
  sheet.appendChild(meta);
  const parts = String(item.text || "")
    .split(/\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
  for (const part of parts) {
    const paragraph = document.createElement("p");
    paragraph.textContent = part;
    sheet.appendChild(paragraph);
  }
  document.body.classList.add("printing-entry");
  try {
    window.print();
  } catch {
    showToast(t("printFailed"), true);
  }
}

// ---------- Read aloud ----------

const SPEECH_STATE_LABELS = {
  idle: { label: "readAloud", aria: "readAloudAria" },
  speaking: { label: "readAloudPause", aria: "readAloudPauseAria" },
  paused: { label: "readAloudResume", aria: "readAloudResumeAria" },
};

let speechState = "idle";
let speechUtterance = null;

function speechSupported() {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance === "function"
  );
}

function speechVoiceTargets(meta) {
  const targets = [];
  for (const value of [meta.htmlLang, meta.code]) {
    const lower = String(value || "").toLowerCase();
    if (!lower) continue;
    if (!targets.includes(lower)) targets.push(lower);
    const base = lower.split("-")[0];
    if (base && !targets.includes(base)) targets.push(base);
  }
  return targets;
}

function voiceMatchesTargets(voice, targets) {
  const lang = String((voice && voice.lang) || "").toLowerCase().replace(/_/g, "-");
  return targets.some((target) => lang === target || lang.startsWith(`${target}-`));
}

function allSpeechVoices() {
  if (!speechSupported()) return [];
  try {
    const synth = window.speechSynthesis;
    return synth && typeof synth.getVoices === "function" ? synth.getVoices() || [] : [];
  } catch {
    return [];
  }
}

function speechVoiceKey(voice) {
  if (!voice) return "";
  return voice.voiceURI || `${voice.name || ""}|${voice.lang || ""}`;
}

function chosenSpeechVoice() {
  if (!state.speechVoiceURI) return null;
  const voices = allSpeechVoices();
  return voices.find((voice) => speechVoiceKey(voice) === state.speechVoiceURI) || null;
}

function voiceForSpeechLanguage(meta) {
  const voices = allSpeechVoices();
  if (!voices.length) return null;
  for (const target of speechVoiceTargets(meta)) {
    const match = voices.find((voice) => voiceMatchesTargets(voice, [target]));
    if (match) return match;
  }
  return null;
}

function currentSpeechVoiceLabel() {
  const chosen = chosenSpeechVoice();
  if (chosen) return String(chosen.name || chosen.voiceURI || "");
  return t("voiceAutomatic");
}

function renderSpeechControls(blocked, hasText) {
  if (!dom.readAloudBtn) return;
  const supported = speechSupported();
  const busy = typeof blocked === "boolean" ? blocked : isBusy();
  const hasContent = typeof hasText === "boolean" ? hasText : transcript.hasText();
  const transcriptSpeech =
    speechTarget && speechTarget.kind === "transcript" ? speechState : "idle";
  const keys = SPEECH_STATE_LABELS[transcriptSpeech] || SPEECH_STATE_LABELS.idle;
  dom.readAloudBtn.hidden = !supported;
  dom.readAloudBtn.disabled = !supported || busy || !hasContent;
  dom.readAloudBtn.setAttribute("aria-label", t(keys.aria));
  dom.readAloudBtn.title = t(keys.aria);
  dom.readAloudBtn.setAttribute("aria-pressed", String(transcriptSpeech === "speaking"));
  if (dom.readAloudIcon) {
    dom.readAloudIcon.innerHTML =
      transcriptSpeech === "speaking"
        ? ICONS.pause
        : transcriptSpeech === "paused"
          ? ICONS.play
          : ICONS.speaker;
  }
  if (dom.readAloudLabel) dom.readAloudLabel.textContent = t(keys.aria);
  if (dom.readAloudStopBtn) {
    const active = supported && transcriptSpeech !== "idle";
    dom.readAloudStopBtn.hidden = !active;
    dom.readAloudStopBtn.disabled = !active;
    dom.readAloudStopBtn.setAttribute("aria-label", t("readAloudStopAria"));
    dom.readAloudStopBtn.title = t("readAloudStopAria");
    if (dom.readAloudStopLabel) dom.readAloudStopLabel.textContent = t("readAloudStopAria");
  }
  if (dom.readAloudSpeedBtn) {
    dom.readAloudSpeedBtn.hidden = !supported;
    dom.readAloudSpeedBtn.disabled = !supported;
    const speed = formatSpeechRate(state.speechRate);
    const speedAria = t("readAloudSpeedAria", { speed });
    dom.readAloudSpeedBtn.setAttribute("aria-label", speedAria);
    dom.readAloudSpeedBtn.title = speedAria;
    if (dom.readAloudSpeedValue) dom.readAloudSpeedValue.textContent = speed;
  }
  if (dom.readAloudVoiceBtn) {
    const hasVoices = supported && allSpeechVoices().length > 0;
    dom.readAloudVoiceBtn.hidden = !hasVoices;
    dom.readAloudVoiceBtn.disabled = !hasVoices;
    if (hasVoices) {
      const voiceAria = t("voiceAria", { voice: currentSpeechVoiceLabel() });
      dom.readAloudVoiceBtn.setAttribute("aria-label", voiceAria);
      dom.readAloudVoiceBtn.title = voiceAria;
    }
  }
}

function formatSpeechRate(rate) {
  return `${rate}×`;
}

function cycleSpeechRate() {
  const index = SPEECH_RATES.indexOf(state.speechRate);
  state.speechRate = SPEECH_RATES[(index + 1) % SPEECH_RATES.length];
  writeStore(STORE_SPEECH_RATE, String(state.speechRate));
  renderSpeechControls();
  showToast(t("readAloudSpeedChanged", { speed: formatSpeechRate(state.speechRate) }));
}

function renderVoiceChoices() {
  if (!dom.voiceList) return;
  dom.voiceList.innerHTML = "";
  const meta = speechMeta(state.speechLang);
  const targets = speechVoiceTargets(meta);
  const seen = new Set();
  const voices = [];
  for (const voice of allSpeechVoices()) {
    const key = speechVoiceKey(voice);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    voices.push(voice);
  }
  const matching = voices.filter((voice) => voiceMatchesTargets(voice, targets));
  const matchingKeys = new Set(matching.map((voice) => speechVoiceKey(voice)));
  const others = voices
    .filter((voice) => !matchingKeys.has(speechVoiceKey(voice)))
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  const ordered = [...matching, ...others];
  const addOption = (key, name, langText, selected) => {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "voice-option";
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", String(selected));
    option.dataset.voiceKey = key;
    const nameEl = document.createElement("span");
    nameEl.className = "voice-option-name";
    nameEl.textContent = name;
    option.appendChild(nameEl);
    if (langText) {
      const langEl = document.createElement("span");
      langEl.className = "voice-option-lang";
      langEl.textContent = langText;
      option.appendChild(langEl);
    }
    if (selected) {
      const check = document.createElement("span");
      check.className = "voice-option-check";
      check.setAttribute("aria-hidden", "true");
      check.innerHTML = ICONS.check;
      option.appendChild(check);
    }
    dom.voiceList.appendChild(option);
  };
  addOption("", t("voiceAutomatic"), "", !chosenSpeechVoice());
  for (const voice of ordered) {
    const key = speechVoiceKey(voice);
    addOption(
      key,
      String(voice.name || voice.voiceURI || ""),
      String(voice.lang || ""),
      state.speechVoiceURI === key,
    );
  }
}

function openVoiceDialog() {
  if (!speechSupported() || !allSpeechVoices().length) return;
  renderVoiceChoices();
  if (dom.voiceDialog && typeof dom.voiceDialog.showModal === "function") {
    dom.voiceDialog.showModal();
  }
}

function selectSpeechVoice(key) {
  const next = key || null;
  const changed = next !== state.speechVoiceURI;
  state.speechVoiceURI = next;
  writeStore(STORE_SPEECH_VOICE, next || "");
  if (dom.voiceDialog && dom.voiceDialog.open) dom.voiceDialog.close();
  renderSpeechControls();
  if (changed) showToast(t("voiceChanged", { voice: currentSpeechVoiceLabel() }));
}

let speechTarget = null; // null | { kind: "transcript" } | { kind: "history", id }

function refreshSpeechUi(previousTarget) {
  renderSpeechControls();
  const nowHistory = Boolean(speechTarget && speechTarget.kind === "history");
  const wasHistory = Boolean(previousTarget && previousTarget.kind === "history");
  if (nowHistory || wasHistory) renderHistory();
}

function speakText(text, langKey, target) {
  if (!speechSupported()) return;
  const clean = String(text || "").trim();
  if (!clean) return;
  const previousTarget = speechTarget;
  const synth = window.speechSynthesis;
  try {
    synth.cancel();
  } catch {
    // nothing is playing
  }
  const meta = speechMeta(langKey);
  const utterance = new SpeechSynthesisUtterance(clean);
  const voice = chosenSpeechVoice() || voiceForSpeechLanguage(meta);
  if (voice) utterance.voice = voice;
  utterance.lang = meta.code || meta.htmlLang;
  utterance.rate = state.speechRate;
  utterance.onend = () => {
    if (speechUtterance !== utterance) return;
    finishSpeech();
  };
  utterance.onerror = (event) => {
    if (speechUtterance !== utterance) return;
    const code = event && event.error;
    finishSpeech();
    if (code && code !== "interrupted" && code !== "canceled") {
      showToast(t("readAloudFailed"), true);
    }
  };
  speechUtterance = utterance;
  speechState = "speaking";
  speechTarget = target;
  try {
    synth.speak(utterance);
  } catch {
    speechUtterance = null;
    speechState = "idle";
    speechTarget = null;
    showToast(t("readAloudFailed"), true);
  }
  refreshSpeechUi(previousTarget);
}

function finishSpeech() {
  const previousTarget = speechTarget;
  speechUtterance = null;
  speechState = "idle";
  speechTarget = null;
  refreshSpeechUi(previousTarget);
}

function startSpeaking() {
  if (!speechSupported()) return;
  const text = transcript.toText().trim();
  if (!text) return;
  speakText(text, state.speechLang, { kind: "transcript" });
}

function pauseSpeech() {
  if (!speechSupported() || speechState !== "speaking") return;
  try {
    window.speechSynthesis.pause();
  } catch {
    // keep the current state if pausing is unsupported
    return;
  }
  speechState = "paused";
  refreshSpeechUi(speechTarget);
}

function resumeSpeech() {
  if (!speechSupported() || speechState !== "paused") return;
  try {
    window.speechSynthesis.resume();
  } catch {
    return;
  }
  speechState = "speaking";
  refreshSpeechUi(speechTarget);
}

function stopSpeech() {
  if (!speechSupported()) return;
  const previousTarget = speechTarget;
  const wasActive = speechState !== "idle" || speechUtterance !== null;
  speechUtterance = null;
  speechState = "idle";
  speechTarget = null;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // nothing to stop
  }
  if (wasActive || previousTarget) refreshSpeechUi(previousTarget);
}

function toggleSpeech() {
  if (speechState === "speaking" && speechTarget && speechTarget.kind === "transcript") {
    pauseSpeech();
  } else if (speechState === "paused" && speechTarget && speechTarget.kind === "transcript") {
    resumeSpeech();
  } else {
    startSpeaking();
  }
}

function historyEntrySpeechState(entryId) {
  if (!speechTarget || speechTarget.kind !== "history" || speechTarget.id !== entryId) return "idle";
  return speechState;
}

function toggleHistoryEntrySpeech(entryId) {
  if (!speechSupported()) return;
  const item = state.historyItems.find((entry) => entry.id === entryId);
  if (!item) return;
  const current = historyEntrySpeechState(entryId);
  if (current === "speaking") {
    pauseSpeech();
    return;
  }
  if (current === "paused") {
    resumeSpeech();
    return;
  }
  const text = String(item.text || "").trim();
  if (!text) return;
  speakText(text, item.lang, { kind: "history", id: entryId });
}

function stopHistoryEntrySpeech(entryId) {
  if (!speechTarget || speechTarget.kind !== "history" || speechTarget.id !== entryId) return;
  stopSpeech();
}

function downloadHistoryAll() {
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

function downloadHistoryDoc() {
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

function backupHistory() {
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

async function restoreHistoryFile(file) {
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

function backupSettings() {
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

async function restoreSettingsFile(file) {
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

function maybeShowWelcome() {
  if (!dom.welcomeSheet) return;
  if (readStore(STORE_WELCOME_SEEN) === "1") return;
  dom.welcomeSheet.hidden = false;
  if (dom.welcomeStartBtn) dom.welcomeStartBtn.focus({ preventScroll: true });
}

function dismissWelcome() {
  writeStore(STORE_WELCOME_SEEN, "1");
  if (dom.welcomeSheet) dom.welcomeSheet.hidden = true;
  if (dom.recordBtn && !dom.recordBtn.disabled) {
    dom.recordBtn.focus({ preventScroll: true });
  }
}

function clearTranscript() {
  stopSpeech();
  acceptDraft();
  transcript.reset();
  state.followTranscript = true;
  renderTranscript();
  flushDraftSave();
  if (state.engine === "ready" && !isBusy()) setStatus("statusReady", null, "neutral");
  renderAll();
}

async function importTranscriptFile(file) {
  if (!file) return;
  let text;
  try {
    text = await file.text();
  } catch {
    showToast(t("importFailed"), true);
    return;
  }
  const clean = typeof text === "string" ? text.trim() : "";
  if (!clean) {
    showToast(t("importUnreadable"), true);
    return;
  }
  stopSpeech();
  transcript.loadText(clean);
  state.followTranscript = true;
  renderTranscript();
  renderAll();
  flushDraftSave();
  showToast(t("importDone"));
}

function confirmImport() {
  const file = pendingImportFile;
  pendingImportFile = null;
  if (file) importTranscriptFile(file);
}

function onImportChosen(file) {
  if (!file || isBusy()) return;
  acceptDraft();
  if (!transcript.hasText()) {
    importTranscriptFile(file);
    return;
  }
  pendingImportFile = file;
  if (dom.importDialog && typeof dom.importDialog.showModal === "function") {
    dom.importDialog.showModal();
  } else if (window.confirm(t("importConfirmTitle"))) {
    confirmImport();
  } else {
    pendingImportFile = null;
  }
}

function applyPastedText(text) {
  const clean = typeof text === "string" ? text.trim() : "";
  if (!clean) return;
  stopSpeech();
  acceptDraft();
  transcript.loadText(clean);
  state.followTranscript = true;
  renderTranscript();
  renderAll();
  flushDraftSave();
  showToast(t("pasteDone"));
}

async function onPasteClick() {
  if (isBusy()) return;
  if (!navigator.clipboard || typeof navigator.clipboard.readText !== "function") {
    showToast(t("pasteUnavailable"), true);
    return;
  }
  let text;
  try {
    text = await navigator.clipboard.readText();
  } catch {
    showToast(t("pasteUnavailable"), true);
    return;
  }
  if (isBusy()) return;
  const clean = typeof text === "string" ? text.trim() : "";
  if (!clean) {
    showToast(t("pasteEmpty"), true);
    return;
  }
  if (!transcript.hasText()) {
    applyPastedText(clean);
    return;
  }
  pendingPasteText = clean;
  if (dom.pasteDialog && typeof dom.pasteDialog.showModal === "function") {
    dom.pasteDialog.showModal();
  } else if (window.confirm(t("pasteConfirmTitle"))) {
    const pending = pendingPasteText;
    pendingPasteText = null;
    applyPastedText(pending);
  } else {
    pendingPasteText = null;
  }
}

function confirmPaste() {
  const text = pendingPasteText;
  pendingPasteText = null;
  if (text) applyPastedText(text);
}

// ---------- Local history ----------

function openAudioDb() {
  if (!("indexedDB" in window)) return Promise.reject(new Error("no indexedDB"));
  if (audioDbPromise) return audioDbPromise;
  const open = new Promise((resolve, reject) => {
    const request = indexedDB.open(AUDIO_DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(AUDIO_STORE)) db.createObjectStore(AUDIO_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("indexedDB open failed"));
  });
  audioDbPromise = open;
  open.catch(() => {
    if (audioDbPromise === open) audioDbPromise = null;
  });
  return open;
}

async function putEntryAudio(id, blob) {
  const db = await openAudioDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(AUDIO_STORE, "readwrite");
    tx.objectStore(AUDIO_STORE).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("audio store failed"));
    tx.onabort = () => reject(tx.error || new Error("audio store aborted"));
  });
}

async function getEntryAudio(id) {
  try {
    const db = await openAudioDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, "readonly");
      const request = tx.objectStore(AUDIO_STORE).get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  } catch {
    return null;
  }
}

async function deleteEntryAudio(id) {
  try {
    const db = await openAudioDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, "readwrite");
      tx.objectStore(AUDIO_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch {
    // audio storage is optional
  }
}

async function clearEntryAudio() {
  try {
    const db = await openAudioDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, "readwrite");
      tx.objectStore(AUDIO_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch {
    // audio storage is optional
  }
}

async function pruneEntryAudio() {
  try {
    const db = await openAudioDb();
    const keys = await new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, "readonly");
      const request = tx.objectStore(AUDIO_STORE).getAllKeys();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
    const keep = new Set(state.historyItems.map((item) => item.id));
    for (const id of pendingAudioDeletes) keep.add(id);
    const stale = keys.filter((key) => !keep.has(key));
    if (!stale.length) return;
    const tx = db.transaction(AUDIO_STORE, "readwrite");
    const store = tx.objectStore(AUDIO_STORE);
    for (const key of stale) store.delete(key);
  } catch {
    // audio storage is optional
  }
}

function wavDurationSeconds(blob) {
  if (!blob || typeof blob.size !== "number") return 0;
  const frames = Math.max(0, (blob.size - 44) / 2);
  return frames / 16000;
}

function saveEntryAudioBlob(entryId, blob) {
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

function saveEntryAudio(entryId, chunks) {
  if (!entryId || !chunks || !chunks.length) return;
  let blob;
  try {
    blob = buildWavBlob(chunks);
  } catch {
    return;
  }
  saveEntryAudioBlob(entryId, blob);
}

function stopHistoryAudio() {
  const audio = historyAudioEl;
  historyAudioEl = null;
  historyAudioId = null;
  if (historyAudioUrl) {
    URL.revokeObjectURL(historyAudioUrl);
    historyAudioUrl = null;
  }
  if (audio) {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }
  renderHistory();
}

async function deleteHistoryEntryAudio(entryId) {
  const item = state.historyItems.find((entry) => entry.id === entryId);
  if (!item || item.hasAudio !== true) return;
  const previousDuration = item.audioDuration;
  if (historyAudioId === entryId) stopHistoryAudio();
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

async function downloadHistoryEntryAudio(entryId) {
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

async function shareHistoryEntryAudio(entryId) {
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

async function toggleHistoryAudio(entryId) {
  if (!entryId) return;
  if (historyAudioEl && historyAudioId === entryId) {
    if (!historyAudioEl.paused) {
      historyAudioEl.pause();
      renderHistory();
      return;
    }
    const resume = historyAudioEl.play();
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
  historyAudioEl = audio;
  historyAudioUrl = url;
  historyAudioId = entryId;
  audio.addEventListener("play", renderHistory);
  audio.addEventListener("pause", renderHistory);
  audio.addEventListener("ended", () => stopHistoryAudio());
  const attempt = audio.play();
  if (attempt && typeof attempt.catch === "function") {
    attempt.catch(() => stopHistoryAudio());
  }
  renderHistory();
}

function historyStorageAvailable() {
  try {
    const key = "__kstt_history_test__";
    localStorage.setItem(key, "1");
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function loadHistoryItems() {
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

function persistHistory() {
  if (!state.historyAvailable) return false;
  let items = state.historyItems.slice();
  for (;;) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(items));
      state.historyItems = items;
      pruneEntryAudio();
      return true;
    } catch {
      if (items.length > 1) items.pop();
      else return false;
    }
  }
}

function formatHistoryTime(ts) {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function historyDayKey(ts) {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return "unknown";
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function historyDayLabel(ts) {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return "";
  const today = new Date();
  const startOfDay = (value) =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const diffDays = Math.round((startOfDay(today) - startOfDay(date)) / 86400000);
  if (diffDays === 0) return t("historyDayToday");
  if (diffDays === 1) return t("historyDayYesterday");
  return formatHistoryTime(ts).slice(0, 10);
}

function formatTotalDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (value) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${pad(minutes)}:${pad(secs)}`;
}

function renderHistorySortButton() {
  if (!dom.historySortBtn) return;
  const oldest = state.historySort === "oldest";
  const order = t(oldest ? "historySortOldest" : "historySortNewest");
  const aria = t("historySortAria", { order });
  dom.historySortBtn.setAttribute("aria-label", aria);
  dom.historySortBtn.title = aria;
  dom.historySortBtn.setAttribute("aria-pressed", String(oldest));
  if (dom.historySortLabel) dom.historySortLabel.textContent = order;
}

function toggleHistorySort() {
  state.historySort = state.historySort === "oldest" ? "newest" : "oldest";
  writeStore(STORE_HISTORY_SORT, state.historySort);
  renderHistory();
  const order = t(state.historySort === "oldest" ? "historySortOldest" : "historySortNewest");
  showToast(t("historySortChanged", { order }));
}

function renderHistorySelectionUi(visible) {
  if (!dom.historySelectBtn) return;
  const hasItems = state.historyAvailable && state.historyItems.length > 0;
  dom.historySelectBtn.hidden = !hasItems;
  const mode = state.historySelectMode;
  dom.historySelectBtn.setAttribute("aria-pressed", String(mode));
  if (dom.historySelectLabel) {
    dom.historySelectLabel.textContent = t(mode ? "historySelectDone" : "historySelect");
  }
  const selectAria = t(mode ? "historySelectDoneAria" : "historySelectAria");
  dom.historySelectBtn.setAttribute("aria-label", selectAria);
  dom.historySelectBtn.title = selectAria;
  if (dom.historyBulk) dom.historyBulk.hidden = !(hasItems && mode);
  if (!mode) return;
  const selectedCount = selectedHistoryIds.size;
  if (dom.historyBulkCount) {
    dom.historyBulkCount.textContent = t("historySelectedCount", { count: selectedCount });
  }
  const visibleIds = visible.map((item) => item.id);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedHistoryIds.has(id));
  if (dom.historySelectAllBtn) {
    dom.historySelectAllBtn.textContent = t(allSelected ? "historySelectNone" : "historySelectAll");
    dom.historySelectAllBtn.disabled = visibleIds.length === 0;
  }
  if (dom.historyBulkDownloadBtn) {
    dom.historyBulkDownloadBtn.textContent = t("historyBulkDownload");
    dom.historyBulkDownloadBtn.setAttribute("aria-label", t("historyBulkDownloadAria"));
    dom.historyBulkDownloadBtn.disabled = selectedCount === 0;
  }
  if (dom.historyBulkAudioBtn) {
    const anyAudio =
      state.historyItems.some((item) => selectedHistoryIds.has(item.id) && item.hasAudio === true);
    dom.historyBulkAudioBtn.textContent = t("historyBulkRemoveAudio");
    dom.historyBulkAudioBtn.setAttribute("aria-label", t("historyBulkRemoveAudioAria"));
    dom.historyBulkAudioBtn.disabled = !anyAudio;
  }
  if (dom.historyBulkDeleteBtn) {
    dom.historyBulkDeleteBtn.textContent = t("historyBulkDelete");
    dom.historyBulkDeleteBtn.setAttribute("aria-label", t("historyBulkDeleteAria"));
    dom.historyBulkDeleteBtn.disabled = selectedCount === 0;
  }
}

function toggleHistorySelectMode() {
  state.historySelectMode = !state.historySelectMode;
  if (!state.historySelectMode) selectedHistoryIds.clear();
  renderHistory();
}

function finishHistorySelection() {
  state.historySelectMode = false;
  selectedHistoryIds.clear();
}

function toggleHistorySelection(id) {
  if (!state.historySelectMode) return;
  if (selectedHistoryIds.has(id)) selectedHistoryIds.delete(id);
  else selectedHistoryIds.add(id);
  renderHistory();
}

function toggleHistorySelectAll() {
  if (!state.historySelectMode) return;
  const visibleIds = historyVisibleIds;
  if (!visibleIds.length) return;
  const allSelected = visibleIds.every((id) => selectedHistoryIds.has(id));
  if (allSelected) for (const id of visibleIds) selectedHistoryIds.delete(id);
  else for (const id of visibleIds) selectedHistoryIds.add(id);
  renderHistory();
}

function bulkDeleteSelectedHistory() {
  if (!state.historyAvailable) return;
  const selected = new Set(selectedHistoryIds);
  const removed = [];
  state.historyItems.forEach((item, index) => {
    if (selected.has(item.id)) removed.push({ item: { ...item }, index });
  });
  if (!removed.length) return;
  const removedIds = new Set(removed.map((entry) => entry.item.id));
  state.historyItems = state.historyItems.filter((item) => !removedIds.has(item.id));
  for (const id of removedIds) {
    stopHistoryEntrySpeech(id);
    if (historyAudioId === id) stopHistoryAudio();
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

function bulkDownloadSelectedHistory() {
  if (!state.historyAvailable) return;
  const selectedItems = state.historyItems.filter((item) => selectedHistoryIds.has(item.id));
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

function bulkRemoveAudioSelectedHistory() {
  if (!state.historyAvailable) return;
  const targets = state.historyItems.filter(
    (item) => selectedHistoryIds.has(item.id) && item.hasAudio === true,
  );
  if (!targets.length) return;
  const savedAudio = targets.map((item) => ({ id: item.id, duration: item.audioDuration }));
  for (const item of targets) {
    if (historyAudioId === item.id) stopHistoryAudio();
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

function renderHistory() {
  if (!dom.historyList || !dom.historyToggle) return;
  const available = state.historyAvailable;
  const items = state.historyItems;
  for (const id of [...selectedHistoryIds]) {
    if (!items.some((item) => item.id === id)) selectedHistoryIds.delete(id);
  }
  if (!items.length) {
    state.historyQuery = "";
    state.historyLangFilter = null;
    finishHistorySelection();
  }
  const showSearch = available && items.length > 0;
  if (dom.historySummary) {
    dom.historySummary.hidden = !showSearch;
    if (showSearch) {
      const totalSeconds = items.reduce((sum, item) => {
        if (item.hasAudio !== true) return sum;
        const duration = Number(item.audioDuration);
        return sum + (Number.isFinite(duration) && duration > 0 ? duration : 0);
      }, 0);
      const parts = [t("historyTotalsEntries", { count: items.length })];
      parts.push(
        totalSeconds > 0
          ? t("historyTotalsRecordings", { time: formatTotalDuration(totalSeconds) })
          : t("historyTotalsNoRecordings"),
      );
      dom.historySummary.textContent = parts.join(" · ");
    } else {
      dom.historySummary.textContent = "";
    }
  }
  dom.historySearchWrap.hidden = !showSearch;
  dom.historySearchClear.hidden = state.historyQuery.length === 0;
  dom.historySearchWrap.classList.toggle("has-query", state.historyQuery.length > 0);
  if (dom.historySearch.value !== state.historyQuery) dom.historySearch.value = state.historyQuery;
  dom.historyFilters.hidden = !showSearch;
  dom.historyFilters.innerHTML = "";
  if (dom.historyTools) dom.historyTools.hidden = !showSearch;
  renderHistorySortButton();
  renderHistorySelectionUi([]);
  dom.historyToggle.checked = available && state.historyEnabled;
  dom.historyToggle.disabled = !available;
  dom.historyClearAllBtn.hidden = !available || items.length === 0;
  updateHistoryDownloadButton();
  dom.historyNote.hidden = true;
  dom.historyNote.removeAttribute("data-tone");
  dom.historyNote.textContent = "";
  dom.historyList.innerHTML = "";
  if (!available) {
    dom.historyList.hidden = true;
    dom.historyEmpty.hidden = false;
    dom.historyEmpty.textContent = t("historyUnavailable");
    return;
  }
  dom.historyEmpty.hidden = false;
  if (!items.length) {
    dom.historyList.hidden = true;
    dom.historyEmpty.textContent = t(state.historyEnabled ? "historyEmptyOn" : "historyEmptyOff");
    return;
  }
  if (!state.historyEnabled) {
    dom.historyNote.hidden = false;
    dom.historyNote.dataset.tone = "warn";
    dom.historyNote.textContent = t("historyOffWithItems");
  }
  const presentLangs = [];
  const oldestFirst = state.historySort === "oldest";
  const sortedItems = items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const diff = (a.item.ts || 0) - (b.item.ts || 0);
      if (diff !== 0) return oldestFirst ? diff : -diff;
      return oldestFirst ? a.index - b.index : b.index - a.index;
    })
    .map((entry) => entry.item);
  const orderedItems = [
    ...sortedItems.filter((item) => item.pinned === true),
    ...sortedItems.filter((item) => item.pinned !== true),
  ];
  for (const item of orderedItems) {
    if (!presentLangs.includes(item.lang)) presentLangs.push(item.lang);
  }
  if (state.historyLangFilter && !presentLangs.includes(state.historyLangFilter)) {
    state.historyLangFilter = null;
  }
  const allChip = document.createElement("button");
  allChip.type = "button";
  allChip.className = "chip-btn history-filter-chip";
  allChip.dataset.historyFilter = "";
  allChip.setAttribute("aria-pressed", String(state.historyLangFilter === null));
  allChip.setAttribute("aria-label", t("historyFilterAllAria"));
  allChip.textContent = t("historyFilterAll");
  dom.historyFilters.appendChild(allChip);
  for (const key of presentLangs) {
    const meta = speechMeta(key);
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip-btn history-filter-chip";
    chip.dataset.historyFilter = key;
    chip.setAttribute("aria-pressed", String(state.historyLangFilter === key));
    chip.setAttribute("aria-label", t("historyFilterLangAria", { lang: meta.label }));
    const name = document.createElement("span");
    name.textContent = meta.label;
    name.lang = meta.htmlLang;
    name.dir = meta.dir;
    chip.appendChild(name);
    dom.historyFilters.appendChild(chip);
  }
  const query = state.historyQuery.trim().toLowerCase();
  const filtered = state.historyLangFilter
    ? orderedItems.filter((item) => item.lang === state.historyLangFilter)
    : orderedItems;
  const visible = query
    ? filtered.filter(
        (item) =>
          item.text.toLowerCase().includes(query) ||
          (typeof item.title === "string" && item.title.toLowerCase().includes(query)),
      )
    : filtered;
  historyVisibleIds = visible.map((item) => item.id);
  renderHistorySelectionUi(visible);
  if (!visible.length) {
    dom.historyList.hidden = true;
    dom.historyEmpty.hidden = false;
    dom.historyEmpty.textContent = t("historyNoResults");
    return;
  }
  dom.historyList.hidden = false;
  dom.historyEmpty.hidden = true;

  const fragment = document.createDocumentFragment();
  let lastHeaderKey = null;
  for (const item of visible) {
    let headerKey;
    let headerLabel;
    if (item.pinned === true) {
      headerKey = "pinned";
      headerLabel = t("historyPinnedGroup");
    } else {
      headerKey = `day:${historyDayKey(item.ts)}`;
      headerLabel = historyDayLabel(item.ts);
    }
    if (headerKey !== lastHeaderKey) {
      lastHeaderKey = headerKey;
      const headerItem = document.createElement("li");
      headerItem.className = "history-day-header";
      const headerLabelEl = document.createElement("span");
      headerLabelEl.className = "history-day-label";
      headerLabelEl.setAttribute("role", "heading");
      headerLabelEl.setAttribute("aria-level", "3");
      headerLabelEl.textContent = headerLabel;
      headerItem.appendChild(headerLabelEl);
      fragment.appendChild(headerItem);
    }
    const lang = speechMeta(item.lang);
    const li = document.createElement("li");
    li.className = "history-item";
    if (state.historySelectMode && selectedHistoryIds.has(item.id)) li.classList.add("is-selected");

    const head = document.createElement("div");
    head.className = "history-item-head";
    if (item.title) {
      head.classList.add("has-title");
      const title = document.createElement("p");
      title.className = "history-item-title";
      title.dir = "auto";
      title.textContent = item.title;
      head.appendChild(title);
    }
    const meta = document.createElement("div");
    meta.className = "history-meta";
    if (state.historySelectMode) {
      const selectToggle = document.createElement("button");
      selectToggle.type = "button";
      selectToggle.className = "history-select-toggle";
      selectToggle.dataset.historyAction = "select";
      selectToggle.dataset.historyId = item.id;
      selectToggle.setAttribute("role", "checkbox");
      const checked = selectedHistoryIds.has(item.id);
      selectToggle.setAttribute("aria-checked", String(checked));
      selectToggle.setAttribute("aria-label", t("historySelectEntryAria"));
      selectToggle.title = t("historySelectEntryAria");
      if (checked) selectToggle.innerHTML = ICONS.check;
      meta.appendChild(selectToggle);
    }
    if (item.pinned === true) {
      const pinMark = document.createElement("span");
      pinMark.className = "history-pin-mark";
      pinMark.setAttribute("role", "img");
      pinMark.setAttribute("aria-label", t("historyPinnedMark"));
      pinMark.title = t("historyPinnedMark");
      pinMark.innerHTML = ICONS.pushpin;
      meta.appendChild(pinMark);
    }
    const langTag = document.createElement("span");
    langTag.className = "history-lang";
    langTag.textContent = lang.label;
    const time = document.createElement("time");
    time.className = "history-time";
    time.dir = "ltr";
    time.dateTime = new Date(item.ts).toISOString();
    time.textContent = formatHistoryTime(item.ts);
    meta.append(langTag, time);
    if (
      item.hasAudio === true &&
      typeof item.audioDuration === "number" &&
      Number.isFinite(item.audioDuration) &&
      item.audioDuration > 0
    ) {
      const duration = document.createElement("span");
      duration.className = "history-duration";
      duration.dir = "ltr";
      duration.textContent = formatClock(Math.round(item.audioDuration));
      meta.appendChild(duration);
    }
    head.appendChild(meta);

    const text = document.createElement("p");
    text.className = "history-item-text";
    text.dir = lang.dir;
    text.lang = lang.htmlLang;
    text.textContent = item.text;

    const actions = document.createElement("div");
    actions.className = "history-item-actions";
    actions.setAttribute("role", "group");
    actions.setAttribute("aria-label", t("historyActionsAria"));

    if (item.hasAudio === true) {
      const playing =
        historyAudioId === item.id &&
        historyAudioEl &&
        !historyAudioEl.paused &&
        !historyAudioEl.ended;
      const audioBtn = document.createElement("button");
      audioBtn.type = "button";
      audioBtn.className = "chip-btn";
      audioBtn.dataset.historyAction = "audio";
      audioBtn.dataset.historyId = item.id;
      audioBtn.setAttribute("aria-label", t(playing ? "historyAudioPauseAria" : "historyAudioPlayAria"));
      const audioIcon = document.createElement("span");
      audioIcon.setAttribute("aria-hidden", "true");
      audioIcon.innerHTML = playing ? ICONS.pause : ICONS.play;
      const audioText = document.createElement("span");
      audioText.textContent = t(playing ? "historyAudioPause" : "historyAudioPlay");
      audioBtn.append(audioIcon, audioText);
      actions.appendChild(audioBtn);

      const audioDownloadBtn = document.createElement("button");
      audioDownloadBtn.type = "button";
      audioDownloadBtn.className = "chip-btn";
      audioDownloadBtn.dataset.historyAction = "audio-download";
      audioDownloadBtn.dataset.historyId = item.id;
      audioDownloadBtn.setAttribute("aria-label", t("historyAudioDownloadAria"));
      const audioDownloadIcon = document.createElement("span");
      audioDownloadIcon.setAttribute("aria-hidden", "true");
      audioDownloadIcon.innerHTML = ICONS.historyDownload;
      const audioDownloadText = document.createElement("span");
      audioDownloadText.textContent = t("recordingDownload");
      audioDownloadBtn.append(audioDownloadIcon, audioDownloadText);
      actions.appendChild(audioDownloadBtn);

      const audioShareBtn = document.createElement("button");
      audioShareBtn.type = "button";
      audioShareBtn.className = "chip-btn";
      audioShareBtn.dataset.historyAction = "audio-share";
      audioShareBtn.dataset.historyId = item.id;
      audioShareBtn.setAttribute("aria-label", t("historyAudioShareAria"));
      const audioShareIcon = document.createElement("span");
      audioShareIcon.setAttribute("aria-hidden", "true");
      audioShareIcon.innerHTML = ICONS.historyAudioShare;
      const audioShareText = document.createElement("span");
      audioShareText.textContent = t("share");
      audioShareBtn.append(audioShareIcon, audioShareText);
      actions.appendChild(audioShareBtn);

      const audioDeleteBtn = document.createElement("button");
      audioDeleteBtn.type = "button";
      audioDeleteBtn.className = "chip-btn chip-danger";
      audioDeleteBtn.dataset.historyAction = "audio-delete";
      audioDeleteBtn.dataset.historyId = item.id;
      audioDeleteBtn.setAttribute("aria-label", t("historyAudioDeleteAria"));
      const audioDeleteIcon = document.createElement("span");
      audioDeleteIcon.setAttribute("aria-hidden", "true");
      audioDeleteIcon.innerHTML = ICONS.audioRemove;
      const audioDeleteText = document.createElement("span");
      audioDeleteText.textContent = t("historyAudioDelete");
      audioDeleteBtn.append(audioDeleteIcon, audioDeleteText);
      actions.appendChild(audioDeleteBtn);
    }

    if (speechSupported()) {
      const entrySpeech = historyEntrySpeechState(item.id);
      const speechKeys =
        entrySpeech === "speaking"
          ? { label: "historySpeakPause", aria: "historySpeakPauseAria" }
          : entrySpeech === "paused"
            ? { label: "historySpeakResume", aria: "historySpeakResumeAria" }
            : { label: "historySpeak", aria: "historySpeakAria" };
      const historySpeakBtn = document.createElement("button");
      historySpeakBtn.type = "button";
      historySpeakBtn.className = "chip-btn";
      historySpeakBtn.dataset.historyAction = "speak";
      historySpeakBtn.dataset.historyId = item.id;
      historySpeakBtn.setAttribute("aria-label", t(speechKeys.aria));
      const historySpeakIcon = document.createElement("span");
      historySpeakIcon.setAttribute("aria-hidden", "true");
      historySpeakIcon.innerHTML =
        entrySpeech === "speaking" ? ICONS.pause : entrySpeech === "paused" ? ICONS.play : ICONS.speaker;
      const historySpeakText = document.createElement("span");
      historySpeakText.textContent = t(speechKeys.label);
      historySpeakBtn.append(historySpeakIcon, historySpeakText);
      actions.appendChild(historySpeakBtn);

      if (entrySpeech !== "idle") {
        const historySpeakStopBtn = document.createElement("button");
        historySpeakStopBtn.type = "button";
        historySpeakStopBtn.className = "chip-btn";
        historySpeakStopBtn.dataset.historyAction = "speak-stop";
        historySpeakStopBtn.dataset.historyId = item.id;
        historySpeakStopBtn.setAttribute("aria-label", t("historySpeakStopAria"));
        const historySpeakStopIcon = document.createElement("span");
        historySpeakStopIcon.setAttribute("aria-hidden", "true");
        historySpeakStopIcon.innerHTML = ICONS.stop;
        const historySpeakStopText = document.createElement("span");
        historySpeakStopText.textContent = t("historySpeakStop");
        historySpeakStopBtn.append(historySpeakStopIcon, historySpeakStopText);
        actions.appendChild(historySpeakStopBtn);
      }
    }

    const pinBtn = document.createElement("button");
    pinBtn.type = "button";
    pinBtn.className = "chip-btn history-pin-btn";
    pinBtn.dataset.historyAction = "pin";
    pinBtn.dataset.historyId = item.id;
    const pinLabel = t(item.pinned === true ? "historyUnpinAria" : "historyPinAria");
    pinBtn.setAttribute("aria-label", pinLabel);
    pinBtn.title = pinLabel;
    pinBtn.setAttribute("aria-pressed", String(item.pinned === true));
    const pinIcon = document.createElement("span");
    pinIcon.setAttribute("aria-hidden", "true");
    pinIcon.innerHTML = ICONS.pushpin;
    const pinText = document.createElement("span");
    pinText.textContent = t(item.pinned === true ? "historyUnpin" : "historyPin");
    pinBtn.append(pinIcon, pinText);
    actions.appendChild(pinBtn);

    const titleBtn = document.createElement("button");
    titleBtn.type = "button";
    titleBtn.className = "chip-btn";
    titleBtn.dataset.historyAction = "title";
    titleBtn.dataset.historyId = item.id;
    const titleLabel = t(item.title ? "historyTitleEditAria" : "historyTitleAria");
    titleBtn.setAttribute("aria-label", titleLabel);
    titleBtn.title = titleLabel;
    const titleBtnIcon = document.createElement("span");
    titleBtnIcon.setAttribute("aria-hidden", "true");
    titleBtnIcon.innerHTML = ICONS.tag;
    const titleBtnText = document.createElement("span");
    titleBtnText.textContent = t(item.title ? "historyTitleEdit" : "historyTitleSet");
    titleBtn.append(titleBtnIcon, titleBtnText);
    actions.appendChild(titleBtn);

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "chip-btn";
    openBtn.dataset.historyAction = "open";
    openBtn.dataset.historyId = item.id;
    openBtn.setAttribute(
      "aria-label",
      t(state.historySelectMode ? "historySelectEntryAria" : "historyOpenAria"),
    );
    const openIcon = document.createElement("span");
    openIcon.setAttribute("aria-hidden", "true");
    openIcon.innerHTML = ICONS.historyOpen;
    const openText = document.createElement("span");
    openText.textContent = t("historyLoad");
    openBtn.append(openIcon, openText);

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "chip-btn chip-danger";
    deleteBtn.dataset.historyAction = "delete";
    deleteBtn.dataset.historyId = item.id;
    deleteBtn.setAttribute("aria-label", t("historyDeleteAria"));
    const deleteIcon = document.createElement("span");
    deleteIcon.setAttribute("aria-hidden", "true");
    deleteIcon.innerHTML = ICONS.historyDelete;
    const deleteText = document.createElement("span");
    deleteText.textContent = t("historyDelete");
    deleteBtn.append(deleteIcon, deleteText);

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "chip-btn";
    copyBtn.dataset.historyAction = "copy";
    copyBtn.dataset.historyId = item.id;
    copyBtn.setAttribute("aria-label", t("historyCopyAria"));
    const copyIcon = document.createElement("span");
    copyIcon.setAttribute("aria-hidden", "true");
    copyIcon.innerHTML = ICONS.historyCopy;
    const copyText = document.createElement("span");
    copyText.textContent = t("copy");
    copyBtn.append(copyIcon, copyText);

    const shareBtn = document.createElement("button");
    shareBtn.type = "button";
    shareBtn.className = "chip-btn";
    shareBtn.dataset.historyAction = "share";
    shareBtn.dataset.historyId = item.id;
    shareBtn.setAttribute("aria-label", t("historyShareAria"));
    const shareIcon = document.createElement("span");
    shareIcon.setAttribute("aria-hidden", "true");
    shareIcon.innerHTML = ICONS.historyShare;
    const shareText = document.createElement("span");
    shareText.textContent = t("share");
    shareBtn.append(shareIcon, shareText);

    const entryDownloadBtn = document.createElement("button");
    entryDownloadBtn.type = "button";
    entryDownloadBtn.className = "chip-btn";
    entryDownloadBtn.dataset.historyAction = "download";
    entryDownloadBtn.dataset.historyId = item.id;
    entryDownloadBtn.setAttribute("aria-label", t("historyEntryDownloadAria"));
    entryDownloadBtn.title = t("historyEntryDownloadAria");
    const entryDownloadIcon = document.createElement("span");
    entryDownloadIcon.setAttribute("aria-hidden", "true");
    entryDownloadIcon.innerHTML = ICONS.historyTextDownload;
    const entryDownloadText = document.createElement("span");
    entryDownloadText.textContent = t("historyEntryDownload");
    entryDownloadBtn.append(entryDownloadIcon, entryDownloadText);

    actions.append(openBtn, copyBtn, shareBtn, entryDownloadBtn, deleteBtn);
    if (typeof window.print === "function") {
      const entryPrintBtn = document.createElement("button");
      entryPrintBtn.type = "button";
      entryPrintBtn.className = "chip-btn";
      entryPrintBtn.dataset.historyAction = "print";
      entryPrintBtn.dataset.historyId = item.id;
      entryPrintBtn.setAttribute("aria-label", t("historyEntryPrintAria"));
      entryPrintBtn.title = t("historyEntryPrintAria");
      const entryPrintIcon = document.createElement("span");
      entryPrintIcon.setAttribute("aria-hidden", "true");
      entryPrintIcon.innerHTML = ICONS.printer;
      const entryPrintText = document.createElement("span");
      entryPrintText.textContent = t("historyEntryPrint");
      entryPrintBtn.append(entryPrintIcon, entryPrintText);
      actions.appendChild(entryPrintBtn);
    }
    li.append(head, text, actions);
    fragment.appendChild(li);
  }
  dom.historyList.appendChild(fragment);
}

function addHistoryEntry(text, lang = state.speechLang) {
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

function saveCompletedTranscript(baselineText = "") {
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

function setHistoryEnabled(enabled) {
  if (!state.historyAvailable) return;
  state.historyEnabled = Boolean(enabled);
  writeStore(STORE_HISTORY_ENABLED, state.historyEnabled ? "1" : "0");
  if (state.historyEnabled && !isBusy()) {
    const text = transcript.toText().trim();
    if (text) addHistoryEntry(text, state.speechLang);
  }
  renderHistory();
}

function applyHistoryTitle(id, value) {
  const item = state.historyItems.find((entry) => entry.id === id);
  if (!item) return;
  const title = String(value || "").trim().slice(0, 80);
  const hadTitle = Boolean(item.title);
  if (!title) {
    if (!hadTitle) {
      pendingHistoryTitleId = null;
      if (dom.historyTitleDialog && dom.historyTitleDialog.open) dom.historyTitleDialog.close();
      return;
    }
    delete item.title;
  } else {
    if (item.title === title) {
      pendingHistoryTitleId = null;
      if (dom.historyTitleDialog && dom.historyTitleDialog.open) dom.historyTitleDialog.close();
      return;
    }
    item.title = title;
  }
  const saved = persistHistory();
  pendingHistoryTitleId = null;
  if (dom.historyTitleDialog && dom.historyTitleDialog.open) dom.historyTitleDialog.close();
  renderHistory();
  if (!saved) {
    showToast(t("historySaveFailed"), true);
    return;
  }
  showToast(t(title ? "historyTitleSaved" : "historyTitleCleared"));
}

function openHistoryTitleDialog(id) {
  if (!state.historyAvailable) return;
  const item = state.historyItems.find((entry) => entry.id === id);
  if (!item) return;
  pendingHistoryTitleId = id;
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
    pendingHistoryTitleId = null;
    return;
  }
  applyHistoryTitle(id, value);
}

function toggleHistoryPinned(id) {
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

function deleteHistoryEntry(id) {
  if (!state.historyAvailable) return;
  const index = state.historyItems.findIndex((item) => item.id === id);
  if (index === -1) return;
  const snapshot = { ...state.historyItems[index] };
  state.historyItems.splice(index, 1);
  selectedHistoryIds.delete(id);
  stopHistoryEntrySpeech(id);
  if (historyAudioId === id) stopHistoryAudio();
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

function clearAllHistory() {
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

function openHistoryEntry(id) {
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

// ---------- Event wiring ----------

function switchMode(mode) {
  if (isBusy() || (mode !== "speak" && mode !== "upload")) return;
  state.mode = mode;
  renderMode();
  renderControls();
}

function wireEvents() {
  dom.toastAction.addEventListener("click", () => {
    const current = toastAction;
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
    pendingImportFile = null;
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
    pendingPasteText = null;
    dom.pasteDialog.close();
  });
  dom.pasteConfirmBtn.addEventListener("click", () => {
    dom.pasteDialog.close();
    confirmPaste();
  });
  dom.pasteDialog.addEventListener("click", (event) => {
    if (event.target === dom.pasteDialog) {
      pendingPasteText = null;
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
  dom.historyList.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-history-action]");
    if (!btn) return;
    const id = btn.dataset.historyId;
    if (btn.dataset.historyAction === "select") toggleHistorySelection(id);
    else if (btn.dataset.historyAction === "audio") toggleHistoryAudio(id);
    else if (btn.dataset.historyAction === "audio-download") downloadHistoryEntryAudio(id);
    else if (btn.dataset.historyAction === "audio-share") shareHistoryEntryAudio(id);
    else if (btn.dataset.historyAction === "audio-delete") deleteHistoryEntryAudio(id);
    else if (btn.dataset.historyAction === "open") {
      if (state.historySelectMode) toggleHistorySelection(id);
      else openHistoryEntry(id);
    }
    else if (btn.dataset.historyAction === "speak") toggleHistoryEntrySpeech(id);
    else if (btn.dataset.historyAction === "speak-stop") stopHistoryEntrySpeech(id);
    else if (btn.dataset.historyAction === "pin") toggleHistoryPinned(id);
    else if (btn.dataset.historyAction === "title") openHistoryTitleDialog(id);
    else if (btn.dataset.historyAction === "copy") copyHistoryEntry(id);
    else if (btn.dataset.historyAction === "share") shareHistoryEntry(id);
    else if (btn.dataset.historyAction === "download") downloadHistoryEntry(id);
    else if (btn.dataset.historyAction === "print") printHistoryEntry(id);
    else if (btn.dataset.historyAction === "delete") deleteHistoryEntry(id);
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
    pendingHistoryTitleId = null;
    dom.historyTitleDialog.close();
  });
  dom.historyTitleSaveBtn.addEventListener("click", () => {
    const id = pendingHistoryTitleId;
    if (!id) return;
    applyHistoryTitle(id, dom.historyTitleInput.value);
  });
  dom.historyTitleClearBtn.addEventListener("click", () => {
    const id = pendingHistoryTitleId;
    if (!id) return;
    applyHistoryTitle(id, "");
  });
  dom.historyTitleInput.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const id = pendingHistoryTitleId;
    if (!id) return;
    applyHistoryTitle(id, dom.historyTitleInput.value);
  });
  dom.historyTitleDialog.addEventListener("click", (event) => {
    if (event.target === dom.historyTitleDialog) {
      pendingHistoryTitleId = null;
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
    pendingModelDelete = null;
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
      pendingHistoryTitleId = null;
      dom.historyTitleDialog.close();
    });
  }
  if (dom.pasteDialog) {
    dom.pasteDialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      pendingPasteText = null;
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

// ---------- Boot ----------

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(new URL("./sw.js", import.meta.url), { scope: new URL("./", import.meta.url) })
      .catch(() => {
        // Offline support needs a secure context; the app still works online.
      });
  });
}

function boot() {
  buildWaveform();
  resetWaveform();
  resetTimer();
  buildSpeechOptions();
  wireEvents();
  state.historyAvailable = historyStorageAvailable();
  state.historyItems = state.historyAvailable ? loadHistoryItems() : [];
  applyLanguage({ save: true });
  maybeShowWelcome();
  setStatus("statusEngineLoading", null, "active");
  registerServiceWorker();
  modelCacheScan = readModelCacheState();
  restoreDraft();
  initEngine();
}

boot();
