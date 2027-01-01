// Shared bottom-sheet helper around native <dialog>: backdrop close, Esc and focus return.
const sheetOpeners = new WeakMap();

function restoreSheetFocus(dialog) {
  const opener = sheetOpeners.get(dialog);
  sheetOpeners.delete(dialog);
  if (!opener || !opener.isConnected || typeof opener.focus !== "function") return;
  const active = document.activeElement;
  if (active && active !== document.body && !dialog.contains(active)) return;
  try {
    opener.focus({ preventScroll: true });
  } catch {
    // The opener may have become unfocusable; nothing else to do.
  }
}

export function openSheet(dialog, opener = null) {
  if (!dialog) return;
  const trigger =
    opener || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  if (trigger) sheetOpeners.set(dialog, trigger);
  if (dialog.open) return;
  if (typeof dialog.showModal === "function") {
    try {
      dialog.showModal();
      return;
    } catch {
      // Fall through to a plain open attribute where modal dialogs are unavailable.
    }
  }
  dialog.setAttribute("open", "");
}

export function closeSheet(dialog) {
  if (!dialog) return;
  if (!dialog.open && !dialog.hasAttribute("open")) return;
  if (typeof dialog.close === "function") {
    try {
      dialog.close();
      return;
    } catch {
      // Fall through to removing the open attribute.
    }
  }
  dialog.removeAttribute("open");
  restoreSheetFocus(dialog);
}

export function initSheet(dialog) {
  if (!dialog || dialog.dataset.sheetReady === "1") return;
  dialog.dataset.sheetReady = "1";
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeSheet(dialog);
  });
  dialog.addEventListener("click", (event) => {
    const closer = event.target.closest && event.target.closest("[data-sheet-close]");
    if (closer && dialog.contains(closer)) closeSheet(dialog);
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeSheet(dialog);
  });
  dialog.addEventListener("close", () => restoreSheetFocus(dialog));
}
