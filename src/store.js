export const STORE_THEME = "kstt-theme";
export const STORE_UI_LANG = "kstt-ui-lang";
export const STORE_SPEECH_LANG = "kstt-speech-lang";
export const STORE_AUTO_LANG = "kstt-auto-lang";
export const STORE_RECENT_SPEECH = "kstt-recent-langs";
export const STORE_HISTORY_ENABLED = "kstt-history-enabled";
export const STORE_TEXT_SIZE = "kstt-text-size";
export const STORE_AUTO_STOP = "kstt-auto-stop";
export const STORE_SPEECH_RATE = "kstt-speech-rate";
export const STORE_SPEECH_VOICE = "kstt-speech-voice";
export const STORE_HISTORY_SORT = "kstt-history-sort";
export const STORE_ACCENT = "kstt-accent";
export const STORE_WELCOME_SEEN = "kstt-welcome-seen";
export const STORE_DRAFT = "kstt-draft-v1";
export const HISTORY_KEY = "kstt-history-v1";
export const MAX_HISTORY = 50;
export const AUDIO_DB = "kstt-audio-v1";
export const AUDIO_STORE = "audio";
export const THEMES = ["system", "light", "dark"];
export const ACCENTS = ["red", "blue", "green", "purple"];
export const ACCENT_LABEL_KEYS = {
  red: "accentRed",
  blue: "accentBlue",
  green: "accentGreen",
  purple: "accentPurple",
};
export const TEXT_SIZES = ["small", "normal", "large"];
export const AUTO_STOP_OPTIONS = [0, 1, 5, 10, 30];
export const SPEECH_RATES = [0.75, 1, 1.25, 1.5];
export const TEXT_SIZE_LABEL_KEYS = {
  small: "textSizeSmall",
  normal: "textSizeNormal",
  large: "textSizeLarge",
};

export function readStore(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStore(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage can be unavailable in private mode
  }
}

let audioDbPromise = null;

function openAudioDb() {
  if (!("indexedDB" in window)) return Promise.reject(new Error("no indexedDB"));
  if (audioDbPromise) return audioDbPromise;
  const open = new Promise((resolve, reject) => {
    const request = indexedDB.open(AUDIO_DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(AUDIO_STORE)) db.createObjectStore(AUDIO_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("indexedDB open failed"));
  });
  audioDbPromise = open;
  open.catch(() => {
    if (audioDbPromise === open) audioDbPromise = null;
  });
  return open;
}

export async function putEntryAudio(id, blob) {
  const db = await openAudioDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(AUDIO_STORE, "readwrite");
    tx.objectStore(AUDIO_STORE).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("audio store failed"));
    tx.onabort = () => reject(tx.error || new Error("audio store aborted"));
  });
}

export async function getEntryAudio(id) {
  try {
    const db = await openAudioDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, "readonly");
      const request = tx.objectStore(AUDIO_STORE).get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  } catch {
    return null;
  }
}

export async function deleteEntryAudio(id) {
  try {
    const db = await openAudioDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, "readwrite");
      tx.objectStore(AUDIO_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch {
    // audio storage is optional
  }
}

export async function clearEntryAudio() {
  try {
    const db = await openAudioDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, "readwrite");
      tx.objectStore(AUDIO_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch {
    // audio storage is optional
  }
}

export async function pruneEntryAudio(keepIds) {
  try {
    const db = await openAudioDb();
    const keys = await new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, "readonly");
      const request = tx.objectStore(AUDIO_STORE).getAllKeys();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
    const stale = keys.filter((key) => !keepIds.has(key));
    if (!stale.length) return;
    const tx = db.transaction(AUDIO_STORE, "readwrite");
    const store = tx.objectStore(AUDIO_STORE);
    for (const key of stale) store.delete(key);
  } catch {
    // audio storage is optional
  }
}
