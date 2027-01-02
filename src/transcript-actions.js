import { speechMeta, state } from "./state.js";
import {
  copyText,
  downloadFile,
  downloadStamp,
  escapeHtmlText,
  t,
} from "./utils.js";
import { dom } from "./dom.js";
import { isBusy, renderAll, setStatus, showToast } from "./ui.js";
import {
  acceptDraft,
  flushDraftSave,
  isBreakWord,
  isWord,
  renderTranscript,
  transcript,
} from "./transcript.js";
import { stopSpeech } from "./read-aloud.js";
import { buildGroupedCues, buildSrtText, buildWordCues } from "./srt.js";

export const transcriptActionsRuntime = {
  pendingImportFile: null,
  pendingPasteText: null,
};

export async function copyTranscript() {
  const text = transcript.toText();
  if (!text) return;
  if (await copyText(text)) showToast(t("copied"));
  else showToast(t("copyFailed"), true);
}

export async function shareTranscript() {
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

export function downloadTranscript() {
  const text = transcript.toText();
  if (!text) return;
  try {
    downloadFile(text, "text/plain;charset=utf-8", `deng-${downloadStamp()}.txt`);
  } catch {
    showToast(t("downloadFailed"), true);
  }
}

function collectSubtitleWords() {
  const words = [];
  for (const paragraph of transcript.paragraphs) {
    for (const word of paragraph) {
      if (isWord(word) && !isBreakWord(word)) words.push(word);
    }
  }
  for (const word of [...transcript.open, ...transcript.tail]) {
    if (isWord(word) && !isBreakWord(word)) words.push(word);
  }
  return words;
}

export function downloadSubtitles() {
  const cues = buildGroupedCues(collectSubtitleWords());
  if (!cues.length) return;
  try {
    downloadFile(buildSrtText(cues), "application/x-subrip;charset=utf-8", `deng-${downloadStamp()}.srt`);
    showToast(t("srtSaved"));
  } catch {
    showToast(t("srtFailed"), true);
  }
}

export function downloadWordSubtitles() {
  const cues = buildWordCues(collectSubtitleWords());
  if (!cues.length) return;
  try {
    downloadFile(
      buildSrtText(cues),
      "application/x-subrip;charset=utf-8",
      `deng-${downloadStamp()}-words.srt`,
    );
    showToast(t("srtSaved"));
  } catch {
    showToast(t("srtFailed"), true);
  }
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

export function downloadDoc() {
  const html = buildDocHtml();
  if (!html) return;
  try {
    downloadFile(html, "application/msword;charset=utf-8", `deng-${downloadStamp()}.doc`);
    showToast(t("docSaved"));
  } catch {
    showToast(t("docFailed"), true);
  }
}

export function clearTranscript() {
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

export function confirmImport() {
  const file = transcriptActionsRuntime.pendingImportFile;
  transcriptActionsRuntime.pendingImportFile = null;
  if (file) importTranscriptFile(file);
}

export function onImportChosen(file) {
  if (!file || isBusy()) return;
  acceptDraft();
  if (!transcript.hasText()) {
    importTranscriptFile(file);
    return;
  }
  transcriptActionsRuntime.pendingImportFile = file;
  if (dom.importDialog && typeof dom.importDialog.showModal === "function") {
    dom.importDialog.showModal();
  } else if (window.confirm(t("importConfirmTitle"))) {
    confirmImport();
  } else {
    transcriptActionsRuntime.pendingImportFile = null;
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

export async function onPasteClick() {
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
  transcriptActionsRuntime.pendingPasteText = clean;
  if (dom.pasteDialog && typeof dom.pasteDialog.showModal === "function") {
    dom.pasteDialog.showModal();
  } else if (window.confirm(t("pasteConfirmTitle"))) {
    const pending = transcriptActionsRuntime.pendingPasteText;
    transcriptActionsRuntime.pendingPasteText = null;
    applyPastedText(pending);
  } else {
    transcriptActionsRuntime.pendingPasteText = null;
  }
}

export function confirmPaste() {
  const text = transcriptActionsRuntime.pendingPasteText;
  transcriptActionsRuntime.pendingPasteText = null;
  if (text) applyPastedText(text);
}
