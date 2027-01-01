import { speechMeta, state } from "./state.js";
import { STORE_HISTORY_SORT, writeStore } from "./store.js";
import { formatClock, formatHistoryTime, t } from "./utils.js";
import { dom, ICONS } from "./dom.js";
import { showToast, updateHistoryDownloadButton } from "./ui.js";
import { historyEntrySpeechState, speechSupported } from "./read-aloud.js";
import { historyAudioRuntime } from "./history-actions.js";
import { closeSheet, openSheet } from "./sheets.js";

export const historyViewRuntime = {
  selectedIds: new Set(),
  visibleIds: [],
  sheetItemId: null,
  sheetSignature: "",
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

function sheetActionButton(itemId, options) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "sheet-action";
  if (options.danger) btn.classList.add("sheet-action-danger");
  btn.dataset.historyAction = options.action;
  btn.dataset.historyId = itemId;
  if (options.ariaLabel) {
    btn.setAttribute("aria-label", options.ariaLabel);
    btn.title = options.ariaLabel;
  }
  const icon = document.createElement("span");
  icon.className = "sheet-action-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.innerHTML = options.icon;
  const label = document.createElement("span");
  label.className = "sheet-action-label";
  label.textContent = options.label;
  btn.append(icon, label);
  return btn;
}

function buildHistoryEntrySheetActions(item) {
  const fragment = document.createDocumentFragment();
  const add = (options) => fragment.appendChild(sheetActionButton(item.id, options));
  if (speechSupported()) {
    const entrySpeech = historyEntrySpeechState(item.id);
    if (entrySpeech === "speaking") {
      add({
        action: "speak",
        label: t("historySpeakPause"),
        ariaLabel: t("historySpeakPauseAria"),
        icon: ICONS.pause,
      });
    } else if (entrySpeech === "paused") {
      add({
        action: "speak",
        label: t("historySpeakResume"),
        ariaLabel: t("historySpeakResumeAria"),
        icon: ICONS.play,
      });
    } else {
      add({
        action: "speak",
        label: t("historySpeak"),
        ariaLabel: t("historySpeakAria"),
        icon: ICONS.speaker,
      });
    }
    if (entrySpeech !== "idle") {
      add({
        action: "speak-stop",
        label: t("historySpeakStop"),
        ariaLabel: t("historySpeakStopAria"),
        icon: ICONS.stop,
      });
    }
  }
  add({
    action: "copy",
    label: t("copy"),
    ariaLabel: t("historyCopyAria"),
    icon: ICONS.historyCopy,
  });
  add({
    action: "share",
    label: t("share"),
    ariaLabel: t("historyShareAria"),
    icon: ICONS.historyShare,
  });
  add({
    action: "download",
    label: t("historyEntryDownload"),
    ariaLabel: t("historyEntryDownloadAria"),
    icon: ICONS.historyTextDownload,
  });
  if (typeof window.print === "function") {
    add({
      action: "print",
      label: t("historyEntryPrint"),
      ariaLabel: t("historyEntryPrintAria"),
      icon: ICONS.printer,
    });
  }
  add({
    action: "title",
    label: t(item.title ? "historyTitleEdit" : "historyTitleSet"),
    ariaLabel: t(item.title ? "historyTitleEditAria" : "historyTitleAria"),
    icon: ICONS.tag,
  });
  add({
    action: "pin",
    label: t(item.pinned === true ? "historyUnpin" : "historyPin"),
    ariaLabel: t(item.pinned === true ? "historyUnpinAria" : "historyPinAria"),
    icon: ICONS.pushpin,
  });
  if (item.hasAudio === true) {
    add({
      action: "audio-download",
      label: t("historyAudioDownload"),
      ariaLabel: t("historyAudioDownloadAria"),
      icon: ICONS.historyDownload,
    });
    add({
      action: "audio-share",
      label: t("historyAudioShare"),
      ariaLabel: t("historyAudioShareAria"),
      icon: ICONS.historyAudioShare,
    });
    add({
      action: "audio-delete",
      label: t("historyAudioDelete"),
      ariaLabel: t("historyAudioDeleteAria"),
      icon: ICONS.audioRemove,
      danger: true,
    });
  }
  add({
    action: "delete",
    label: t("historyDelete"),
    ariaLabel: t("historyDeleteAria"),
    icon: ICONS.historyDelete,
    danger: true,
  });
  return fragment;
}

