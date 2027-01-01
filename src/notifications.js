import { t } from "./utils.js";

let notificationPermissionRequested = false;

function notificationsSupported() {
  return typeof Notification === "function";
}

export function ensureNotificationPermission() {
  if (!notificationsSupported()) return;
  if (Notification.permission !== "default") return;
  if (notificationPermissionRequested) return;
  notificationPermissionRequested = true;
  try {
    const result = Notification.requestPermission();
    if (result && typeof result.catch === "function") result.catch(() => {});
  } catch {
    // asking for permission is optional
  }
}

export function showTranscriptionNotification(kind) {
  if (document.visibilityState === "visible") return;
  if (!notificationsSupported() || Notification.permission !== "granted") return;
  const title = t(kind === "error" ? "notifyFailedTitle" : "notifyReadyTitle");
  const body = t(kind === "error" ? "notifyFailedBody" : "notifyReadyBody");
  const options = { body, tag: "deng-transcription", icon: "./apple-touch-icon.png" };
  try {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      try {
        window.focus();
        notification.close();
      } catch {
        // nothing else to do
      }
    };
    return;
  } catch {
    // some browsers only allow notifications through the service worker
  }
  try {
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
      navigator.serviceWorker
        .getRegistration()
        .then((registration) => {
          if (registration && typeof registration.showNotification === "function") {
            registration.showNotification(title, options);
          }
        })
        .catch(() => {});
    }
  } catch {
    // notifications are optional
  }
}
