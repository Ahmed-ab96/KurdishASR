import { speechMeta, state } from "./state.js";
import { formatHistoryTime, t } from "./utils.js";
import { dom } from "./dom.js";
import { isBusy, showToast } from "./ui.js";
import { transcript } from "./transcript.js";

export function printTranscript() {
  if (isBusy() || !transcript.hasText()) return;
  if (typeof window.print !== "function") return;
  document.body.classList.remove("printing-entry");
  try {
    window.print();
  } catch {
    showToast(t("printFailed"), true);
  }
}

export function printHistoryEntry(id) {
  const item = state.historyItems.find((entry) => entry.id === id);
  if (!item || typeof window.print !== "function") return;
  const sheet = dom.printSheet;
  if (!sheet) return;
  const lang = speechMeta(item.lang);
  sheet.innerHTML = "";
  sheet.dir = lang.dir;
  sheet.lang = lang.htmlLang;
  if (item.title) {
    const title = document.createElement("h1");
    title.className = "print-title";
    title.dir = "auto";
    title.textContent = item.title;
    sheet.appendChild(title);
  }
  const meta = document.createElement("p");
  meta.className = "print-meta";
  meta.dir = "auto";
  meta.textContent = `${formatHistoryTime(item.ts)} · ${lang.label}`;
  sheet.appendChild(meta);
  const parts = String(item.text || "")
    .split(/\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
  for (const part of parts) {
    const paragraph = document.createElement("p");
    paragraph.textContent = part;
    sheet.appendChild(paragraph);
  }
  document.body.classList.add("printing-entry");
  try {
    window.print();
  } catch {
    showToast(t("printFailed"), true);
  }
}
