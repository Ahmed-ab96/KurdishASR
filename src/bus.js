// Tiny event emitter for cross-feature signals (language, history, model cache).
const listeners = new Map();

export function on(event, handler) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(handler);
  return () => off(event, handler);
}

export function off(event, handler) {
  const set = listeners.get(event);
  if (!set) return;
  set.delete(handler);
  if (!set.size) listeners.delete(event);
}

export function emit(event, detail) {
  const set = listeners.get(event);
  if (!set) return;
  for (const handler of [...set]) {
    try {
      handler(detail);
    } catch {
      // listener failures must not break the caller
    }
  }
}
