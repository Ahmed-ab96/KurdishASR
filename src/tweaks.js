// History row buttons, and loading the tapped entry's own recording into the player.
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

  const cues = [];
  let group = [];
  const flush = () => {
    if (!group.length) return;
    const start = group[0].start;
    const last = group[group.length - 1];
    cues.push([start, last.end > start ? last.end : start + 0.4, wordsToText(group)]);
    group = [];
  };
  for (const word of own) {
    if (group.length && (word.start - group[0].start > 4 || wordsToText([...group, word]).length > 84)) flush();
    group.push(word);
    if (/[.!?\u061f\u06d4]$/.test(word.text)) flush();
  }
  flush();

  const ids = new Set(state.historyItems.map((entry) => entry.id));
  const kept = Object.fromEntries(Object.entries(all).filter(([id]) => ids.has(id)));
  kept[item.id] = cues;
  try {
    localStorage.setItem(TIMINGS_KEY, JSON.stringify(kept));
  } catch {
    // Storage is full: this entry simply has no SRT option.
  }
}

const srtTime = (seconds) =>
  new Date(Math.round(seconds * 1000)).toISOString().slice(11, 23).replace(".", ",");

async function addSrtAction(actions) {
  const id = actions.querySelector("[data-history-id]")?.dataset.historyId;
  const cues = id && readTimings()[id];
  if (!cues || actions.querySelector(".srt-action")) return;
  const [, , , { t, saveBlob, downloadStamp }, , ui] = await load();
  if (actions.querySelector(".srt-action")) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "sheet-action srt-action";
  button.innerHTML = `<span class="sheet-action-icon">${byId("downloadSrtBtn").querySelector("svg").outerHTML}</span><span class="sheet-action-label"></span>`;
  button.lastElementChild.textContent = t("downloadSrt");
  button.addEventListener("click", () => {
    const text = cues
      .map(([start, end, line], i) => `${i + 1}\n${srtTime(start)} --> ${srtTime(end)}\n${line}\n`)
      .join("\n");
    byId("historyEntrySheet").close();
    try {
      saveBlob(new Blob([text], { type: "application/x-subrip;charset=utf-8" }), `deng-${downloadStamp()}.srt`);
      ui.showToast(t("srtSaved"));
    } catch {
      ui.showToast(t("srtFailed"), true);
    }
  });
  actions.prepend(button);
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
