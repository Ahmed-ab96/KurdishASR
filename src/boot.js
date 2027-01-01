import { state } from "./state.js";
import { maybeShowWelcome, setStatus } from "./ui.js";
import { buildSpeechOptions, applyLanguage } from "./settings.js";
import {
  buildWaveform,
  resetTimer,
  resetWaveform,
} from "./playback.js";
import { historyStorageAvailable, loadHistoryItems } from "./history-store.js";
import { initEngine, readModelCacheState, engineRuntime } from "./engine.js";
import { restoreDraft } from "./transcript.js";
import { wireEvents } from "./events.js";

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  const register = () => {
    navigator.serviceWorker
      .register(new URL("../sw.js", import.meta.url), { scope: new URL("../", import.meta.url) })
      .catch(() => {
        // Offline support needs a secure context; the app still works online.
      });
  };
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}

export function boot() {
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
  engineRuntime.modelCacheScan = readModelCacheState();
  restoreDraft();
  initEngine();
}
