// Auth token storage.
//
// On a real device, use react-native-keychain to keep the JWT in the
// platform secure keystore (Keychain on iOS, EncryptedSharedPreferences
// on Android). During development / in a Node-only typecheck, we fall
// back to a simple in-memory store so the rest of the app still typechecks.

import * as Keychain from "react-native-keychain";

const KEYCHAIN_SERVICE = "tiktok-attendance-token";
const KEYCHAIN_ACCOUNT = "default";

let memoryToken: string | null = null;

export async function loadToken(): Promise<string | null> {
  if (memoryToken) {
    return memoryToken;
  }
  try {
    const creds = await Keychain.getGenericPassword(KEYCHAIN_SERVICE);
    if (creds && creds.password) {
      memoryToken = creds.password;
      return creds.password;
    }
  } catch {
    // keychain unavailable in this environment
  }
  return null;
}

export async function saveToken(token: string): Promise<void> {
  memoryToken = token;
  try {
    await Keychain.setGenericPassword(KEYCHAIN_ACCOUNT, token, {
      service: KEYCHAIN_SERVICE,
    });
  } catch {
    // ignore in dev
  }
}

export async function clearToken(): Promise<void> {
  memoryToken = null;
  try {
    await Keychain.resetGenericPassword({ service: KEYCHAIN_SERVICE });
  } catch {
    // ignore
  }
}
