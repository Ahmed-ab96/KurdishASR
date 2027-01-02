// History row buttons, and loading the tapped entry's own recording into the player.
import { buildGroupedCues, buildWordCues, formatSrtTime, hasGroupedCues, splitGroupedCues } from "./srt.js";
const byId = (id) => document.getElementById(id);
const load = () =>
  Promise.all([
    import("./playback.js"), import("./store.js"), import("./state.js"),
    import("./utils.js"), import("./dom.js"), import("./ui.js"),
  ]);
let latest = 0;

// History keeps plain text only, so word timings are stored beside it for SRT export.
const TIMINGS_KEY = "deng-history-timings";
const readTimings = () => {
  try {
    return JSON.parse(localStorage.getItem(TIMINGS_KEY)) || {};
  } catch {
    return {};
  }
};

// Runs as a new entry appears, while its words are still in the transcript.
async function saveTimings() {
  const [{ state }, model] = await Promise.all([import("./state.js"), import("./transcript.js")]);
  const item = state.historyItems.find((entry) => Date.now() - entry.ts < 5000);
  const all = readTimings();
  if (!item || all[item.id]) return;
  const { transcript, isWord, isBreakWord, wordsToText } = model;
  const words = [...transcript.paragraphs.flat(), ...transcript.open, ...transcript.tail].filter(
    (word) => isWord(word) && !isBreakWord(word),
  );
  const flat = (text) => text.replace(/\s+/g, "");
  let from = words.length - 1;
  while (from >= 0 && flat(wordsToText(words.slice(from))).length < flat(item.text).length) from--;
  const own = words.slice(Math.max(0, from));
  if (flat(wordsToText(own)) !== flat(item.text) || !own.every((w) => Number.isFinite(w.start))) return;

  const cues = buildWordCues(own).map((cue) => [cue.start, cue.end, cue.text]);

  const ids = new Set(state.historyItems.map((entry) => entry.id));
  const kept = Object.fromEntries(Object.entries(all).filter(([id]) => ids.has(id)));
  kept[item.id] = cues;
  try {
    localStorage.setItem(TIMINGS_KEY, JSON.stringify(kept));
  } catch {
    // Storage is full: this entry simply has no SRT option.
  }
}

function groupedCuesFromWords(cues) {
  const words = (cues || []).map(([start, end, text]) => ({ start, end, text, join: false }));
  return buildGroupedCues(words).map((cue) => [cue.start, cue.end, cue.text]);
}

async function addSrtAction(actions) {
  const id = actions.querySelector("[data-history-id]")?.dataset.historyId;
  const stored = id && readTimings()[id];
  if (!Array.isArray(stored) || !stored.length || actions.querySelector(".srt-action")) return;
  const legacyGrouped = hasGroupedCues(stored);
  const phraseCues = legacyGrouped ? stored : groupedCuesFromWords(stored);
  const wordCues = legacyGrouped ? splitGroupedCues(stored) : stored;
  if (!phraseCues.length && !wordCues.length) return;
  const [, , , { t, saveBlob, downloadStamp }, , ui] = await load();
  if (actions.querySelector(".srt-action")) return;
  const icon = byId("downloadSrtBtn").querySelector("svg").outerHTML;
  const make = (className, labelKey, cues, suffix) => {
    if (!cues.length) return null;
    const button = document.createElement("button");
    button.type = "button";
    button.className = `sheet-action ${className}`;
    button.innerHTML = `<span class="sheet-action-icon">${icon}</span><span class="sheet-action-label"></span>`;
    button.lastElementChild.textContent = t(labelKey);
    button.addEventListener("click", () => {
      const text = cues
        .map(([start, end, line], i) => `${i + 1}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${line}\n`)
        .join("\n");
      byId("historyEntrySheet").close();
      try {
        saveBlob(
          new Blob([text], { type: "application/x-subrip;charset=utf-8" }),
          `deng-${downloadStamp()}${suffix}.srt`,
        );
        ui.showToast(t("srtSaved"));
      } catch {
        ui.showToast(t("srtFailed"), true);
      }
    });
    return button;
  };
  const buttons = [
    make("srt-action", "downloadSrt", phraseCues, ""),
    make("srt-action srt-word-action", "downloadWordSrt", wordCues, "-words"),
  ].filter(Boolean);
  if (buttons.length) actions.prepend(...buttons);
}

async function showEntryRecording(id) {
  const token = ++latest;
  const [player, store, { state }, , { dom }, ui] = await load();
  const item = state.historyItems.find((entry) => entry.id === id);
  if (!item || ui.isBusy()) return;
  player.hidePlayback(); // Never leave another entry's audio behind.
  if (item.hasAudio !== true) return;
  const blob = await store.getEntryAudio(id);
  if (!blob || token !== latest || ui.isBusy()) return;
  const runtime = player.playbackRuntime;
  runtime.playbackBlob = blob;
  runtime.playbackUrl = URL.createObjectURL(blob);
  dom.playbackAudio.src = runtime.playbackUrl;
  dom.playbackAudio.load();
  player.renderPlayback();
}

async function addRowButtons(list) {
  const [, , { state }, { t }, { ICONS }] = await load();
  list.querySelectorAll('[data-history-action="more"]').forEach((more) => {
    const row = more.parentElement;
    if (row.querySelector('[data-history-action="pin"]')) return;
    const id = more.dataset.historyId;
    const pinned = state.historyItems.find((entry) => entry.id === id)?.pinned === true;
    const make = (action, key, icon) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "chip-btn";
      button.dataset.historyAction = action;
      button.dataset.historyId = id;
      button.setAttribute("aria-label", t(key));
      button.innerHTML = icon;
      return button;
    };
    const pin = make("pin", pinned ? "historyUnpinAria" : "historyPinAria", ICONS.pushpin);
    pin.setAttribute("aria-pressed", String(pinned));
    more.before(pin, make("delete", "historyDelete", ICONS.historyDelete));
  });
}

export function setupTweaks() {
  const clear = byId("clearBtn");
  clear.className = "chip-btn";
  byId("transcriptMoreBtn").before(clear);

  const row = document.createElement("div");
  row.className = "history-row";
  byId("historyFilters").before(row);
  row.append(byId("historyFilters"), byId("historyTools"));

  const list = byId("historyList");
  list.addEventListener("click", (event) => {
    const button = event.target.closest('[data-history-action="open"]');
    if (button) showEntryRecording(button.dataset.historyId);
  });
  new MutationObserver(() => {
    saveTimings();
    addRowButtons(list);
  }).observe(list, { childList: true });
  const actions = byId("historyEntryActions");
  new MutationObserver(() => addSrtAction(actions)).observe(actions, { childList: true });
}
