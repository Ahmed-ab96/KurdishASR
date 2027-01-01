import { SPEECH_LANGUAGES, SPEECH_MODELS } from "../languages.js";
import { speechMeta, state } from "./state.js";
import { clamp, t } from "./utils.js";
import { dom } from "./dom.js";
import { isBusy, renderAll, showToast } from "./ui.js";
import { closeWorker, refreshIdleStatus, spawnWorker } from "./engine.js";

export const modelsRuntime = {
  pendingModelDelete: null,
};

export function renderModelCard() {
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

export function renderModelsCard() {
  if (!dom.modelsCard) return;
  const downloadedLanguages = SPEECH_LANGUAGES.filter(
    (language) => state.modelCache[language.model] === true,
  ).length;
  if (dom.modelsOpenLabel) {
    dom.modelsOpenLabel.textContent = t("modelsOpen", { count: downloadedLanguages });
  }
  if (dom.modelsOpenBtn) {
    const openLabel = t("modelsOpenAria");
    dom.modelsOpenBtn.setAttribute("aria-label", openLabel);
    dom.modelsOpenBtn.title = openLabel;
  }
  dom.modelsCard.hidden = false;
  if (!state.modelsScanned) {
    dom.modelsTotal.textContent = "";
    dom.modelsFlag.hidden = true;
    dom.modelsList.hidden = true;
    dom.modelsList.innerHTML = "";
    dom.modelsEmpty.hidden = true;
    return;
  }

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

export function openModelDeleteDialog(modelId) {
  const model = SPEECH_MODELS[modelId];
  if (!model || isBusy() || state.model === "downloading" || state.model === "loading") return;
  modelsRuntime.pendingModelDelete = modelId;
  dom.modelDeleteBody.textContent = t("modelDeleteBody", {
    langs: modelLanguageNames(model),
    size: formatModelSize(model.bytes),
  });
  if (dom.modelDeleteDialog && typeof dom.modelDeleteDialog.showModal === "function") {
    dom.modelDeleteDialog.showModal();
  } else if (window.confirm(`${t("modelDeleteTitle")} ${dom.modelDeleteBody.textContent}`)) {
    confirmModelDelete();
  } else {
    modelsRuntime.pendingModelDelete = null;
  }
}

export function confirmModelDelete() {
  const modelId = modelsRuntime.pendingModelDelete;
  modelsRuntime.pendingModelDelete = null;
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
