// Background location: a thin API the UI can call without caring
// about which native plugin is doing the work.
//
// On a real device, the recommended setup is:
//   iOS:     react-native-background-geolocation (commercial) or
//            a custom solution using CLLocationManager + startMonitoringSignificantLocationChanges
//   Android: react-native-background-geolocation or
//            a foreground service with react-native-geolocation-service
//
// In the scaffold (and during dev), the wrapper falls back to a
// foreground-only polling loop using @react-native-community/geolocation.
// That means the watch runs only while the app is open. When the user
// backgrounds the app, the OS suspends JS and the watch stops. For a
// real deployment, wire up one of the native plugins and replace
// `startForegroundPolling` with the plugin's start API.

import { PermissionsAndroid, Platform } from "react-native";
import Geolocation from "@react-native-community/geolocation";

import { ensureLocationPermission } from "@/native/geolocation";
import type { WorkSite } from "@/types";

export type BackgroundArrivalHandler = (
  site: WorkSite,
  position: { lat: number; lng: number; accuracy_m: number; captured_at: string }
) => void;

export type BackgroundWatcher = {
  stop: () => void;
  isRunning: () => boolean;
};

let runningWatcher: BackgroundWatcher | null = null;

const ARRIVAL_RADIUS_BUFFER_M = 25; // shrink the geofence by 25m to reduce false triggers at the edge

/**
 * Start watching the employee's location. The callback fires when the
 * device position is within (radius - buffer) of any of the given
 * work sites.
 *
 * If the app is not granted background location, the watch only runs
 * while the app is in the foreground.
 */
export async function startBackgroundArrivalWatcher(
  sites: WorkSite[],
  onArrive: BackgroundArrivalHandler,
  options: { intervalMs?: number } = {}
): Promise<BackgroundWatcher> {
  if (runningWatcher) {
    return runningWatcher;
  }
  const granted = await ensureLocationPermission();
  if (!granted) {
    return { stop: () => {}, isRunning: () => false };
  }
  if (Platform.OS === "android") {
    await ensureBackgroundLocationAndroid();
  }

  const intervalMs = options.intervalMs ?? 60_000;
  const watcher = startForegroundPolling(sites, onArrive, intervalMs);
  runningWatcher = watcher;
  return watcher;
}

function startForegroundPolling(
  sites: WorkSite[],
  onArrive: BackgroundArrivalHandler,
  intervalMs: number
): BackgroundWatcher {
  const firedForSite = new Map<string, number>(); // site_id -> last_fired_at epoch
  const cooldownMs = 10 * 60 * 1000; // 10 min

  let active = true;
  let timer: ReturnType<typeof setInterval> | null = null;

  const tick = () => {
    if (!active) return;
    Geolocation.getCurrentPosition(
      (pos) => {
        if (!active) return;
        const here = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy_m: pos.coords.accuracy ?? 50,
          captured_at: new Date(pos.timestamp).toISOString(),
        };
        for (const site of sites) {
          if (site.status !== "active") continue;
          const d = haversineM(
            here.lat,
            here.lng,
            site.center_lat,
            site.center_lng
          );
          if (d <= site.radius_m - ARRIVAL_RADIUS_BUFFER_M) {
            const last = firedForSite.get(site.id) ?? 0;
            if (Date.now() - last < cooldownMs) continue;
            firedForSite.set(site.id, Date.now());
            onArrive(site, here);
          }
        }
      },
      () => {
        // ignore; tick will retry
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: intervalMs }
    );
  };

  // first tick soon
  setTimeout(tick, 1000);
  timer = setInterval(tick, intervalMs);

  return {
    stop() {
      active = false;
      if (timer) clearInterval(timer);
      runningWatcher = null;
    },
    isRunning() {
      return active;
    },
  };
}

async function ensureBackgroundLocationAndroid(): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    // On Android 10+ the user must grant "Allow all the time" for
    // background location. We prompt; if denied the polling still runs
    // while the app is foregrounded.
    await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION
    );
  } catch {
    // ignore
  }
}

function haversineM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = 6_371_000;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const dphi = ((lat2 - lat1) * Math.PI) / 180;
  const dlambda = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dphi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dlambda / 2) ** 2;
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Find the nearest site to the given position, if within its radius.
 * Returns null if no site is close enough.
 */
export function nearestSiteWithinRadius(
  sites: WorkSite[],
  position: { lat: number; lng: number }
): { site: WorkSite; distance_m: number } | null {
  let best: { site: WorkSite; distance_m: number } | null = null;
  for (const site of sites) {
    if (site.status !== "active") continue;
    const d = haversineM(position.lat, position.lng, site.center_lat, site.center_lng);
    if (d <= site.radius_m && (best == null || d < best.distance_m)) {
      best = { site, distance_m: d };
    }
  }
  return best;
}
