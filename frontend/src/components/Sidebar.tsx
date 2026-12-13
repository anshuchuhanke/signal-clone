"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ellipsis, Search, SquarePen } from "lucide-react";
import Avatar from "@/components/Avatar";
import ReceiptIcon from "@/components/ReceiptIcon";
import NewChatDialog from "@/components/NewChatDialog";
import { api } from "@/lib/api";
import { useAuth } from "@/store/auth";
import { useChats } from "@/store/chats";
import { formatListTime } from "@/lib/format";
import type { Conversation, MessageSearchResult } from "@/lib/types";

// Direct chats show just the message. Groups prefix who said it ("Kai: ...").
function previewText(c: Conversation, myId?: number) {
  const m = c.last_message;
  if (!m) return "No messages yet";
  if (m.type === "image") return m.body ? `Photo: ${m.body}` : "Photo";
  if (m.type === "file") return m.body ? `Attachment: ${m.body}` : "Attachment";
  if (m.type === "audio") return m.body ? `Voice message: ${m.body}` : "Voice message";
  if (c.type === "direct" || m.type === "system") return m.body;
  const who = m.sender_id === myId ? "You" : m.sender_name?.split(" ")[0];
  return `${who}: ${m.body}`;
}

// The middle column: "Chats" title, search box, list of conversations.
export default function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { conversations, loaded, error, load } = useChats();
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [messageMatches, setMessageMatches] = useState<{
    query: string;
    list: MessageSearchResult[];
    error?: string;
  } | null>(null);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    const open = () => setNewChatOpen(true);
    window.addEventListener("signal:new-chat", open);
    return () => window.removeEventListener("signal:new-chat", open);
  }, []);

  const q = query.trim().toLowerCase();
  const visible = q ? conversations.filter((c) => c.name.toLowerCase().includes(q)) : conversations;
  const searchResults = messageMatches?.query === q ? messageMatches.list : [];

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      api<MessageSearchResult[]>(`/messages/search?q=${encodeURIComponent(trimmed)}`)
        .then((list) => !cancelled && setMessageMatches({ query: trimmed.toLowerCase(), list }))
        .catch(() => !cancelled && setMessageMatches({
          query: trimmed.toLowerCase(),
          list: [],
          error: "Could not search messages. Please try again.",
        }));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);
  const iconBtn = "flex h-10 w-10 items-center justify-center rounded-full hover:bg-[var(--hover)]";

  return (
    <div className="flex h-full flex-col">
      <div className="relative flex h-16 shrink-0 items-center pl-7 pr-4">
        <h1 className="flex-1 text-[22px] font-semibold">Chats</h1>
        <button className={iconBtn} aria-label="New chat" title="New chat" onClick={() => setNewChatOpen(true)}>
          <SquarePen size={22} strokeWidth={1.5} />
        </button>
        <button className={iconBtn} aria-label="More" onClick={() => setMenuOpen((o) => !o)}>
          <Ellipsis size={22} strokeWidth={1.5} />
        </button>
        {menuOpen && (
          <div className="absolute right-4 top-14 z-10 w-44 rounded-xl border border-[var(--border)] bg-[var(--bg)] py-1 shadow-lg">
            <Link
              href="/settings"
              onClick={() => setMenuOpen(false)}
              className="block px-4 py-2 text-sm hover:bg-[var(--hover)]"
            >
              Settings
            </Link>
            <button onClick={logout} className="w-full px-4 py-2 text-left text-sm hover:bg-[var(--hover)]">
              Log out
            </button>
          </div>
        )}
      </div>
      {newChatOpen && <NewChatDialog onClose={() => setNewChatOpen(false)} />}

      <div className="px-5 pb-3 pt-3">
        <div className="flex h-8 items-center gap-2 rounded-lg bg-[var(--input-bg)] px-3">
          <Search size={16} className="text-[var(--text-secondary)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            data-chat-search
            placeholder="Search"
            className="w-full bg-transparent text-sm outline-none placeholder:text-[var(--text-secondary)]"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3">
        {error && <p role="alert" className="px-3 py-4 text-sm text-red-600">{error}</p>}
        {q && searchResults.length > 0 && (
          <div className="mb-2">
            <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">Messages</p>
            {searchResults.map((result) => (
              <Link
                key={`${result.conversation_id}-${result.id}`}
                href={`/chat/${result.conversation_id}`}
                className="mb-1 block rounded-xl px-3 py-2 hover:bg-[var(--hover)]"
              >
                <p className="truncate text-sm font-medium">{result.conversation_name}</p>
                <p className="truncate text-xs text-[var(--text-secondary)]">
                  {result.sender_name}: {result.body}
                </p>
              </Link>
            ))}
          </div>
        )}
        {loaded && visible.length === 0 && searchResults.length === 0 && (
          <p className="px-6 py-10 text-center text-sm text-[var(--text-secondary)]">
            {q
              ? messageMatches?.query === q && messageMatches.error
                ? messageMatches.error
                : "No results found"
              : "No conversations yet"}
          </p>
        )}
        {visible.map((c) => {
          const active = pathname === `/chat/${c.id}`;
          const last = c.last_message;
          const mine = last && last.sender_id === user?.id && last.status;
          return (
            <Link
              key={c.id}
              href={`/chat/${c.id}`}
              className={`flex gap-3.5 rounded-xl p-3 ${active ? "bg-[var(--selected)]" : "hover:bg-[var(--hover)]"}`}
            >
              <Avatar name={c.name} src={c.avatar_url} group={c.type === "group"} size={56} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-base font-semibold">{c.name}</span>
                  <span className="shrink-0 text-[13px] text-[var(--text-secondary)]">
                    {last ? formatListTime(last.created_at) : ""}
                  </span>
                </div>
                <div className="mt-0.5 flex items-start justify-between gap-2">
                  <p className="line-clamp-2 text-[15px] leading-5 text-[var(--text-secondary)]">
                    {previewText(c, user?.id)}
                  </p>
                  {c.unread_count > 0 ? (
                    <span className="mt-0.5 flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--blue)] px-1.5 text-xs font-medium text-white">
                      {c.unread_count}
                    </span>
                  ) : (
                    mine && (
                      <span className="mt-0.5 shrink-0 text-[var(--text-secondary)]">
                        <ReceiptIcon
                          status={last.status!}
                          size={16}
                          bg={active ? "var(--selected)" : "var(--panel-bg)"}
                        />
                      </span>
                    )
                  )}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
