"use client";

import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useParams } from "next/navigation";
import ChatHeader from "@/components/ChatHeader";
import ChatMenu from "@/components/ChatMenu";
import Composer from "@/components/Composer";
import GroupInfoPanel from "@/components/GroupInfoPanel";
import MessageBubble from "@/components/MessageBubble";
import { api } from "@/lib/api";
import { dayKey, formatDay, formatListTime, parseUtc } from "@/lib/format";
import type { Attachment, Message } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useChats } from "@/store/chats";

const RUN_GAP_MS = 3 * 60_000; // bubbles from one sender within 3 min are grouped tightly

function subscribeToMuteChanges(onChange: () => void) {
  const notify = () => onChange();
  window.addEventListener("storage", notify);
  window.addEventListener("signal:mute-change", notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener("signal:mute-change", notify);
  };
}

export default function ChatPageClient() {
  const { id } = useParams<{ id: string }>();
  const me = useAuth((s) => s.user);
  // The sidebar already loaded the chat list, so the header reads it from the store.
  const conv = useChats((s) => s.conversations.find((c) => c.id === Number(id)));
  const loadChats = useChats((s) => s.load);

  // We remember WHICH chat the messages belong to. If the URL changed to another chat,
  // `messages` becomes null (= loading) without calling setState inside an effect.
  const [loaded, setLoaded] = useState<{ id: string; list: Message[] } | null>(null);
  const [typingState, setTypingState] = useState<{ conversationId: number; active: boolean } | null>(null);
  const [presence, setPresence] = useState<Record<number, { online: boolean; lastSeenAt?: string }>>({});
  const [groupInfoFor, setGroupInfoFor] = useState<string | null>(null);
  const [chatMenuFor, setChatMenuFor] = useState<string | null>(null);
  const groupInfoOpen = groupInfoFor === id;
  const chatMenuOpen = chatMenuFor === id;
  const muted = useSyncExternalStore(
    subscribeToMuteChanges,
    () => localStorage.getItem(`signal_muted_${id}`) === "true",
    () => false,
  );
  const [replyTarget, setReplyTarget] = useState<{ conversationId: number; message: Message } | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [chatError, setChatError] = useState("");
  const messages = loaded?.id === id ? loaded.list : null;
  const activeReply = replyTarget?.conversationId === Number(id) ? replyTarget.message : null;
  const typing = typingState?.conversationId === Number(id) && typingState.active;
  const bottomRef = useRef<HTMLDivElement>(null);
  const messageListRef = useRef<HTMLDivElement>(null);
  const preserveScroll = useRef<{ height: number; top: number } | null>(null);
  const tempIdRef = useRef(-1);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load messages whenever the chat in the URL changes, then mark it read.
  useEffect(() => {
    let cancelled = false;
    api<Message[]>(`/conversations/${id}/messages?limit=50`)
      .then((list) => {
        if (cancelled) return;
        setChatError("");
        setHasMore(list.length === 50);
        setLoaded({ id, list });
      })
      .catch((cause) => {
        if (cancelled) return;
        setChatError(cause instanceof Error ? cause.message : "Could not load messages.");
        setLoaded({ id, list: [] });
      });
    const markRead = () => {
      if (document.visibilityState !== "visible") return;
      api(`/conversations/${id}/read`, { method: "POST" })
        .then(() => loadChats())
        .catch((cause) => setChatError(cause instanceof Error ? cause.message : "Could not mark messages read."));
    };
    markRead();
    document.addEventListener("visibilitychange", markRead);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", markRead);
    };
  }, [id, loadChats]);

  useEffect(() => {
    if (preserveScroll.current && messageListRef.current) {
      const { height, top } = preserveScroll.current;
      messageListRef.current.scrollTop = top + messageListRef.current.scrollHeight - height;
      preserveScroll.current = null;
    } else {
      bottomRef.current?.scrollIntoView();
    }
  }, [messages]);

  useEffect(() => {
    const refresh = (event: Event) => {
      const payload = (event as CustomEvent).detail as {
        type?: string;
        data?: {
          id?: number;
          conversation_id?: number;
          status?: Message["status"];
          typing?: boolean;
          user_id?: number;
          online?: boolean;
          last_seen_at?: string;
        };
      };
      if (payload.type === "message.new" && payload.data?.conversation_id === Number(id)) {
        api<Message[]>(`/conversations/${id}/messages?limit=50`)
          .then((list) => {
            setChatError("");
            setHasMore(list.length === 50);
            setLoaded({ id, list });
            if (document.visibilityState === "visible") {
              return api(`/conversations/${id}/read`, { method: "POST" }).then(() => loadChats());
            }
          })
          .catch((cause) => setChatError(cause instanceof Error ? cause.message : "Could not refresh messages."));
      } else if (payload.type === "message.status" && payload.data?.conversation_id === Number(id)) {
        setLoaded((current) => current?.id === id
          ? {
              id,
              list: current.list.map((message) =>
                message.id === payload.data?.id
                  ? { ...message, status: payload.data.status ?? message.status }
                  : message
              ),
            }
          : current);
      } else if (payload.type === "typing" && payload.data?.conversation_id === Number(id)) {
        setTypingState({
          conversationId: Number(id),
          active: payload.data.user_id !== me?.id && (payload.data.typing ?? false),
        });
      } else if (payload.type === "presence" && typeof payload.data?.user_id === "number") {
        const presenceUserId = payload.data.user_id;
        const online = payload.data.online ?? false;
        const lastSeenAt = payload.data.last_seen_at;
        setPresence((current) => ({
          ...current,
          [presenceUserId]: { online, lastSeenAt },
        }));
      } else if (
        (payload.type === "reaction" || payload.type === "message.deleted") &&
        payload.data?.conversation_id === Number(id)
      ) {
        api<Message[]>(`/conversations/${id}/messages`)
          .then((list) => {
            setHasMore(list.length === 50);
            setLoaded({ id, list });
          })
          .catch((cause) => setChatError(cause instanceof Error ? cause.message : "Could not refresh messages."));
        void loadChats();
      }
    };
    window.addEventListener("signal:event", refresh);
    return () => window.removeEventListener("signal:event", refresh);
  }, [id, loadChats, me?.id]);

  useEffect(() => {
    const resetPresence = () => setPresence({});
    window.addEventListener("signal:presence-reset", resetPresence);
    return () => window.removeEventListener("signal:presence-reset", resetPresence);
  }, []);

  const loadOlder = async () => {
    if (!messages?.length || !hasMore || loadingOlder || !messageListRef.current) return;
    const container = messageListRef.current;
    preserveScroll.current = { height: container.scrollHeight, top: container.scrollTop };
    setLoadingOlder(true);
    try {
      const older = await api<Message[]>(
        `/conversations/${id}/messages?before=${messages[0].id}&limit=50`
      );
      setHasMore(older.length === 50);
      setLoaded((current) => current?.id === id
        ? { id, list: [...older, ...current.list] }
        : current);
    } catch (cause) {
      preserveScroll.current = null;
      setChatError(cause instanceof Error ? cause.message : "Could not load older messages.");
    } finally {
      setLoadingOlder(false);
    }
  };

  const sendMessage = async (body: string, replyToId?: number) => {
    const tempId = tempIdRef.current--;
    const temp: Message = {
      id: tempId,
      conversation_id: Number(id),
      sender_id: me?.id ?? 0,
      sender_name: me?.display_name ?? null,
      body,
      type: "text",
      reply_to_id: replyToId ?? null,
      created_at: new Date().toISOString(),
      status: "sending",
    };
    setLoaded((current) => {
      const currentList = current?.id === id ? current.list : [];
      return { id, list: [...currentList, temp] };
    });

    try {
      const sent = await api<Message>(`/conversations/${id}/messages`, {
        method: "POST",
        body: JSON.stringify({ body, reply_to_id: replyToId ?? null }),
      });
      setLoaded((current) => {
        if (current?.id !== id) return current;
        return { id, list: current.list.map((m) => (m.id === tempId ? sent : m)) };
      });
      await loadChats();
    } catch (error) {
      setLoaded((current) => {
        if (current?.id !== id) return current;
        return { id, list: current.list.filter((m) => m.id !== tempId) };
      });
      throw error;
    }
  };

  const sendAttachment = async (file: File, caption: string, replyToId?: number) => {
    const type = file.type.startsWith("image/")
      ? "image"
      : file.type.startsWith("audio/")
        ? "audio"
        : "file";
    const tempId = tempIdRef.current--;
    const temp: Message = {
      id: tempId,
      conversation_id: Number(id),
      sender_id: me?.id ?? 0,
      sender_name: me?.display_name ?? null,
      body: caption,
      type,
      reply_to_id: replyToId ?? null,
      created_at: new Date().toISOString(),
      attachment: null,
      status: "sending",
    };
    setLoaded((current) => ({
      id,
      list: [...(current?.id === id ? current.list : []), temp],
    }));

    try {
      const form = new FormData();
      form.append("file", file);
      const attachment = await api<Attachment>("/upload", { method: "POST", body: form });
      const sent = await api<Message>(`/conversations/${id}/messages`, {
        method: "POST",
        body: JSON.stringify({ body: caption, type, reply_to_id: replyToId ?? null, attachment }),
      });
      setLoaded((current) => current?.id === id
        ? { id, list: current.list.map((message) => message.id === tempId ? sent : message) }
        : current);
      await loadChats();
    } catch (error) {
      setLoaded((current) => current?.id === id
        ? { id, list: current.list.filter((message) => message.id !== tempId) }
        : current);
      throw error;
    }
  };

  const reactToMessage = async (message: Message, emoji: string) => {
    const existing = message.reactions?.find((reaction) => reaction.reacted_by_me);
    if (existing?.emoji === emoji) {
      await api(`/messages/${message.id}/reactions`, { method: "DELETE" });
    } else {
      await api(`/messages/${message.id}/reactions`, {
        method: "POST",
        body: JSON.stringify({ emoji }),
      });
    }
    const list = await api<Message[]>(`/conversations/${id}/messages`);
    setLoaded({ id, list });
  };

  const deleteMessage = async (message: Message) => {
    if (!window.confirm("Delete this message?")) return;
    await api(`/messages/${message.id}`, { method: "DELETE" });
    const list = await api<Message[]>(`/conversations/${id}/messages`);
    setLoaded({ id, list });
    await loadChats();
  };

  const sendTyping = (active: boolean) => {
    if (typingTimer.current) clearTimeout(typingTimer.current);
    window.dispatchEvent(new CustomEvent("signal:send", {
      detail: {
        type: active ? "typing.start" : "typing.stop",
        data: { conversation_id: Number(id) },
      },
    }));
    if (active) {
      typingTimer.current = setTimeout(() => {
        window.dispatchEvent(new CustomEvent("signal:send", {
          detail: { type: "typing.stop", data: { conversation_id: Number(id) } },
        }));
      }, 1000);
    }
  };

  const group = conv?.type === "group";
  const otherUser = conv?.other_user;
  const otherPresence = otherUser ? presence[otherUser.id] : undefined;
  const status = group
    ? `${conv?.member_count ?? 0} members`
    : otherUser
      ? otherPresence?.online
        ? "online"
        : `last seen ${formatListTime(otherPresence?.lastSeenAt ?? otherUser.last_seen_at)}`
      : undefined;

  const openInfo = () => {
    setChatMenuFor(null);
    setGroupInfoFor(id);
  };
  const toggleMute = () => {
    localStorage.setItem(`signal_muted_${id}`, String(!muted));
    window.dispatchEvent(new Event("signal:mute-change"));
  };

  if (groupInfoOpen) {
    return (
      <GroupInfoPanel
        key={id}
        conversationId={Number(id)}
        group={!!group}
        muted={muted}
        onToggleMute={toggleMute}
        onClose={() => setGroupInfoFor(null)}
      />
    );
  }

  return (
    <>
      <div className="relative z-20 shrink-0">
        <ChatHeader
          name={conv?.name ?? ""}
          avatar={conv?.avatar_url}
          group={group}
          typing={typing}
          status={status}
          onTitleClick={conv ? openInfo : undefined}
          onMore={() => setChatMenuFor(chatMenuOpen ? null : id)}
        />
        {chatMenuOpen && (
          <ChatMenu
            group={!!group}
            muted={muted}
            onClose={() => setChatMenuFor(null)}
            onMute={toggleMute}
            onOpenInfo={openInfo}
          />
        )}
      </div>

      <div
        ref={messageListRef}
        onScroll={(event) => {
          if (event.currentTarget.scrollTop < 80) void loadOlder();
        }}
        className="flex-1 overflow-y-auto px-4 pb-2"
      >
        <p className="my-3 text-center text-xs text-[var(--text-secondary)]">
          Demo note: messages are not end-to-end encrypted.
        </p>
        {loadingOlder && <p className="py-2 text-center text-xs text-[var(--text-secondary)]">Loading older messages…</p>}
        {chatError && <p role="alert" className="py-2 text-center text-sm text-red-600">{chatError}</p>}
        {!loadingOlder && hasMore && (
          <button onClick={() => void loadOlder()} className="my-2 w-full text-center text-xs text-[var(--blue)]">
            Load older messages
          </button>
        )}
        {messages === null && <p className="py-10 text-center text-sm text-[var(--text-secondary)]">Loading…</p>}
        {messages?.length === 0 && (
          <p className="py-10 text-center text-sm text-[var(--text-secondary)]">No messages yet. Say hi!</p>
        )}

        {messages?.map((m, i) => {
          const prev = messages[i - 1];
          const next = messages[i + 1];
          const sameRun = (a?: Message, b?: Message) =>
            !!a && !!b && a.type !== "system" && b.type !== "system" && a.sender_id === b.sender_id &&
            Math.abs(parseUtc(b.created_at).getTime() - parseUtc(a.created_at).getTime()) < RUN_GAP_MS;
          const newDay = !prev || dayKey(prev.created_at) !== dayKey(m.created_at);

          return (
            <Fragment key={m.id}>
              {newDay && (
                <p className="my-4 text-center text-[13px] text-[var(--text-secondary)]">{formatDay(m.created_at)}</p>
              )}
              <MessageBubble
                msg={m}
                mine={m.sender_id === me?.id}
                group={!!group}
                tight={!newDay && sameRun(prev, m)}
                showName={!sameRun(prev, m) || newDay}
                showAvatar={!sameRun(m, next)}
                replyPreview={m.reply_to_id
                  ? (() => {
                      const replied = messages.find((item) => item.id === m.reply_to_id);
                      return replied
                        ? { sender_name: replied.sender_name, body: replied.body || "Attachment" }
                        : null;
                    })()
                  : null}
                onReply={(message) => setReplyTarget({ conversationId: Number(id), message })}
                onReact={(message, emoji) => {
                  void reactToMessage(message, emoji).catch((cause) =>
                    setChatError(cause instanceof Error ? cause.message : "Could not add reaction.")
                  );
                }}
                onDelete={(message) => {
                  void deleteMessage(message).catch((cause) =>
                    setChatError(cause instanceof Error ? cause.message : "Could not delete message.")
                  );
                }}
              />
            </Fragment>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <Composer
        onSend={sendMessage}
        onAttachment={sendAttachment}
        onTyping={sendTyping}
        replyTo={activeReply
          ? {
              id: activeReply.id,
              sender_name: activeReply.sender_name,
              body: activeReply.body || "Attachment",
            }
          : null}
        onCancelReply={() => setReplyTarget(null)}
      />
    </>
  );
}
