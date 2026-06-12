import { create } from "zustand";

import { setToken as setApiToken, apiPost } from "@/api";
import { clearToken as clearStorage } from "@/auth";
import type { User } from "@/types";

type AuthState = {
  user: User | null;
  token: string | null;
  loading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  hydrate: (token: string | null) => void;
};

export const useAuth = create<AuthState>((set) => ({
  user: null,
  token: null,
  loading: false,
  error: null,

  async login(email, password) {
    set({ loading: true, error: null });
    try {
      const resp = await apiPost<{ user: User; access_token: string }>(
        "/auth/login",
        { email, password }
      );
      setApiToken(resp.access_token);
      set({ user: resp.user, token: resp.access_token, loading: false });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : "Login failed",
        loading: false,
      });
      throw err;
    }
  },

  async logout() {
    await clearStorage();
    setApiToken(null);
    set({ user: null, token: null });
  },

  hydrate(token) {
    setApiToken(token);
    set({ token });
  },
}));
