import {
  recordSpeechLanguageUse,
  speechMeta,
  state,
  validSpeechLang,
} from "./state.js";
import { STORE_DRAFT, STORE_SPEECH_LANG, readStore, writeStore } from "./store.js";
import { t } from "./utils.js";
import { dom, ICONS } from "./dom.js";
import { playbackRuntime } from "./playback.js";
import { applyFindHighlights, closeFind } from "./find.js";
import { isBusy, renderActions, renderAll, renderControls, setStatus, showToast } from "./ui.js";
import { stopSpeech } from "./read-aloud.js";
import { persistHistory } from "./history-store.js";
import { renderHistory } from "./history-view.js";

const SENTENCE_END = /[.!?…؟۔։।]["'»”’)\]]*$/u;

export function isWord(value) {
  return value && typeof value.text === "string";
}

export function isBreakWord(word) {
  return word.text === "\n" || word.text === "\n\n";
}

export function endsSentence(text) {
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

export function wordsToText(words) {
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

export const transcript = {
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
      playbackRuntime.playbackUrl !== null &&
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

export function updateTranscriptCount(sourceText = null) {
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

let draftTimer = null;
let draftRestorePending = false;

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

export function flushDraftSave() {
  if (draftTimer) {
    clearTimeout(draftTimer);
    draftTimer = null;
  }
  saveDraftNow();
}

export function acceptDraft() {
  if (!draftRestorePending) return;
  draftRestorePending = false;
  if (dom.draftNotice) dom.draftNotice.hidden = true;
}

export function keepDraft() {
  draftRestorePending = false;
  if (dom.draftNotice) dom.draftNotice.hidden = true;
  flushDraftSave();
}

export function discardDraft() {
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

export function restoreDraft() {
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

export function renderTranscript() {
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

export function handleEvents(events, sid) {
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

export function renderEditButton() {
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

export function startEditing() {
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

export function finishEditing(save = true) {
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

export function onTranscriptPaste(event) {
  if (!state.editing) return;
  event.preventDefault();
  const text = event.clipboardData ? event.clipboardData.getData("text/plain") : "";
  if (text) insertPlainText(text);
}

export function onTranscriptKeydown(event) {
  if (!state.editing) return;
  if (event.key === "Enter") {
    event.preventDefault();
    insertPlainText("\n");
  } else if (event.key === "Escape") {
    event.preventDefault();
    finishEditing(true);
  }
}
