import { create } from "zustand";
import { api, TOKEN_KEY } from "@/lib/api";
import type { User } from "@/lib/types";

type AuthState = {
  user: User | null;
  status: "loading" | "authed" | "guest";
  setSession: (token: string, user: User) => void;
  hydrate: () => Promise<void>;
  logout: () => Promise<void>;
};

export const useAuth = create<AuthState>((set) => ({
  user: null,
  status: "loading",

  setSession: (token, user) => {
    localStorage.setItem(TOKEN_KEY, token);
    set({ user, status: "authed" });
  },

  // Runs on page load: if a token is saved, ask the server who we are.
  hydrate: async () => {
    if (!localStorage.getItem(TOKEN_KEY)) return set({ user: null, status: "guest" });
    try {
      const user = await api<User>("/auth/me");
      set({ user, status: "authed" });
    } catch {
      localStorage.removeItem(TOKEN_KEY); // token expired or invalid
      set({ user: null, status: "guest" });
    }
  },

  logout: async () => {
    try { await api("/auth/logout", { method: "POST" }); } catch {}
    localStorage.removeItem(TOKEN_KEY);
    set({ user: null, status: "guest" });
  },
}));