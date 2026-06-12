// Persistent offline event queue.
//
// Flow:
//   1. ClockInScreen builds the full event payload (including the
//      presigned selfie upload).
//   2. If the network call to /attendance/events fails, OR if the
//      selfie upload fails, the event is pushed to the queue with
//      the local selfie bytes attached.
//   3. The queue is replayed on app start and whenever connectivity
//      returns (poll every 30s, or call flush() after a known online
//      action).
//
// On replay, the event attempts to upload the selfie (via a fresh
// presign) and POST the event again. If the presign returns 200 and the
// upload succeeds but the event POST still fails, we mark it for retry
// with exponential backoff.
//
// The queue is intentionally simple: a single JSON array under a
// fixed AsyncStorage key. Items are FIFO. Failed items stay at the
// head of the queue with a `next_attempt_at` timestamp.

import { Platform } from "react-native";

import { apiPost, uploadToUrl } from "@/api";
import { getJSON, setJSON } from "@/native/storage";
import type { ClockEventResult, Employee, WorkSite } from "@/types";
import { getDeviceInfo, detectMockLocation } from "@/native/device";

const QUEUE_KEY = "tiktok.offline.queue.v1";
const LAST_FLUSH_KEY = "tiktok.offline.lastFlushAt";

export type QueuedEvent = {
  id: string;
  organization_id: string;
  employee_id: string;
  event_type: "clock_in" | "clock_out" | "break_start" | "break_end";
  captured_at: string;
  location: { lat: number; lng: number; accuracy_m: number } | null;
  selected_work_site_id: WorkSite["id"] | null;
  selfie: {
    bytes_b64: string; // base64-encoded JPEG bytes
    content_type: "image/jpeg";
  } | null;
  attempts: number;
  next_attempt_at: string; // ISO timestamp
  last_error: string | null;
  enqueued_at: string;
};

async function readQueue(): Promise<QueuedEvent[]> {
  return (await getJSON<QueuedEvent[]>(QUEUE_KEY)) ?? [];
}

async function writeQueue(items: QueuedEvent[]): Promise<void> {
  await setJSON(QUEUE_KEY, items);
}

export async function enqueueEvent(
  payload: Omit<QueuedEvent, "id" | "attempts" | "next_attempt_at" | "last_error" | "enqueued_at">
): Promise<QueuedEvent> {
  const items = await readQueue();
  const item: QueuedEvent = {
    ...payload,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    attempts: 0,
    next_attempt_at: new Date().toISOString(),
    last_error: null,
    enqueued_at: new Date().toISOString(),
  };
  items.push(item);
  await writeQueue(items);
  return item;
}

export async function pendingCount(): Promise<number> {
  return (await readQueue()).length;
}

export async function lastFlushAt(): Promise<string | null> {
  return await getJSON<string>(LAST_FLUSH_KEY);
}

function backoffMs(attempt: number): number {
  // 1s, 2s, 4s, 8s, 16s, 32s, capped at 5min
  const capped = Math.min(attempt, 8);
  return Math.min(1000 * 2 ** capped, 5 * 60 * 1000);
}

async function submitOne(item: QueuedEvent): Promise<ClockEventResult> {
  let object_key: string | undefined;
  let bucket: string | undefined;

  if (item.selfie) {
    const presign = await apiPost<{
      upload_url: string;
      object_key: string;
      bucket: string;
    }>("/photos/presign-upload", {
      organization_id: item.organization_id,
      employee_id: item.employee_id,
      content_type: item.selfie.content_type,
    });
    object_key = presign.object_key;
    bucket = presign.bucket;
    // bytes_b64 -> Uint8Array
    const bytes = base64ToBytes(item.selfie.bytes_b64);
    await uploadToUrl(presign.upload_url, bytes, item.selfie.content_type);
  }

  const device = getDeviceInfo();
  const mock = await detectMockLocation();

  return await apiPost<ClockEventResult>("/attendance/events", {
    organization_id: item.organization_id,
    employee_id: item.employee_id,
    event_type: item.event_type,
    captured_at: item.captured_at,
    location: item.location,
    selected_work_site_id: item.selected_work_site_id,
    selfie:
      object_key && bucket
        ? { bucket, object_key, content_type: item.selfie!.content_type }
        : undefined,
    device,
    anti_cheat: {
      vpn: { risk_score: 0, result: "pass" },
      mock_location: {
        is_mock_location: mock.is_mock_location,
        developer_options_enabled: mock.developer_options_enabled,
        provider_name: mock.provider_name,
        risk_score: mock.risk_score,
        result: "pass",
      },
      device_integrity: { risk_score: 0, result: "pass" },
    },
  });
}

export async function flushQueue(): Promise<{ sent: number; remaining: number }> {
  const items = await readQueue();
  const now = Date.now();
  const remaining: QueuedEvent[] = [];
  let sent = 0;

  for (const item of items) {
    if (new Date(item.next_attempt_at).getTime() > now) {
      remaining.push(item);
      continue;
    }
    try {
      await submitOne(item);
      sent += 1;
    } catch (err) {
      const attempts = item.attempts + 1;
      const next_attempt_at = new Date(
        Date.now() + backoffMs(attempts)
      ).toISOString();
      remaining.push({
        ...item,
        attempts,
        next_attempt_at,
        last_error: err instanceof Error ? err.message : "unknown",
      });
    }
  }

  await writeQueue(remaining);
  await setJSON(LAST_FLUSH_KEY, new Date().toISOString());
  return { sent, remaining: remaining.length };
}

export async function clearQueue(): Promise<void> {
  await writeQueue([]);
}

function base64ToBytes(b64: string): Uint8Array {
  // RN's global atob is available on all supported platforms.
  // We re-wrap the result as a Uint8Array for fetch().
  const globalAny = globalThis as unknown as { atob: (s: string) => string };
  const bin = globalAny.atob ? globalAny.atob(b64) : "";
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export const _platform = Platform.OS;
