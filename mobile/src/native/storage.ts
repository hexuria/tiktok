// Lightweight AsyncStorage wrapper with a typed get/set API.
//
// On a real device, AsyncStorage persists to:
//   - iOS: a per-app folder in the app sandbox
//   - Android: SharedPreferences (xml file)
//
// In headless test envs the call will throw; callers should catch.

import AsyncStorage from "@react-native-async-storage/async-storage";

export async function getString(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function setString(key: string, value: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key, value);
  } catch {
    // ignore in dev
  }
}

export async function removeKey(key: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export async function getJSON<T>(key: string): Promise<T | null> {
  const raw = await getString(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function setJSON<T>(key: string, value: T): Promise<void> {
  await setString(key, JSON.stringify(value));
}
