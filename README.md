# Deng — Kurdish Speech to Text

An on-device Kurdish speech-to-text web app for **Kurmanji** and **Sorani**. It runs entirely in the browser with [tinyasr](https://github.com/dkaraush/tinyasr) (WebAssembly, single-threaded), supports live microphone dictation and audio/video file upload, works offline after the first model download, and has a three-mode theme button: **System → Light → Dark**.

There is no framework, build step, server, account, or analytics. The repository root is the whole app.

## What is included

- `index.html` — mobile-first layout, an inline head script that applies the saved theme before first paint, and controls for interface language, speech language, theme, mode, recording, upload, status, and transcript actions.
- `styles.css` — light and dark palettes from CSS custom properties, RTL-aware layout, AA-oriented contrast, focus styles, reduced-motion support, and large touch targets.
- `app.js` — interaction logic, transcript model and paragraph grouping, editable transcript text, local storage, optional local history, model download/cache, file flow, live recording flow, status/error messages, copy/download/clear.
- `i18n.js` — all interface strings and direction metadata in Kurmanji (Latin) and Sorani (Arabic script).
- `languages.js` — the speech languages offered, built from tinyasr's published models: each language's code, name, direction and the model file (URL, size, cache name) it needs.
- `engine/tinyasr-worker.js` — Web Worker adapted from tinyasr's web demo (Apache-2.0). Handles model loading, live sessions, full-context file transcription, progress, and cancellation.
- `engine/audio.js` — microphone capture with an AudioWorklet resampler to 16 kHz mono, silence fallback, and file decoding/resampling with Web Audio.
- `sw.js` — service worker that precaches the app shell and vendor engine files with a versioned cache, network-first navigation, and cache-first assets.
- `vendor/tinyasr/` — `tinyasr-relaxed.wasm` with fallback `tinyasr.wasm`, `silero_vad.onnx` (gzip-compressed data), `tinypar.tpar` (gzip-compressed data), and tinyasr's `LICENSE`. The files keep their model extensions while containing gzip data because the preview host does not publish `.gz` or `.bin` files; the app detects gzip by its magic bytes and decompresses in the browser.

Speech models are not stored in this repository. Each language's model (about 30–39 MB) is downloaded on first use from the pinned Hugging Face revision and kept in its own Cache Storage bucket (`kstt-model-<id>-v1`). The Kurdish model (`ku.tzf.gz`, about 35 MB) is shared by Kurmanji and Sorani, so switching between them never downloads it again:

```
https://huggingface.co/TelegramMessenger/TinyASR/resolve/0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239/models/ku.tzf.gz
```

One tinyasr model file can serve several languages (for example `en-ru-uk.tzf.gz`); `languages.js` records which file each language belongs to, and the list shows a language as downloaded once its file is cached.

## Language and theme behavior

- **Interface language** (`Kurmancî` / `کوردیی ناوەندی`) controls all labels, statuses, errors, direction, and text alignment.
- **Speech language** is a separate visible list built from tinyasr's models. Each entry shows whether its model is already on the device or its download size; picking a language whose model is not downloaded yet starts that download with progress, picking a downloaded one uses the copy on the device. Each model is cached separately (`kstt-model-<id>-v1`) and loaded into the engine only when needed. The chosen language's code is sent to the engine, and the transcript's direction/script follow it.
- On first visit both language selectors default to Sorani (the compact `کو` interface and سۆرانی speech) when nothing is saved. Each selector is remembered separately afterward, and if only one was saved it seeds the other. Saved speech-language keys from earlier versions (`kurmanji`, `sorani`) keep working.
- The **theme button** cycles `System → Light → Dark`. System follows the device's light/dark preference live. The chosen mode is stored in `localStorage` under `kstt-theme` and applied by the inline script before the stylesheet loads, so there is no flash of the wrong theme.

## Optional local history

History is **off by default**. In the History card, turn on **Keep history on this device** to save completed transcripts locally on the device. When it is on:

- Live recordings save the newly dictated text after Stop, and uploaded files save their transcript after completion.
- Turning history on also saves the current transcript if there is one.
- Each entry keeps its timestamp and speech language, and can be copied, opened back into the transcript area (with the matching direction), or deleted individually.
- **Delete all** removes every saved entry after confirmation.
- Turning history off stops saving new transcripts; existing entries remain until you delete them.

History is stored in this browser only, under `localStorage` key `kstt-history-v1`, with a cap of 50 most recent entries. It is not uploaded anywhere and does not require internet. Clearing browser storage removes it. If device storage is unavailable or full, the app shows a translated message instead of saving silently. The History card has its own privacy note and delete controls in both interfaces.

## Editing the transcript

The transcript area has an **Edit** button (pencil) next to its title. It edits the whole transcript as plain text, keeps the speech language's direction, supports Enter for a new paragraph, and saves with the checkmark button or Escape. While editing, playback/recording controls wait until you save. If history is on and the edited text matches the most recent saved entry, that entry is updated with the edited text.

## Offline behavior

1. The first online visit installs the service worker and caches the app shell and engine files (about 4 MB).
2. A speech model downloads on first record/upload for the chosen language, when that language is picked and not downloaded yet, or when the model card's **Daxe** button is pressed. Progress is shown in the model card and, during upload, in the file progress panel. Once cached, the model is loaded locally.
3. After a language's model is cached, opening the installed scope offline, live dictation, file upload, copy, download, and clear all work without internet for that language.
4. If the app shell is cached but the chosen language's model was never downloaded, opening offline shows the localized “connect once” message and disables file/record until a connection is available.
5. Browser storage can be cleared by the user or the OS; one online visit is then needed to restore the caches.

The service worker uses relative paths and a versioned shell cache (`kstt-shell-v8`). When shell files change, increment the cache name in `sw.js` so old assets are replaced on the next online visit. The model caches are deliberately separate and are not deleted by shell updates.

## Running locally

Because the app uses ES modules, a service worker, and the microphone, serve the folder over HTTP/HTTPS rather than opening `index.html` directly from disk:

```bash
npx serve .
# or
python3 -m http.server 8000
```

Then open the local URL. Microphone access requires a secure context: `https://` or `http://localhost`. The microphone cannot be used on a plain `http://` LAN address.

The live dictation flow cannot be exercised inside the FreeMilk preview webview; test it in Safari/Chrome on a phone over HTTPS or on `localhost`. File upload and engine loading can be checked in the preview.

## Deploying on Vercel

No `vercel.json` or other deployment config is needed.

1. Push this repository to GitHub.
2. In Vercel, **Add New → Project** and import the repository.
3. Set **Framework Preset** to **Other**.
4. Enable the **Build Command** override and leave it empty.
5. Keep **Output Directory** as `.`.
6. Deploy.

Every push to the production branch updates the live site automatically; other branches get preview URLs. Vercel provides HTTPS, which the service worker and microphone require. The app uses relative paths, so it works at the domain root or under a subpath.

Vercel Hobby is for personal/non-commercial use; use Pro for commercial use.

## Browser support

Modern browsers with:

- WebAssembly (SIMD; relaxed SIMD is used when supported, with a plain SIMD fallback)
- `DecompressionStream("gzip")`
- AudioWorklet, Web Audio, and `OfflineAudioContext`
- Service workers (for offline use)
- `getUserMedia` on HTTPS/localhost (for live dictation)

No cross-origin isolation or `SharedArrayBuffer` is needed because the engine runs single-threaded. Multi-thread mode is intentionally left for later.

## Known limits

- The first visit and first model download need internet. Offline support is best-effort: clearing browser storage requires one online visit to restore it.
- tinyasr's Kurdish accuracy is modest, especially for Sorani. Clear speech close to the microphone works best, and the transcript should be reviewed before use.
- There are no accounts, history, translation, or installable PWA icons in this version.
- The Kurdish UI strings were written for this implementation and should be reviewed by a native speaker of both dialects before publishing.

## Attribution

- Recognition engine and models: [tinyasr](https://github.com/dkaraush/tinyasr), Apache License 2.0. See `vendor/tinyasr/LICENSE`.
- Voice activity detection: [Silero VAD](https://github.com/snakers4/silero-vad), MIT (bundled as `silero_vad.onnx`).
- The worker and microphone resampler are adapted from tinyasr's web demo.

## Manual test checklist

1. Open the preview. Confirm the engine loads, the model card appears, and the controls unlock.
2. Press the theme button: System → Light → Dark → System. In System, switch the device appearance and confirm the app follows live. Reload and confirm no wrong-theme flash.
3. Try both interface languages and several speech languages from the list. Confirm every label, status, and error is translated, Sorani mirrors the layout, and the transcript direction follows the speech language even when the interface language differs. Pick a language whose model is not on the device (the list says so) and confirm its download starts with progress; pick a language sharing an already downloaded model (Kurmancî ↔ سۆرانی) and confirm no download starts.
4. Upload a Kurdish clip in Kurmanji and in Sorani. Confirm script/direction, progress, cancel, and the final text.
5. On a phone over HTTPS, dictate in both speech languages. Confirm live partial words are visually distinct, pauses commit words, paragraphs form, and Stop returns cleanly.
6. Test Copy (toast), Download `.txt`, and Clear (confirmation dialog), in both interface languages.
7. Open History (off by default): turn it on, finish a live recording and a file upload, confirm both appear locally, copy an entry, open an entry, delete one, and use Delete all. Turn history off and confirm existing entries remain and can still be deleted. Reload and confirm the toggle and entries persist.
8. Reload and transcribe again. Confirm the model loads from cache without downloading, and switching between languages that share a model does not re-download it.
9. Load the model once, then go offline and reload. Confirm live and upload flows still work. Clear site data / use a fresh profile offline and confirm the connect-once message.
10. Deny microphone permission and upload a corrupt file. Confirm clear translated errors.
11. Check phone-width layout, long Kurdish strings, touch targets, focus rings, and both themes.
12. After deploying to Vercel, open the production URL on a phone and confirm the HTTPS microphone and offline caching. Push a small change and confirm automatic deployment.
