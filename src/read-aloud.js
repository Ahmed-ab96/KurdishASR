import { speechMeta, state } from "./state.js";
import { SPEECH_RATES, STORE_SPEECH_RATE, STORE_SPEECH_VOICE, writeStore } from "./store.js";
import { t } from "./utils.js";
import { dom, ICONS } from "./dom.js";
import { isBusy, showToast } from "./ui.js";
import { transcript } from "./transcript.js";
import { renderHistory } from "./history-view.js";

const SPEECH_STATE_LABELS = {
  idle: { label: "readAloud", aria: "readAloudAria" },
  speaking: { label: "readAloudPause", aria: "readAloudPauseAria" },
  paused: { label: "readAloudResume", aria: "readAloudResumeAria" },
};

let speechState = "idle";
let speechUtterance = null;
let speechTarget = null; // null | { kind: "transcript" } | { kind: "history", id }

export function speechSupported() {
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

export function renderSpeechControls(blocked, hasText) {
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

export function cycleSpeechRate() {
  const index = SPEECH_RATES.indexOf(state.speechRate);
  state.speechRate = SPEECH_RATES[(index + 1) % SPEECH_RATES.length];
  writeStore(STORE_SPEECH_RATE, String(state.speechRate));
  renderSpeechControls();
  showToast(t("readAloudSpeedChanged", { speed: formatSpeechRate(state.speechRate) }));
}

export function renderVoiceChoices() {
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

export function openVoiceDialog() {
  if (!speechSupported() || !allSpeechVoices().length) return;
  renderVoiceChoices();
  if (dom.voiceDialog && typeof dom.voiceDialog.showModal === "function") {
    dom.voiceDialog.showModal();
  }
}

export function selectSpeechVoice(key) {
  const next = key || null;
  const changed = next !== state.speechVoiceURI;
  state.speechVoiceURI = next;
  writeStore(STORE_SPEECH_VOICE, next || "");
  if (dom.voiceDialog && dom.voiceDialog.open) dom.voiceDialog.close();
  renderSpeechControls();
  if (changed) showToast(t("voiceChanged", { voice: currentSpeechVoiceLabel() }));
}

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

export function stopSpeech() {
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

export function toggleSpeech() {
  if (speechState === "speaking" && speechTarget && speechTarget.kind === "transcript") {
    pauseSpeech();
  } else if (speechState === "paused" && speechTarget && speechTarget.kind === "transcript") {
    resumeSpeech();
  } else {
    startSpeaking();
  }
}

export function historyEntrySpeechState(entryId) {
  if (!speechTarget || speechTarget.kind !== "history" || speechTarget.id !== entryId) return "idle";
  return speechState;
}

export function toggleHistoryEntrySpeech(entryId) {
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

export function stopHistoryEntrySpeech(entryId) {
  if (!speechTarget || speechTarget.kind !== "history" || speechTarget.id !== entryId) return;
  stopSpeech();
}
