# Deng — Kurdish Speech to Text

An on-device Kurdish speech-to-text web app for **Kurmanji** and **Sorani**. It runs entirely in the browser with [tinyasr](https://github.com/dkaraush/tinyasr) (WebAssembly, single-threaded), supports live microphone dictation and audio/video file upload, works offline after the first model download, and has a three-mode theme button: **System → Light → Dark**.

There is no framework, build step, server, account, or analytics. The repository root is the whole app.

## What is included

- `index.html` — the page shell: metadata, the pre-paint preload script, and the layout mount points.
- `partials/` — the HTML fragments for the page (welcome sheet, header, recorder, controls, transcript, history, footer and dialogs/sheets), loaded into the shell before boot.
- `styles.css` — light and dark palettes from CSS custom properties, RTL-aware layout, AA-oriented contrast, focus styles, reduced-motion support, and large touch targets.
- `app.js` — entry point; loads the layout partials, then boots `src/boot.js`.
- `src/` — the ES modules the app is split into (see the module map below).
- `i18n.js` — all interface strings and direction metadata in English, Kurmanji (Latin), Sorani (Arabic script), Arabic and Persian.
- `languages.js` — the speech languages offered, built from tinyasr's published models: each language's code, name, direction and the model file (URL, size, cache name) it needs.
- `engine/tinyasr-worker.js` — Web Worker adapted from tinyasr's web demo (Apache-2.0). Handles model loading, live sessions, full-context file transcription, progress, and cancellation, plus tinyasr's tinylid language detection.
- `engine/audio.js` — microphone capture with an AudioWorklet resampler to 16 kHz mono, silence fallback, and file decoding/resampling with Web Audio.
- `sw.js` — service worker that precaches the app shell and vendor engine files with a versioned cache, network-first navigation, and cache-first assets.
- `manifest.webmanifest`, `apple-touch-icon.png`, `favicon.png` — web app manifest and home-screen icons so the app can be installed to a phone's home screen.
- `vendor/tinyasr/` — `tinyasr-relaxed.wasm` with fallback `tinyasr.wasm`, `silero_vad.onnx` (gzip-compressed data), `tinypar.tpar` (gzip-compressed data), and tinyasr's `LICENSE`. The files keep their model extensions while containing gzip data because the preview host does not publish `.gz` or `.bin` files; the app detects gzip by its magic bytes and decompresses in the browser.

Speech models are not stored in this repository. Each language's model (about 30–39 MB) is downloaded on first use from the pinned Hugging Face revision and kept in its own Cache Storage bucket (`kstt-model-<id>-v1`). The Kurdish model (`ku.tzf.gz`, about 35 MB) is shared by Kurmanji and Sorani, so switching between them never downloads it again:

```
https://huggingface.co/TelegramMessenger/TinyASR/resolve/0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239/models/ku.tzf.gz
```

One tinyasr model file can serve several languages (for example `en-ru-uk.tzf.gz`); `languages.js` records which file each language belongs to, and the list shows a language as downloaded once its file is cached.

## Module map

`app.js` loads the layout partials and then boots `src/boot.js`; everything else lives in a small ES module under `src/` and is precached by the service worker:

- `preload.js` — classic head script that applies the saved language, theme and accent before first paint.
- `layout.js` — fetches the HTML partials into the page shell before boot.

- `store.js` — localStorage keys and helpers, IndexedDB `kstt-audio-v1` audio storage.
- `dom.js` — cached element references, `$` and the inline SVG icon set.
- `sheets.js` — shared bottom-sheet helper for `<dialog>` overlays (backdrop close, Esc, focus return).
- `state.js` — the shared `state` object and the settings loaded at startup.
- `utils.js` — translation lookup, formatting, WAV building, download and copy helpers.
- `bus.js` — tiny event emitter for cross-feature signals.
- `engine.js` — worker glue, model download/cache scan and tinylid loading.
- `models.js` — model download card and the downloaded-models manager.
- `recording.js` — live microphone capture, pause/resume, auto-stop, wake lock and language detection switching.
- `file-upload.js` — uploaded-file queue, progress and time remaining.
- `playback.js` — waveform, recording timer and last-recording playback with word seeking.
- `transcript.js` — transcript model, paragraph grouping, rendering, counts, drafts and editing.
- `find.js` — find-in-transcript highlighting and navigation.
- `transcript-actions.js` — copy, share, text/SRT/DOC downloads, import, paste and clear.
- `srt.js` — phrase-grouped and word-by-word SubRip cue building and time formatting for transcript and history exports.
- `print.js` — transcript and history-entry print sheets.
- `read-aloud.js` — speech synthesis for the transcript and history entries, speed and voice picking.
- `notifications.js` — background transcription notifications.
- `theme.js` — theme mode, accent colour and their dialogs.
- `settings.js` — interface/speech language application, auto-stop, model switching and settings backup/restore.
- `ui.js` — toast, status line, busy state, action enabling and overall rendering.
- `history-store.js` — history persistence, stored entry audio and history backup/restore.
- `history-view.js` — history list, day groups, filters, totals, sort and selection mode.
- `history-actions.js` — open, delete/undo, pin, title, share, download, bulk actions and audio playback for entries.
- `events.js` — all DOM and window event wiring.
- `boot.js` — startup sequence and service-worker registration.

## First visit

On the first visit a full-screen welcome sheet opens over the app with the Deng wordmark and three short illustrated steps: transcription runs on this device, it works offline after the first language download, and live dictation needs microphone permission. A full-width **Get started** button closes it and remembers on the device (`kstt-welcome-seen`) so it appears only once; all of its text is translated in every interface language.

## Language and theme behavior

- **Interface language** (`Kurmancî` / `کوردیی ناوەندی` / `English` / `العربية` / `فارسی`) is its own selector in the header and controls all labels, statuses, errors, direction, and text alignment. Switching it never downloads anything.
- **Speech language** is a separate visible list built from tinyasr's models. Each entry shows whether its model is already on the device or its download size; picking a language whose model is not downloaded yet starts that download with progress, picking a downloaded one uses the copy on the device. Each model is cached separately (`kstt-model-<id>-v1`) and loaded into the engine only when needed. The chosen language's code is sent to the engine, and the transcript's direction/script follow it. Languages used recently appear first in a pinned "Recently used" group at the top of the list (remembered on the device under `kstt-recent-langs`); choosing a language moves it to the front, and with nothing saved yet the list keeps its usual order.
- On first visit both language selectors default to Sorani (the compact `کو` interface and سۆرانی speech) when nothing is saved. Each selector is remembered separately afterward, and if only one was saved it seeds the other. Saved speech-language keys from earlier versions (`kurmanji`, `sorani`) keep working.
- The **theme button** cycles `System → Light → Dark`. System follows the device's light/dark preference live. The chosen mode is stored in `localStorage` under `kstt-theme` and applied by the inline script before the stylesheet loads, so there is no flash of the wrong theme.
- An **accent colour** button next to the theme button opens a small chooser with four colours (Red, Blue, Green, Purple). The choice recolours the app's accent variables (buttons, highlights and the record button) in both light and dark themes, is stored under `kstt-accent`, applied before first paint, and announced with a translated toast, label and aria label.

## Managing downloaded models

The speech controls keep a compact **Downloaded languages · N** button; it opens a sheet listing each speech model stored on this device, with the languages it serves and its size, plus the total space used. A model that serves several languages (for example English, Russian and Ukrainian, or Kurmancî and سۆرانی) is shown once with a note that one file covers those languages; deleting it names every language it removes in the confirmation and frees its size. Deleting stops that language working offline until it is downloaded again, and the sheet flags the selected language whenever its model still needs a download before offline use. Deleting the model that is currently loaded in the engine restarts the engine without a model. The delete buttons wait while recording, uploading or another download is in progress. The speech-model download card stays inline above the recorder only while the current language's model is missing, downloading or failed.

## Automatic spoken-language detection

During a live recording the app loads tinyasr's tinylid language-id model (`tinylid.bin.gz`, about 4 MB, cached in its own Cache Storage bucket `kstt-model-tinylid-v1`) and checks which language is being spoken after about 2.5, 6, 12 and 20 seconds of audio. When tinylid is sure enough and the language is one the language list offers, the recording switches to it: the status line shows the detected language, its speech model downloads first if it is missing, and the audio recorded so far is replayed into a fresh session in that language. Picking a language from the speech-language picker during a recording overrides the automatic choice and stops further checks for that recording. The language in use is saved, so the next recording starts with it. If the tinylid model cannot be downloaded or the engine has no tinylid support, recordings simply keep the chosen language.

The switch under the language controls turns this detection on or off. It is on by default and remembered on the device under `kstt-auto-lang`. While it is off, recordings stay in the chosen speech language, the status line never shows a detected language, and the tinylid model is neither loaded nor downloaded.

While a live recording is running the app asks for a screen wake lock so the phone does not sleep mid-dictation, takes it again if the app returns to the foreground while still recording, and releases it on Stop or cancel. Browsers without the Screen Wake Lock API record exactly as before.

A small pause button beside the recorder pauses a live recording: it closes the microphone and freezes the timer while keeping the recognition session and transcript as they are, the record button shows a paused state, and tapping pause again reopens the microphone and continues the same session and transcript. Tapping the record button while paused stops the recording normally.

Below the language controls a compact auto-stop picker can be set to Off, 1, 5, 10 or 30 minutes before a live recording starts (remembered on the device under `kstt-auto-stop`). While recording, the timer counts active recording time only: when it reaches the chosen time the recording stops cleanly, the microphone closes, the transcript is kept and saved as usual, and a translated status line and toast say the recording stopped automatically. The picker is muted while Off, hidden in upload mode and locked during a recording, and its labels and aria labels are translated in every interface language.

## Playing back the last recording

After a live recording stops, its audio (the same 16 kHz mono audio the engine heard) is kept in memory and a compact play/pause control with a progress bar appears below the recorder. It hides when a new recording starts, in upload mode and when there is no recording yet, and its labels follow the interface language. Beside the playback control, **Download .wav** saves that same audio as `deng-<date>.wav`, with a toast confirming the save; the button is disabled while the transcript is busy. While that recording's playback is available, tapping a word from it in the transcript seeks playback to that word's start and plays from there, and the word being spoken is highlighted as playback moves; words without timestamps or from another transcript do nothing, and the highlight clears when playback stops.

## Optional local history

History is **off by default**. In the History card, turn on **Keep history on this device** to save completed transcripts locally on the device. When it is on:

- Live recordings save the newly dictated text after Stop, and uploaded files save their transcript after completion.
- Turning history on also saves the current transcript if there is one.
- Each entry shows its title and metadata, a three-line preview of its text, and one action row: **Load** (or a checkbox in selection mode), **Play** when the entry has a recording, and **More**. More opens a bottom-sheet list with icon and label for every remaining action — read aloud (pause/resume and stop while reading), copy, share, download text, print, rename, pin/unpin, download audio, share audio, delete recording and delete entry, with the destructive actions last in red. Each entry keeps its timestamp and speech language, and can be copied, shared (device share sheet with a copy fallback), downloaded as its own `deng-<date>.txt` file (headed by its title if it has one, then its date, time and speech-language name, followed by its text), opened back into the transcript area (with the matching direction), given a short custom title, pinned to the top of the list (with a pin mark shown on pinned entries and an unpin action) or deleted individually. Deleting an entry or just its recording shows a short toast with a translated **Undo** action: tapping it before the toast fades restores the entry (text, language, date, title, pinned state and recording) or the recording alone, and the stored audio is only removed from IndexedDB when the toast expires without Undo. A titled entry shows its title above its text in place of the plain timestamp line, with the date, time and language still shown below it; the title is stored with the entry and can be edited or cleared later from the same dialog. Pinned entries stay above newer entries in their usual newest-first order, keep following the search and language filters, and are removed when deleted; the pinned state is saved with the history on the device.
- A **History menu** button in the History card header opens a sheet with **Download all**, **Download all .doc**, **Back up**, **Restore** and **Clear all**; the card keeps the search field, language chips, sort/select row and list. The header's **Settings** sheet holds automatic language detection, auto-stop, downloaded languages and the app settings backup and restore actions.
- **Delete all** removes every saved entry after confirmation.
- **Download all** writes every saved entry into one `deng-history-<date>.txt` file, each headed by its custom title if it has one, then its date, time and speech-language name, and separated by blank lines; a toast confirms the download, and the button waits while the transcript is busy. Beside it, **Download all .doc** writes the same entries into one Word-compatible `deng-history-<date>.doc` document, each entry headed the same way (with the title as a larger styled heading above the date line) and keeping its own speech language's direction and paragraphs, with translated label, aria label and confirmation or failure toast. **Back up** saves every entry (text, language, date, custom title and pinned state) into one `deng-history-backup-<date>.json` file, and **Restore** reads such a backup file back into history, skipping entries already present and putting newer entries in order, with translated labels, aria labels and success or failure toasts.
- When history is on, the decoded 16 kHz WAV audio of a live recording or an uploaded file is kept alongside its saved entry in IndexedDB (`kstt-audio-v1`), and the entry shows a small play/pause control that plays it back plus a download action that saves it as `deng-<date>.wav`, a share action that hands the WAV file to the device share sheet (`navigator.share` with files, or a translated message where file sharing is not available), and an action that deletes just that recording while keeping the transcript. Entries with audio also show their recording length as mm:ss beside the timestamp; entries without audio, and older entries saved before durations were recorded, show neither the length nor the audio controls. Deleting an entry or Delete all frees its stored audio, and entries trimmed past the 50-entry cap lose theirs too.
- Turning history off stops saving new transcripts; existing entries remain until you delete them.
- When there are saved entries, a small summary line at the top of the History card shows how many entries are saved and the total length of their stored recordings (or that none have recordings), hiding with the list; a search field and a row of language filter chips (All plus each language present in the saved entries) sit above the list: the search matches the text and any custom title case-insensitively in any script and the chips narrow by spoken language, both together. Clearing the query or choosing All shows every entry again, a translated message appears when nothing matches, a small clear button inside the field empties it in one tap when there is a query, and both filters reset when history is emptied. A sort button beside the filters switches the list between newest first and oldest first, keeping pinned entries on top in either order, remembered on the device under `kstt-history-sort`, and announcing the chosen order with a translated toast and aria label.
- A **Select** button next to the sort button turns on selection mode: each entry gets a check circle and tapping a card toggles it. A bar then shows how many entries are selected with **Select all** (or Clear selection), **Download .txt** (the selected entries as one file headed like Download all), **Remove recordings** (deletes just the recordings of selected entries, keeping their text) and **Delete** (removes the selected entries); after a bulk delete or recording removal an Undo toast restores them together with their recordings, and **Done** leaves selection mode and clears the selection.
- The list is grouped with small headers: pinned entries sit under a Pinned header at the top, and the rest are grouped by the day they were saved under Today, Yesterday or the date, following the chosen sort order, and the headers update with the search and language filters.

History is stored in this browser only, under `localStorage` key `kstt-history-v1`, with a cap of 50 most recent entries. It is not uploaded anywhere and does not require internet. Clearing browser storage removes it. If device storage is unavailable or full, the app shows a translated message instead of saving silently. The History card has its own privacy note and delete controls in both interfaces.

## Editing the transcript

The transcript toolbar keeps four labeled primary actions — **Copy**, **Download**, **Share** and **Read aloud** — plus a **More** button that opens a sheet with **Search in transcript**, **Text size**, **Download .srt**, **Download .doc**, **Print**, the read-aloud stop/speed/voice controls, **Import**, **Paste** and **Clear**, all with visible translated labels and the same ids and handlers as before.

The transcript area has an **Edit** button (pencil) next to its title. It edits the whole transcript as plain text, keeps the speech language's direction, supports Enter for a new paragraph, and saves with the checkmark button or Escape. While editing, playback/recording controls wait until you save. If history is on and the edited text matches the most recent saved entry, that entry is updated with the edited text.

A text-size button in the transcript actions cycles the transcript area between small, normal and large text, remembers the choice on the device under `kstt-text-size`, and announces the new size with a toast and a translated label and aria label. Only the transcript text changes size; the rest of the interface stays as it is.

Beside it, a find button opens a small search bar in the transcript card: typing finds every match in the current transcript case-insensitively in any script, highlights them all and marks the current match, shows how many matches there are (or a “no matches” message), and moves between them with the previous and next buttons (or Enter and Shift+Enter in the field). Closing with the close button or Escape clears the highlights, and the highlights follow the transcript as new text is dictated or loaded; entering edit mode closes the search first. Labels, placeholders and aria labels are translated in all interface languages.

A small count line at the bottom of the transcript card shows the word and character totals of the transcript's plain text, updates as text is dictated, loaded or edited, and hides when the transcript is empty. Characters are counted as whole grapheme clusters so letters with marks, joined scripts and emoji are not split.

An **Import** action in the transcript actions opens a plain-text `.txt` file from the device into the transcript area. If there is already a transcript, it asks for confirmation before replacing it; the file's paragraphs load with the current speech language's direction, the count line updates, and a translated toast reports success, a read failure or an empty/unreadable file.

Beside it, a **Paste** action reads text from the clipboard into the transcript area, asking for confirmation before replacing text that is already there, loading its paragraphs with the current speech language's direction, updating the count line and draft, and showing a translated toast for success, an empty clipboard, or where clipboard reading is not allowed (suggesting pasting into the transcript while editing). Labels and aria labels are translated in every interface language.

The transcript in progress is also kept as a local draft (`kstt-draft-v1`, in this browser only) as it is dictated, loaded or edited. Reopening the app restores the draft with its speech language and shows a translated notice offering **Keep** or **Discard**; clearing the transcript or starting fresh content removes or replaces the draft, and nothing is uploaded anywhere.

## Exporting subtitles

Next to the `.txt` download, the transcript actions have a **Download .srt** button that writes the transcript as phrase-grouped SubRip subtitles (`deng-<date>.srt`) using the word timestamps the engine returns: words are grouped into short cues (at most about four seconds or 84 characters, split at sentence ends) and the speech language's script is kept. Beside it, **Download word-by-word .srt** writes the same transcript as one cue per word (`deng-<date>-words.srt`), folding punctuation that joins the previous word into that word's cue and keeping cues ordered without overlapping. Words without timestamps, such as text loaded from history or typed by hand, get estimated timings in both exports so they still work, and a toast confirms the save. Saved history entries that kept word timings offer both **Download .srt** actions from their More sheet too.

A **Download .doc** button beside it writes the same transcript as a Word-compatible document (`deng-<date>.doc`): an HTML document Word and most word processors open, with the speech language's direction and language on the body and each paragraph as its own paragraph, so Kurdish, Arabic and Persian text keep their direction. A translated toast confirms the save or reports a failure.

A **Print** button opens the browser's print dialog so the transcript can be printed or saved as PDF. A print stylesheet hides the header, cards, controls, toasts and dialogs and prints only the transcript's paragraphs in the speech language's direction on a plain white page; the button hides where printing is not supported, and a translated toast reports if the dialog cannot open.

Each history entry has its own **Print** action too: it prints just that entry — its custom title if it has one, then its date, time and speech-language name, followed by its paragraphs in the entry's direction — through the same print stylesheet.

A read-aloud button in the transcript actions speaks the current transcript with the device's built-in voices (Web Speech API). Tapping it pauses and resumes reading, a stop button beside it (shown only while reading) stops cleanly, and it picks a voice matching the speech language when the device has one, falling back to the default voice otherwise. A small speed button beside it cycles the reading speed through 0.75×, 1×, 1.25× and 1.5×, applies to reading the transcript and any history entry, is remembered on the device under `kstt-speech-rate`, and announces the new speed with a toast and a translated aria label. A voice button beside the speed button opens a chooser listing the device's voices with those matching the speech language first: picking one uses it for reading the transcript and history entries, remembers it under `kstt-speech-voice`, and announces the choice with a translated toast; the chooser and its button hide where speech synthesis or voices are unavailable. Where speech synthesis is unsupported the controls hide themselves; reading stops when the transcript is cleared, replaced or edited, and a translation toast reports a failure. All labels and aria labels are translated in every interface language.

Each history entry has the same read-aloud action for its own saved transcript, using a voice matching that entry's speech language: tapping it speaks the entry, changes to pause and resume while it runs, and shows a stop button beside it while reading. Playing another entry, opening, deleting or clearing entries, or starting to read the transcript stops the current reading cleanly, and the actions are hidden where speech synthesis is unsupported. All of its labels and aria labels are translated in every interface language.

## Sharing the transcript

The **Share** button in the transcript actions opens the device's share sheet with the transcript text where the browser supports `navigator.share`. Where sharing is not available, or if it fails, the text is copied instead and the copy toast appears; dismissing the share sheet does nothing.

## Uploading files

The upload panel accepts one or several audio or video files at once, from the file picker or by dropping them on the dropzone. Files are transcribed one after another in a queue: while a file is running, the progress panel names it and shows the queue line (which file of how many this is, how many remain, and the name of the next file), and once progress is far enough along it adds an estimated time remaining next to the progress percentage, worked out from the time taken so far and the reported progress and updating as the job runs. Each finished file's transcript replaces the transcript area and, when history is on, is saved to history together with its recording. **Cancel** stops the whole queue: the file being transcribed is cancelled, the remaining files are dropped, and the transcript falls back to the previous result. If a file cannot be read or fails, the queue stops and the translated error is shown.

While a file upload is being decoded and transcribed, the app asks for a screen wake lock so the screen does not sleep during a long job, releases it when the queue finishes, fails or is cancelled, and takes it again if the app returns to the foreground mid-job. Browsers without the Screen Wake Lock API transcribe exactly as before.

## Notifications in the background

When the app is in the background (the screen is off or another app is in front) and a live recording finishes, or the uploaded-file queue finishes or fails, the app shows a browser notification saying the transcript is ready or that the transcription failed, localized in the current interface language. It asks for notification permission the first time a recording or upload starts, and where notifications are not supported or were denied it falls back silently and the transcript is simply there when the app is reopened. Notifications appear only while the app is hidden; the in-app status line and toast still handle the foreground case.

## Backing up settings

In the Settings sheet (gear button in the header), **Back up settings** saves the app's settings — interface language, speech language, theme, accent colour, auto-stop time, reading speed and history sort order — into one small `deng-settings-<date>.json` file. **Restore settings** reads such a file back, applies the valid settings immediately (theme and accent, languages, picker values and list order), stores them on the device and announces the result with a translated toast; its labels and aria labels are translated in every interface language, and the buttons wait while the app is busy or a model is downloading.

## Offline behavior

1. The first online visit installs the service worker and caches the app shell and engine files (about 4 MB).
2. A speech model downloads on first record/upload for the chosen language, when that language is picked and not downloaded yet, or when the model card's **Daxe** button is pressed. Progress is shown in the model card and, during upload, in the file progress panel. Once cached, the model is loaded locally.
3. After a language's model is cached, opening the installed scope offline, live dictation, file upload, copy, download, and clear all work without internet for that language.
4. If the app shell is cached but the chosen language's model was never downloaded, opening offline shows the localized “connect once” message and disables file/record until a connection is available.
5. Browser storage can be cleared by the user or the OS; one online visit is then needed to restore the caches.

The service worker uses relative paths and a versioned shell cache (`kstt-shell-v86`). When shell files change, increment the cache name in `sw.js` so old assets are replaced on the next online visit. The model caches are deliberately separate and are not deleted by shell updates.

## Installing on the home screen

The app is a Progressive Web App. `manifest.webmanifest` gives it the name **Deng**, a standalone display (full-screen, no browser bars), the app's cream background and theme colour, and home-screen icons (`apple-touch-icon.png` for iOS and `favicon.png` as the general icon). The head of `index.html` links the manifest and adds the Apple meta tags (`apple-mobile-web-app-capable`, `apple-mobile-web-app-title`, `apple-mobile-web-app-status-bar-style`, `application-name`, and the theme colour) so an installed copy opens full-screen with its theme colour. The icons, manifest and `favicon.png` are part of the service worker's precached shell, so an installed copy opens offline after the first visit.

- **iPhone / iPad (Safari):** open the site, tap **Share → Add to Home Screen**, then **Add**. The app opens from its own icon without browser chrome.
- **Android (Chrome):** open the site, tap the menu or the install prompt, and choose **Install app / Add to Home screen**.

Installing does not change the app's scope: everything still runs on the device and existing history, models and settings in that browser are not affected by installing.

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
- There are no accounts or translation in this version.
- The Kurdish UI strings were written for this implementation and should be reviewed by a native speaker of both dialects before publishing.

## Attribution

- Recognition engine and models: [tinyasr](https://github.com/dkaraush/tinyasr), Apache License 2.0. See `vendor/tinyasr/LICENSE`.
- Voice activity detection: [Silero VAD](https://github.com/snakers4/silero-vad), MIT (bundled as `silero_vad.onnx`).
- The worker and microphone resampler are adapted from tinyasr's web demo.

## Manual test checklist

1. Open the preview in a fresh profile. Confirm the welcome sheet appears on first visit with the three steps and Get started; dismiss it, reload, and confirm it does not appear again. Confirm the engine loads, the model card appears, and the controls unlock.
2. Press the theme button: System → Light → Dark → System. In System, switch the device appearance and confirm the app follows live. Reload and confirm no wrong-theme flash. Open the accent colour button, pick each colour and confirm it applies in both light and dark modes with a translated toast, and that the choice survives a reload. Change several settings, use Back up settings, restore a changed state with Restore settings and confirm the languages, theme, accent, auto-stop, reading speed and history sort order return at once with a translated toast.
3. Try all five interface languages and several speech languages from the list. Confirm every label, status, and error is translated, the right-to-left interfaces (Sorani, Arabic, Persian) mirror the layout, and the transcript direction follows the speech language even when the interface language differs. Pick a language whose model is not on the device (the list says so) and confirm its download starts with progress; pick a language sharing an already downloaded model (Kurmancî ↔ سۆرانی) and confirm no download starts. Reopen the speech picker and confirm the last used languages appear first in the Recently used group, and that a fresh profile shows the usual order.
4. Upload a Kurdish clip in Kurmanji and in Sorani. Confirm script/direction, progress, an estimated time remaining appearing beside the percentage once progress is under way and changing as it runs, cancel, and the final text. Pick several files at once and confirm they run one after another with the queue line naming the current file, how many remain and the next file, that each finished transcript and its recording are saved to history when history is on, and that Cancel stops the whole queue. On a phone, confirm the screen stays awake during a long upload, that it can sleep again once the queue ends or is cancelled, and that it stays awake again if the app is brought back to the foreground mid-job. Accept the notification permission prompt, start an upload or recording, send the app to the background, and confirm a translated notification appears when it finishes and that nothing shows while the app is in front; deny permission and confirm the transcription still works with no notification.
5. On a phone over HTTPS, dictate in both speech languages. Confirm live partial words are visually distinct, pauses commit words, paragraphs form, and Stop returns cleanly. Pause a recording and confirm the microphone closes, the timer stops and the record button shows the paused state, then resume and confirm the same transcript continues; stop while paused and confirm it ends normally. Set auto-stop to 1 minute, confirm the picker is muted at Off, locks during a recording and hides in upload mode, then record and confirm it stops cleanly with the translated status and toast when the minute is up, keeping the transcript. Record in one language while another is selected and confirm the status line shows the detected language and the transcript switches to it (or that the picker overrides it). Turn the detection switch off, reload, and confirm it stays off and recordings keep the chosen language. After Stop, play the last recording back and confirm it pauses, ends and disappears when a new recording starts; tap a word from it in the transcript and confirm playback jumps there and that word is highlighted as it plays; download it as `.wav` and confirm the file plays.
6. Test Copy (toast), Share (the share sheet opens, or copying where sharing is unavailable), Download `.txt`, Download `.srt` (a toast confirms it and the cues have sensible times), Download `.doc` (a toast confirms it and the document opens with the right direction and paragraphs), Print (the print preview shows only the transcript in its direction and can be saved as PDF), Read aloud (it speaks the transcript, pauses, resumes and stops cleanly, and stops when the transcript is cleared; cycle the speed and pick a voice from the chooser, confirm the choice is remembered after a reload), Import a `.txt` file (confirm it replaces existing text, loads paragraphs and updates the counts), paste from the clipboard (confirm the replacement prompt, check the text, counts and draft update, and check the message when the clipboard is empty or reading is denied), and Clear (confirmation dialog), in all five interface languages. Open the transcript search, type a word that appears several times and confirm every match is highlighted with the current one distinct, the count updates, next and previous move between matches and scroll to them, a missing word shows the no-matches message, and Close or Escape clears the highlights.
7. Open History (off by default): turn it on, finish a live recording and a file upload, confirm both appear locally, the summary line shows the entry count and total recording length, and that each entry can play and download its saved recording, share its recording as a WAV file (share sheet with the file, or the translated unavailable message on browsers without file sharing), copy an entry, share an entry (share sheet or copy fallback), read an entry aloud (pause, resume, stop, and confirm it stops when another entry plays or an entry is opened or deleted), open an entry, pin an entry and confirm it moves above newer entries with its pin mark and stays pinned after a reload, then unpin it, give an entry a title and confirm it shows above the text with the date, time and language below and survives a reload, edit and clear the title, download one entry and confirm its file is headed by the title, date, time and language, print one entry and confirm the print preview shows only that entry with its heading and direction, delete an entry and tap Undo in the toast to confirm it comes back with its text, title, pin and recording, delete a recording and undo that too, delete one without Undo and confirm it stays gone, use Download all and check the single file has headed entries, use Download all .doc and check the single document opens with each entry headed and keeping its direction, use Back up and confirm the backup file downloads, clear history and use Restore to bring the entries back with titles and pins and skipping duplicates, and use Delete all. Type in the search field and confirm the list filters as you type, shows the no-results message when nothing matches, and returns to the full list when cleared. Pick a language chip and confirm the list narrows to that language together with the search query and All restores the full list. Turn history off and confirm existing entries remain and can still be deleted. Reload and confirm the toggle and entries persist. Confirm the list shows a Pinned header for pinned entries and Today/Yesterday/date headers for the rest as the entries' dates fall. Tap Select, pick two entries, confirm the count updates and Select all/Clear selection work, download the selection, remove their recordings and undo, then delete the selection and undo, and tap Done. Use the sort button to switch to oldest first and confirm the list reverses while pinned entries stay on top, then switch back and confirm the choice survives a reload.
8. Reload and transcribe again. Confirm the model loads from cache without downloading, and switching between languages that share a model does not re-download it. Open the **Downloaded languages** sheet from the language controls, check the sizes and total, delete a shared model and confirm the confirmation names every language it removes and the sheet then flags the selected language as needing a download. Type or dictate text, reload, and confirm the restored draft notice appears and Keep keeps it while Discard clears both transcript and draft.
9. Load the model once, then go offline and reload. Confirm live and upload flows still work. Clear site data / use a fresh profile offline and confirm the connect-once message.
10. Deny microphone permission and upload a corrupt file. Confirm clear translated errors.
11. Check phone-width layout, long Kurdish strings, touch targets, focus rings, and both themes. Cycle the transcript text size and confirm only the transcript changes and the choice survives a reload. Confirm the count line updates while dictating and editing and hides when the transcript is empty.
12. After deploying to Vercel, open the production URL on a phone and confirm the HTTPS microphone and offline caching. Push a small change and confirm automatic deployment.
13. Open the site on a phone and add it to the home screen (Share → Add to Home Screen on iOS, Install app on Android). Confirm the Deng icon, name, full-screen launch with the theme colour, and that the app still opens and works offline after the first visit.