function fillHistoryEntrySheet(item) {
  if (!dom.historyEntryActions) return;
  dom.historyEntryActions.innerHTML = "";
  dom.historyEntryActions.appendChild(buildHistoryEntrySheetActions(item));
  if (dom.historyEntrySheetSubtitle) {
    const lang = speechMeta(item.lang);
    const meta = `${formatHistoryTime(item.ts)} · ${lang.label}`;
    const text = item.title ? `${item.title}\n${meta}` : meta;
    dom.historyEntrySheetSubtitle.hidden = false;
    dom.historyEntrySheetSubtitle.textContent = text;
  }
}

function historyEntrySheetSignature(item) {
  return [
    state.uiLang,
    item.id,
    item.title || "",
    item.pinned === true ? "1" : "0",
    item.hasAudio === true ? "1" : "0",
    historyEntrySpeechState(item.id),
  ].join("|");
}

function syncHistoryEntrySheet() {
  if (!dom.historyEntrySheet || !dom.historyEntrySheet.open) return;
  const id = historyViewRuntime.sheetItemId;
  const item = id ? state.historyItems.find((entry) => entry.id === id) : null;
  if (!item) {
    historyViewRuntime.sheetItemId = null;
    historyViewRuntime.sheetSignature = "";
    closeSheet(dom.historyEntrySheet);
    return;
  }
  const signature = historyEntrySheetSignature(item);
  if (signature === historyViewRuntime.sheetSignature) return;
  historyViewRuntime.sheetSignature = signature;
  fillHistoryEntrySheet(item);
}

export function openHistoryEntrySheet(id, opener = null) {
  const item = state.historyItems.find((entry) => entry.id === id);
  if (!item) return;
  historyViewRuntime.sheetItemId = id;
  historyViewRuntime.sheetSignature = "";
  fillHistoryEntrySheet(item);
  historyViewRuntime.sheetSignature = historyEntrySheetSignature(item);
  openSheet(dom.historyEntrySheet, opener);
}

export function closeHistoryEntrySheet() {
  historyViewRuntime.sheetItemId = null;
  historyViewRuntime.sheetSignature = "";
}

export function renderHistory() {
  if (!dom.historyList || !dom.historyToggle) return;
  syncHistoryEntrySheet();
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
  if (dom.historyMenuBtn) dom.historyMenuBtn.hidden = !available;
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

    if (state.historySelectMode) {
      const selectToggle = document.createElement("button");
      selectToggle.type = "button";
      selectToggle.className = "history-select-toggle history-entry-primary";
      selectToggle.dataset.historyAction = "select";
      selectToggle.dataset.historyId = item.id;
      selectToggle.setAttribute("role", "checkbox");
      const checked = historyViewRuntime.selectedIds.has(item.id);
      selectToggle.setAttribute("aria-checked", String(checked));
      selectToggle.setAttribute("aria-label", t("historySelectEntryAria"));
      selectToggle.title = t("historySelectEntryAria");
      const toggleText = document.createElement("span");
      toggleText.textContent = t("historySelect");
      if (checked) {
        const toggleIcon = document.createElement("span");
        toggleIcon.setAttribute("aria-hidden", "true");
        toggleIcon.innerHTML = ICONS.check;
        selectToggle.append(toggleIcon, toggleText);
      } else {
        selectToggle.appendChild(toggleText);
      }
      actions.appendChild(selectToggle);
    } else {
      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "chip-btn history-entry-primary";
      openBtn.dataset.historyAction = "open";
      openBtn.dataset.historyId = item.id;
      openBtn.setAttribute("aria-label", t("historyOpenAria"));
      const openIcon = document.createElement("span");
      openIcon.setAttribute("aria-hidden", "true");
      openIcon.innerHTML = ICONS.historyOpen;
      const openText = document.createElement("span");
      openText.textContent = t("historyLoad");
      openBtn.append(openIcon, openText);
      actions.appendChild(openBtn);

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
      }

      const moreBtn = document.createElement("button");
      moreBtn.type = "button";
      moreBtn.className = "chip-btn";
      moreBtn.dataset.historyAction = "more";
      moreBtn.dataset.historyId = item.id;
      moreBtn.setAttribute("aria-label", t("historyMoreAria"));
      moreBtn.title = t("historyMoreAria");
      moreBtn.setAttribute("aria-haspopup", "dialog");
      const moreIcon = document.createElement("span");
      moreIcon.setAttribute("aria-hidden", "true");
      moreIcon.innerHTML = ICONS.more;
      const moreText = document.createElement("span");
      moreText.textContent = t("more");
      moreBtn.append(moreIcon, moreText);
      actions.appendChild(moreBtn);
    }

    li.append(head, text, actions);
    fragment.appendChild(li);
  }
  dom.historyList.appendChild(fragment);
}
