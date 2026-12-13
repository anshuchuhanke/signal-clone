"use client";

import { useEffect, useRef } from "react";
import { getSupabase } from "@/lib/supabase";
import { useChats } from "@/store/chats";

export function useSocket(enabled: boolean) {
  const loadChats = useChats((state) => state.load);
  const socketRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout>;

    const connect = async () => {
      const { data, error } = await getSupabase().auth.getSession();
      if (error || cancelled) return;
      const token = data.session?.access_token;
      if (!token) return;
      const base = process.env.NEXT_PUBLIC_WS_URL;
      if (!base) return;
      const socket = new WebSocket(`${base}?token=${encodeURIComponent(token)}`);
      socketRef.current = socket;

      socket.onmessage = (event) => {
        const payload = JSON.parse(event.data);
        window.dispatchEvent(new CustomEvent("signal:event", { detail: payload }));
        if (payload.type === "message.new") {
          void loadChats();
          if (
            window.location.pathname !== `/chat/${payload.data.conversation_id}` ||
            document.visibilityState !== "visible"
          ) {
            window.dispatchEvent(new CustomEvent("signal:toast", {
              detail: { message: `New message from ${payload.data.sender_name ?? "someone"}` },
            }));
          }
          socket.send(JSON.stringify({
            type: "message.delivered",
            data: { message_id: payload.data.id },
          }));
        }
        if (
          payload.type === "message.status" ||
          payload.type === "group.updated" ||
          payload.type === "conversation.updated"
        ) void loadChats();
      };
      socket.onclose = () => {
        if (!cancelled) reconnectTimer = setTimeout(connect, 2000);
      };
    };

    const send = (event: Event) => {
      const payload = (event as CustomEvent).detail;
      if (socketRef.current?.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify(payload));
      }
    };
    window.addEventListener("signal:send", send);
    connect();
    return () => {
      cancelled = true;
      clearTimeout(reconnectTimer);
      window.removeEventListener("signal:send", send);
      socketRef.current?.close();
    };
  }, [enabled, loadChats]);
}
