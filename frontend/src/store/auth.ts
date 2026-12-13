import { create } from "zustand";
import { api, ApiError } from "@/lib/api";
import { getSupabase } from "@/lib/supabase";
import type { User } from "@/lib/types";

type AuthState = {
  user: User | null;
  status: "loading" | "authed" | "guest";
  setUser: (user: User) => void;
  hydrate: () => Promise<string | null>;
  logout: () => Promise<void>;
};

export const useAuth = create<AuthState>((set) => ({
  user: null,
  status: "loading",

  setUser: (user) => set({ user }),

  hydrate: async () => {
    try {
      const { data, error } = await getSupabase().auth.getSession();
      if (error) throw error;
      if (!data.session) {
        set({ user: null, status: "guest" });
        return null;
      }
      const user = await api<User>("/auth/me");
      set({ user, status: "authed" });
      return null;
    } catch (cause) {
      set({ user: null, status: "guest" });
      if (cause instanceof ApiError && [401, 403].includes(cause.status)) {
        const { error: signOutError } = await getSupabase().auth.signOut();
        if (signOutError) return `${cause.message}; sign-out failed.`;
      }
      return cause instanceof ApiError || cause instanceof Error
        ? cause.message
        : "Could not verify beta access.";
    }
  },

  logout: async () => {
    const { error } = await getSupabase().auth.signOut();
    if (error) throw error;
    set({ user: null, status: "guest" });
  },
}));
