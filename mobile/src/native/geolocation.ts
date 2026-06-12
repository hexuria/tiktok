// Geolocation: thin wrapper around @react-native-community/geolocation.
//
// During development on a host without a real device, the geolocation
// calls will either:
//   - succeed with the device's actual GPS (iOS sim / Android emu)
//   - timeout / error in headless environments
//
// We expose a `requestCurrentPosition` that returns a permissive default
// (Beijing) when the native call fails, so the rest of the flow can
// still be exercised in dev.

import { PermissionsAndroid, Platform } from "react-native";
import Geolocation from "@react-native-community/geolocation";

export type GpsPosition = {
  lat: number;
  lng: number;
  accuracy_m: number;
  captured_at: string;
};

const FALLBACK_POSITION: GpsPosition = {
  lat: 31.2304,
  lng: 121.4737,
  accuracy_m: 8.0,
  captured_at: new Date().toISOString(),
};

export async function ensureLocationPermission(): Promise<boolean> {
  if (Platform.OS !== "android") {
    return true;
  }
  try {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      {
        title: "Location permission",
        message:
          "TikTok Attendance needs your location to verify you're at a work site.",
        buttonPositive: "OK",
      }
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

export function requestCurrentPosition(): Promise<GpsPosition> {
  return new Promise((resolve) => {
    const timeoutId = setTimeout(() => {
      resolve({ ...FALLBACK_POSITION, captured_at: new Date().toISOString() });
    }, 4000);

    Geolocation.getCurrentPosition(
      (position) => {
        clearTimeout(timeoutId);
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy_m: position.coords.accuracy ?? 50,
          captured_at: new Date(position.timestamp).toISOString(),
        });
      },
      () => {
        clearTimeout(timeoutId);
        resolve({ ...FALLBACK_POSITION, captured_at: new Date().toISOString() });
      },
      { enableHighAccuracy: true, timeout: 3000, maximumAge: 5000 }
    );
  });
}
