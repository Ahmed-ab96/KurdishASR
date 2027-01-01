import { speechMeta, state } from "./state.js";
import { STORE_HISTORY_SORT, writeStore } from "./store.js";
import { formatClock, formatHistoryTime, t } from "./utils.js";
import { dom, ICONS } from "./dom.js";
import { showToast, updateHistoryDownloadButton } from "./ui.js";
import { historyEntrySpeechState, speechSupported } from "./read-aloud.js";
import { historyAudioRuntime } from "./history-actions.js";

export const historyViewRuntime = {
  selectedIds: new Set(),
  visibleIds: [],
};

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

export function toggleHistorySort() {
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
  const selectedCount = historyViewRuntime.selectedIds.size;
  if (dom.historyBulkCount) {
    dom.historyBulkCount.textContent = t("historySelectedCount", { count: selectedCount });
  }
  const visibleIds = visible.map((item) => item.id);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => historyViewRuntime.selectedIds.has(id));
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
      state.historyItems.some((item) => historyViewRuntime.selectedIds.has(item.id) && item.hasAudio === true);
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

export function toggleHistorySelectMode() {
  state.historySelectMode = !state.historySelectMode;
  if (!state.historySelectMode) historyViewRuntime.selectedIds.clear();
  renderHistory();
}

export function finishHistorySelection() {
  state.historySelectMode = false;
  historyViewRuntime.selectedIds.clear();
}

export function toggleHistorySelection(id) {
  if (!state.historySelectMode) return;
  if (historyViewRuntime.selectedIds.has(id)) historyViewRuntime.selectedIds.delete(id);
  else historyViewRuntime.selectedIds.add(id);
  renderHistory();
}

export function toggleHistorySelectAll() {
  if (!state.historySelectMode) return;
  const visibleIds = historyViewRuntime.visibleIds;
  if (!visibleIds.length) return;
  const allSelected = visibleIds.every((id) => historyViewRuntime.selectedIds.has(id));
  if (allSelected) for (const id of visibleIds) historyViewRuntime.selectedIds.delete(id);
  else for (const id of visibleIds) historyViewRuntime.selectedIds.add(id);
  renderHistory();
}

export function renderHistory() {
  if (!dom.historyList || !dom.historyToggle) return;
  const available = state.historyAvailable;
  const items = state.historyItems;
  for (const id of [...historyViewRuntime.selectedIds]) {
    if (!items.some((item) => item.id === id)) historyViewRuntime.selectedIds.delete(id);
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
  historyViewRuntime.visibleIds = visible.map((item) => item.id);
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
    if (state.historySelectMode && historyViewRuntime.selectedIds.has(item.id)) li.classList.add("is-selected");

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
      const checked = historyViewRuntime.selectedIds.has(item.id);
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
        historyAudioRuntime.id === item.id &&
        historyAudioRuntime.el &&
        !historyAudioRuntime.el.paused &&
        !historyAudioRuntime.el.ended;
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
