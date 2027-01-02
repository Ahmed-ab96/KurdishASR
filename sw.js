// Offline app shell for Deng. Speech models are cached separately by the app
// in kstt-model-<id>-v1 and are never removed by a shell update.
const SHELL_CACHE = "kstt-shell-v95";
const SHELL_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./redesign.css",
  "./flat.css",
  "./app.js",
  "./i18n.js",
  "./languages.js",
  "./manifest.webmanifest",
  "./favicon.png",
  "./apple-touch-icon.png",
  "./engine/audio.js",
  "./engine/tinyasr-worker.js",
  "./vendor/tinyasr/tinyasr-relaxed.wasm",
  "./vendor/tinyasr/tinyasr.wasm",
  "./vendor/tinyasr/silero_vad.onnx",
  "./vendor/tinyasr/tinypar.tpar",
  "./partials/welcome.html",
  "./partials/header.html",
  "./partials/recorder.html",
  "./partials/controls.html",
  "./partials/transcript.html",
  "./partials/history.html",
  "./partials/footer.html",
  "./partials/overlays.html",
  "./src/preload.js",
  "./src/layout.js",
  "./src/tweaks.js",
  "./src/store.js",
  "./src/dom.js",
  "./src/state.js",
  "./src/utils.js",
  "./src/bus.js",
  "./src/sheets.js",
  "./src/engine.js",
  "./src/models.js",
  "./src/recording.js",
  "./src/file-upload.js",
  "./src/playback.js",
  "./src/transcript.js",
  "./src/find.js",
  "./src/transcript-actions.js",
  "./src/srt.js",
  "./src/print.js",
  "./src/read-aloud.js",
  "./src/notifications.js",
  "./src/theme.js",
  "./src/settings.js",
  "./src/ui.js",
  "./src/history-store.js",
  "./src/history-view.js",
  "./src/history-actions.js",
  "./src/events.js",
  "./src/boot.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("kstt-shell-") && key !== SHELL_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(SHELL_CACHE);
        const fallback =
          (await cache.match(request, { ignoreSearch: true })) ||
          (await cache.match("./index.html")) ||
          (await cache.match("./"));
        return fallback || new Response("Offline", { status: 503, statusText: "Offline" });
      }),
    );
    return;
  }

  event.respondWith(
    caches.open(SHELL_CACHE).then(async (cache) => {
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && response.ok && response.type === "basic") {
          cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      } catch {
        return new Response("Offline", { status: 503, statusText: "Offline" });
      }
    }),
  );
});
