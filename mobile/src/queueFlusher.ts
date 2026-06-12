// Auto-flush the offline queue on a periodic timer.
//
// On app boot, App.tsx calls startQueueFlusher(). It runs forever
// (until the JS engine tears down) and:
//   - flushes the queue every 30 seconds
//   - also flushes immediately when the app comes to the foreground
//
// In a real RN app, foreground detection uses AppState. Here we keep
// it minimal: just the 30s timer.

import { flushQueue } from "@/offlineQueue";

let started = false;
let timer: ReturnType<typeof setInterval> | null = null;

export function startQueueFlusher(intervalMs = 30_000): void {
  if (started) return;
  started = true;

  const tick = async () => {
    try {
      const { sent, remaining } = await flushQueue();
      if (sent > 0) {
        console.log(
          `[offline] flushed ${sent} event(s), ${remaining} still queued`
        );
      }
    } catch (err) {
      console.warn("[offline] flush failed:", err);
    }
  };

  // initial fire so we don't wait 30s on launch
  setTimeout(tick, 1000);
  timer = setInterval(tick, intervalMs);
}

export function stopQueueFlusher(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  started = false;
}
