import { initSheet, openSheet, closeSheet } from "./sheets.js";
import { setupTweaks } from "./tweaks.js";

// Loads the HTML partials that make up the page before the app boots.
const TOP_PARTIALS = ["welcome.html", "header.html"];
const MAIN_PARTIALS = [
  "recorder.html",
  "controls.html",
  "transcript.html",
  "history.html",
  "footer.html",
];
const BOTTOM_PARTIALS = ["overlays.html"];
const ALL_PARTIALS = [...TOP_PARTIALS, ...MAIN_PARTIALS, ...BOTTOM_PARTIALS];

async function fetchPartials() {
  const responses = await Promise.all(
    ALL_PARTIALS.map((name) => fetch(new URL(`../partials/${name}`, import.meta.url))),
  );
  return Promise.all(
    responses.map((response, index) => {
      if (!response.ok) {
        throw new Error(`Could not load ${ALL_PARTIALS[index]} (${response.status})`);
      }
      return response.text();
    }),
  );
}

function replaceWithFragment(placeholder, html) {
  if (!placeholder) return;
  const template = document.createElement("template");
  template.innerHTML = html;
  placeholder.replaceWith(template.content);
}

// Extra actions live in More (by the text) and Settings (gear in the header).
const GEAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>`;

function arrangeControls() {
  const byId = (id) => document.getElementById(id);
  const moreList = byId("transcriptMoreSheet").querySelector(".sheet-actions");
  const moved = [byId("readAloudBtn"), byId("downloadBtn")];
  moved.forEach((button) => (button.className = "sheet-action"));
  moreList.prepend(...moved);

  const sheet = document.createElement("dialog");
  sheet.className = "sheet";
  sheet.id = "settingsSheet";
  sheet.innerHTML = `<div class="sheet-body"><h2 data-i18n="historyMenuSettings">Settings</h2><div class="sheet-actions"></div><div class="sheet-actions">
    <button type="button" class="sheet-action" id="settingsBackupBtn" aria-label="Back up app settings to a file" data-i18n-aria-label="settingsBackupAria">
      <span class="sheet-action-icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><rect x="3" y="5" width="18" height="4" rx="1"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9"/><path d="M12 17v-6"/><path d="m9 14 3-3 3 3"/></svg></span>
      <span class="sheet-action-label" data-i18n="settingsBackup">Back up settings</span>
    </button>
    <button type="button" class="sheet-action" id="settingsRestoreBtn" aria-label="Restore app settings from a backup file" data-i18n-aria-label="settingsRestoreAria">
      <span class="sheet-action-icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><rect x="3" y="5" width="18" height="4" rx="1"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9"/><path d="M12 11v6"/><path d="m9 14 3 3 3-3"/></svg></span>
      <span class="sheet-action-label" data-i18n="settingsRestore">Restore settings</span>
    </button>
  </div><button type="button" class="sheet-close" data-sheet-close data-i18n="sheetClose">Close</button></div>`;
  sheet.querySelector(".sheet-actions").append(
    byId("autoLangToggle").closest("label"),
    byId("autoStopRow"),
    byId("modelsOpenBtn"),
  );
  document.body.append(sheet);
  initSheet(sheet);
  byId("modelsOpenBtn").addEventListener("click", () => closeSheet(sheet));
  byId("settingsBackupBtn").addEventListener("click", () => closeSheet(sheet));
  byId("settingsRestoreBtn").addEventListener("click", () => closeSheet(sheet));

  const open = document.createElement("button");
  open.type = "button";
  open.className = "theme-btn";
  open.innerHTML = `<span class="theme-icon">${GEAR}</span>`;
  open.dataset.i18nAriaLabel = "historyMenuSettings";
  open.setAttribute("aria-label", "Settings");
  open.addEventListener("click", () => openSheet(sheet, open));
  document.querySelector(".header-controls").append(open);

  byId("transcript").before(byId("playback"));
  byId("controlCard").after(byId("fileProgress"));

  // Upload opens the file picker in place, so the screen never changes.
  // Registered before events.js, so this replaces the old mode switch.
  byId("modeToggleBtn").addEventListener("click", (event) => {
    event.stopImmediatePropagation();
    byId("fileInput").click();
  });
}

export async function loadLayout() {
  const texts = await fetchPartials();
  const textFor = (name) => texts[ALL_PARTIALS.indexOf(name)];
  const join = (names) => names.map(textFor).join("\n");

  replaceWithFragment(document.getElementById("layoutTop"), join(TOP_PARTIALS));
  const main = document.getElementById("mainRoot");
  if (main) main.innerHTML = join(MAIN_PARTIALS);
  replaceWithFragment(document.getElementById("layoutBottom"), join(BOTTOM_PARTIALS));
  arrangeControls();
  setupTweaks();
}
