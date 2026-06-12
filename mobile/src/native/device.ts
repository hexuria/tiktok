// Lightweight device info + a basic mock-location check.
//
// Real impl should use:
//   - iOS: App Attest (DeviceCheck)
//   - Android: Play Integrity API + Settings.Secure.LOCATION_MODE
//     and PackageManager.checkPermission("android.permission.ACCESS_MOCK_LOCATION")
//
// For the scaffold we return conservative values so the rest of the flow
// works.

import { Platform } from "react-native";

export type DeviceInfo = {
  device_id: string;
  platform: "ios" | "android";
  os_version: string;
  app_version: string;
};

export type MockLocationSignal = {
  is_mock_location: boolean;
  developer_options_enabled: boolean;
  provider_name: string | null;
  risk_score: number;
};

export function getDeviceInfo(appVersion = "0.1.0"): DeviceInfo {
  return {
    device_id: `dev-${Platform.OS}-${Math.random().toString(36).slice(2, 10)}`,
    platform: Platform.OS as "ios" | "android",
    os_version: String(Platform.Version),
    app_version: appVersion,
  };
}

export async function detectMockLocation(): Promise<MockLocationSignal> {
  // Real impl: check developer options / known mock-location apps.
  // For the scaffold: return safe defaults.
  return {
    is_mock_location: false,
    developer_options_enabled: false,
    provider_name: null,
    risk_score: 0,
  };
}
