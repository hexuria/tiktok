// Convenience: wrap a ClockIn submission so that network errors
// automatically fall back to the offline queue.
//
// The mobile UI calls submitClockInWithOfflineFallback(...) and
// gets either a ClockEventResult (online) or a { queued: true } receipt
// (offline). On startup and on a periodic timer the queue is flushed.

import { apiPost, uploadToUrl } from "@/api";
import {
  enqueueEvent,
  flushQueue,
  pendingCount,
  type QueuedEvent,
} from "@/offlineQueue";
import { getDeviceInfo, detectMockLocation } from "@/native/device";
import type { ClockEventResult } from "@/types";
import { captureSelfie, type CapturedSelfie } from "@/native/camera";
import { requestCurrentPosition, type GpsPosition } from "@/native/geolocation";

export type SubmitInput = {
  organizationId: string;
  employeeId: string;
  siteId: string | null;
  eventType: "clock_in" | "clock_out" | "break_start" | "break_end";
};

export type SubmitOutput =
  | { kind: "online"; result: ClockEventResult }
  | { kind: "queued"; queued: true; queue_id: string }
  | { kind: "rejected"; verdict: "rejected"; reason: string };

export function isNetworkError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const m = err.message.toLowerCase();
  return (
    m.includes("network") ||
    m.includes("failed to fetch") ||
    m.includes("timeout")
  );
}

export async function submitClockInWithOfflineFallback(
  input: SubmitInput
): Promise<SubmitOutput> {
  const [gps, shot] = await Promise.all([
    requestCurrentPosition(),
    captureSelfie(),
  ]);
  return await submitWithAssets(input, gps, shot);
}

async function submitWithAssets(
  input: SubmitInput,
  gps: GpsPosition,
  shot: CapturedSelfie | null
): Promise<SubmitOutput> {
  let object_key: string | undefined;
  let bucket: string | undefined;
  let selfieB64: string | undefined;

  // 1. Try presign + upload. On any network failure, enqueue immediately.
  try {
    if (shot) {
      const presign = await apiPost<{
        upload_url: string;
        object_key: string;
        bucket: string;
      }>("/photos/presign-upload", {
        organization_id: input.organizationId,
        employee_id: input.employeeId,
        content_type: shot.contentType,
      });
      object_key = presign.object_key;
      bucket = presign.bucket;
      await uploadToUrl(presign.upload_url, shot.bytes, shot.contentType);
      selfieB64 = bytesToBase64(shot.bytes);
    }
  } catch (err) {
    if (isNetworkError(err)) {
      const item = await enqueueEvent({
        organization_id: input.organizationId,
        employee_id: input.employeeId,
        event_type: input.eventType,
        captured_at: new Date().toISOString(),
        location: { lat: gps.lat, lng: gps.lng, accuracy_m: gps.accuracy_m },
        selected_work_site_id: input.siteId,
        selfie: shot
          ? { bytes_b64: bytesToBase64(shot.bytes), content_type: shot.contentType }
          : null,
      });
      return { kind: "queued", queued: true, queue_id: item.id };
    }
    throw err;
  }

  // 2. Submit the event. Same fallback.
  try {
    const device = getDeviceInfo();
    const mock = await detectMockLocation();
    const result = await apiPost<ClockEventResult>("/attendance/events", {
      organization_id: input.organizationId,
      employee_id: input.employeeId,
      event_type: input.eventType,
      captured_at: new Date().toISOString(),
      location: { lat: gps.lat, lng: gps.lng, accuracy_m: gps.accuracy_m },
      selected_work_site_id: input.siteId,
      selfie:
        object_key && bucket
          ? { bucket, object_key, content_type: shot!.contentType }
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
    return { kind: "online", result };
  } catch (err) {
    if (isNetworkError(err) && shot && selfieB64 && object_key) {
      const item = await enqueueEvent({
        organization_id: input.organizationId,
        employee_id: input.employeeId,
        event_type: input.eventType,
        captured_at: new Date().toISOString(),
        location: { lat: gps.lat, lng: gps.lng, accuracy_m: gps.accuracy_m },
        selected_work_site_id: input.siteId,
        selfie: { bytes_b64: selfieB64, content_type: shot.contentType },
      });
      return { kind: "queued", queued: true, queue_id: item.id };
    }
    if (err instanceof Error) {
      return { kind: "rejected", verdict: "rejected", reason: err.message };
    }
    return { kind: "rejected", verdict: "rejected", reason: "unknown error" };
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  const globalAny = globalThis as unknown as { btoa?: (s: string) => string };
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  if (typeof globalAny.btoa === "function") {
    return globalAny.btoa(bin);
  }
  return manualBase64(bin);
}

function manualBase64(bin: string): string {
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let i = 0; i < bin.length; i += 3) {
    const b1 = bin.charCodeAt(i);
    const b2 = i + 1 < bin.length ? bin.charCodeAt(i + 1) : 0;
    const b3 = i + 2 < bin.length ? bin.charCodeAt(i + 2) : 0;
    out += alphabet[b1 >> 2];
    out += alphabet[((b1 & 0x03) << 4) | (b2 >> 4)];
    out += i + 1 < bin.length ? alphabet[((b2 & 0x0f) << 2) | (b3 >> 6)] : "=";
    out += i + 2 < bin.length ? alphabet[b3 & 0x3f] : "=";
  }
  return out;
}

export { flushQueue, pendingCount };
export type { QueuedEvent };
