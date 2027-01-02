// History row buttons, and loading the tapped entry's own recording into the player.
const byId = (id) => document.getElementById(id);
const load = () =>
  Promise.all([
    import("./playback.js"), import("./store.js"), import("./state.js"),
    import("./utils.js"), import("./dom.js"), import("./ui.js"),
  ]);
let latest = 0;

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
  new MutationObserver(() => addRowButtons(list)).observe(list, { childList: true });
}
