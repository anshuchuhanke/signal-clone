"use client";

import { useEffect, useRef } from "react";
import { TOKEN_KEY } from "@/lib/api";
import { useChats } from "@/store/chats";

function getWebSocketUrl(): string | null {
  const configuredUrl = process.env.NEXT_PUBLIC_WS_URL?.trim();
  const apiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  let url: URL | null = null;

  if (configuredUrl) {
    try {
      url = new URL(configuredUrl);
    } catch {
      console.warn("NEXT_PUBLIC_WS_URL is invalid; deriving the WebSocket URL from NEXT_PUBLIC_API_URL");
    }
  }

  const fromApiUrl = () => {
    if (!apiUrl) return null;
    try {
      const derived = new URL(apiUrl);
      derived.pathname = `${derived.pathname.replace(/\/api\/?$/, "")}/ws`;
      derived.search = "";
      derived.hash = "";
      return derived;
    } catch {
      return null;
    }
  };

  if (!url) url = fromApiUrl();
  if (!url) {
    console.error("Configure NEXT_PUBLIC_WS_URL or a valid NEXT_PUBLIC_API_URL");
    return null;
  }

  url.protocol = url.protocol === "https:" || url.protocol === "wss:" ? "wss:" : "ws:";
  if (
    typeof window !== "undefined" &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1" &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1")
  ) {
    url = fromApiUrl() ?? url;
    url.protocol = url.protocol === "https:" || url.protocol === "wss:" ? "wss:" : "ws:";
  }

  return `${url.origin}${url.pathname.replace(/\/$/, "")}`;
}

export function useSocket(enabled: boolean) {
  const loadChats = useChats((state) => state.load);
  const socketRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectDelay = 1000;

    const connect = () => {
      if (cancelled) return;
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token) {
        console.error("Cannot open the real-time connection: no saved session token");
        return;
      }
      const base = getWebSocketUrl();
      if (!base) return;
      const socket = new WebSocket(`${base}?token=${encodeURIComponent(token)}`);
      socketRef.current = socket;

      socket.onopen = () => {
        reconnectDelay = 1000;
        window.dispatchEvent(new Event("signal:presence-reset"));
      };
      socket.onmessage = (event) => {
        const payload = JSON.parse(event.data);
        window.dispatchEvent(new CustomEvent("signal:event", { detail: payload }));
        if (payload.type === "message.new") {
          void loadChats();
          const muted = localStorage.getItem(`signal_muted_${payload.data.conversation_id}`) === "true";
          if (!muted && (
            window.location.pathname !== `/chat/${payload.data.conversation_id}` ||
            document.visibilityState !== "visible"
          )) {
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
      socket.onerror = () => {
        console.warn("Signal real-time connection failed; reconnecting");
        socket.close();
      };
      socket.onclose = () => {
        if (socketRef.current === socket) socketRef.current = null;
        if (!cancelled && reconnectTimer === null) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connect();
          }, reconnectDelay);
          reconnectDelay = Math.min(reconnectDelay * 2, 30000);
        }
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
      if (reconnectTimer) clearTimeout(reconnectTimer);
      window.removeEventListener("signal:send", send);
      const socket = socketRef.current;
      socketRef.current = null;
      socket?.close();
    };
  }, [enabled, loadChats]);
}
