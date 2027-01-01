import { state } from "./state.js";
import {
  ACCENTS,
  ACCENT_LABEL_KEYS,
  STORE_ACCENT,
  STORE_THEME,
  THEMES,
  writeStore,
} from "./store.js";
import { t } from "./utils.js";
import { dom, ICONS } from "./dom.js";
import { showToast } from "./ui.js";

const THEME_LABEL_KEYS = {
  system: "themeLabelSystem",
  light: "themeLabelLight",
  dark: "themeLabelDark",
};

export function currentThemeLabel() {
  return t(THEME_LABEL_KEYS[state.theme]);
}

function resolvedTheme() {
  if (state.theme === "system") {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return state.theme;
}

export function updateThemeColor() {
  if (dom.metaTheme) {
    dom.metaTheme.setAttribute("content", resolvedTheme() === "dark" ? "#12100D" : "#F7F3EC");
  }
}

function currentAccentLabel() {
  return t(ACCENT_LABEL_KEYS[state.accent] || ACCENT_LABEL_KEYS.red);
}

function renderAccentChoices() {
  if (!dom.accentChoices) return;
  dom.accentChoices.innerHTML = "";
  for (const accent of ACCENTS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "accent-swatch";
    button.dataset.accentChoice = accent;
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", String(state.accent === accent));
    const label = t(ACCENT_LABEL_KEYS[accent]);
    button.setAttribute("aria-label", label);
    button.title = label;
    if (state.accent === accent) button.innerHTML = ICONS.check;
    dom.accentChoices.appendChild(button);
  }
}

export function applyAccent(announce) {
  dom.html.dataset.accent = state.accent;
  const label = currentAccentLabel();
  if (dom.accentBtn) {
    const aria = t("accentAria", { accent: label });
    dom.accentBtn.setAttribute("aria-label", aria);
    dom.accentBtn.title = aria;
  }
  renderAccentChoices();
  if (announce) showToast(t("accentChanged", { accent: label }));
}

export function setAccent(accent) {
  if (!ACCENTS.includes(accent) || state.accent === accent) return;
  state.accent = accent;
  writeStore(STORE_ACCENT, accent);
  applyAccent(true);
}

export function openAccentDialog() {
  renderAccentChoices();
  if (dom.accentDialog && typeof dom.accentDialog.showModal === "function") {
    dom.accentDialog.showModal();
  }
}

export function applyTheme(announce) {
  dom.html.dataset.theme = state.theme;
  dom.html.style.colorScheme = state.theme === "system" ? "light dark" : state.theme;
  updateThemeColor();
  const label = currentThemeLabel();
  dom.themeIcon.innerHTML = ICONS[state.theme];
  dom.themeBtn.setAttribute("aria-label", t("themeAria", { mode: label }));
  dom.themeBtn.title = t("themeAria", { mode: label });
  if (announce) showToast(t("themeChanged", { mode: label }));
}

export function cycleTheme() {
  const index = THEMES.indexOf(state.theme);
  state.theme = THEMES[(index + 1) % THEMES.length];
  writeStore(STORE_THEME, state.theme);
  applyTheme(true);
}
