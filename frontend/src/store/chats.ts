import { create } from "zustand";
import { api } from "@/lib/api";
import type { Conversation } from "@/lib/types";

type ChatsState = {
  conversations: Conversation[];
  loaded: boolean;
  error: string | null;
  load: () => Promise<void>;
};

// The sidebar fills this; the chat header and the nav-rail unread badge read it.
export const useChats = create<ChatsState>((set) => ({
  conversations: [],
  loaded: false,
  error: null,
  load: async () => {
    try {
      const conversations = await api<Conversation[]>("/conversations");
      set({ conversations, loaded: true, error: null });
    } catch (cause) {
      set({
        loaded: true,
        error: cause instanceof Error ? cause.message : "Could not load conversations.",
      });
    }
  },
}));
