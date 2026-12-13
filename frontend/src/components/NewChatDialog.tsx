"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import Avatar from "@/components/Avatar";
import { ApiError, api } from "@/lib/api";
import type { Contact, User } from "@/lib/types";
import { useChats } from "@/store/chats";

type Props = { onClose: () => void };

export default function NewChatDialog({ onClose }: Props) {
  const router = useRouter();
  const loadChats = useChats((state) => state.load);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [results, setResults] = useState<User[]>([]);
  const [query, setQuery] = useState("");
  const [groupMode, setGroupMode] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Contact[]>("/contacts")
      .then(setContacts)
      .catch(() => setError("Could not load contacts."));
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      api<User[]>(`/users/search?q=${encodeURIComponent(trimmed)}`)
        .then((people) => !cancelled && setResults(people))
        .catch(() => !cancelled && setError("Could not search people."));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  const people = query.trim()
    ? results
    : contacts.map((contact) => contact.user);

  const startChat = async (person: User) => {
    setBusy(true);
    setError("");
    try {
      const conversation = await api<{ id: number }>("/conversations/direct", {
        method: "POST",
        body: JSON.stringify({ user_id: person.id }),
      });
      await loadChats();
      onClose();
      router.push(`/chat/${conversation.id}`);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not start this chat.");
    } finally {
      setBusy(false);
    }
  };

  const addContact = async (person: User) => {
    setError("");
    try {
      const contact = await api<Contact>("/contacts", {
        method: "POST",
        body: JSON.stringify({ user_id: person.id }),
      });
      setContacts((current) => [...current, contact]);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not add this contact.");
    }
  };

  const createGroup = async () => {
    if (!groupName.trim() || selected.length === 0) return;
    setBusy(true);
    setError("");
    try {
      const conversation = await api<{ id: number }>("/conversations/group", {
        method: "POST",
        body: JSON.stringify({ name: groupName.trim(), member_ids: selected }),
      });
      await loadChats();
      onClose();
      router.push(`/chat/${conversation.id}`);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not create this group.");
    } finally {
      setBusy(false);
    }
  };

  const isContact = (userId: number) => contacts.some((contact) => contact.user.id === userId);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-chat-title"
        className="flex max-h-[min(640px,90vh)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg)] shadow-xl"
      >
        <header className="flex items-center gap-3 border-b border-[var(--border)] px-5 py-4">
          <h2 id="new-chat-title" className="flex-1 text-lg font-semibold">
            {groupMode ? "Create group" : "New chat"}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 hover:bg-[var(--hover)]">
            <X size={20} />
          </button>
        </header>

        <div className="space-y-3 px-5 py-4">
          <div className="flex gap-2">
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name, username, or phone"
              className="h-10 min-w-0 flex-1 rounded-lg bg-[var(--input-bg)] px-3 text-sm outline-none"
            />
            <button
              type="button"
              onClick={() => setGroupMode((mode) => !mode)}
              className="rounded-lg border border-[var(--border)] px-3 text-sm hover:bg-[var(--hover)]"
            >
              {groupMode ? "Direct chat" : "New group"}
            </button>
          </div>
          {groupMode && (
            <input
              value={groupName}
              onChange={(event) => setGroupName(event.target.value)}
              maxLength={80}
              placeholder="Group name"
              className="h-10 w-full rounded-lg bg-[var(--input-bg)] px-3 text-sm outline-none"
            />
          )}
        </div>

        <div className="min-h-24 flex-1 overflow-y-auto px-3 pb-3">
          {people.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-[var(--text-secondary)]">
              {query.trim() ? "No people found" : "No contacts yet. Search for someone to get started."}
            </p>
          ) : people.map((person) => (
            <div key={person.id} className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-[var(--hover)]">
              {groupMode && (
                <input
                  type="checkbox"
                  aria-label={`Add ${person.display_name} to group`}
                  checked={selected.includes(person.id)}
                  onChange={() => setSelected((current) =>
                    current.includes(person.id)
                      ? current.filter((id) => id !== person.id)
                      : [...current, person.id]
                  )}
                  className="h-4 w-4 accent-[var(--blue)]"
                />
              )}
              <Avatar name={person.display_name} src={person.avatar_url} size={40} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{person.display_name}</p>
                <p className="truncate text-xs text-[var(--text-secondary)]">{person.username || person.phone}</p>
              </div>
              {groupMode ? null : (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void startChat(person)}
                    className="rounded-lg bg-[var(--blue)] px-3 py-2 text-sm text-white disabled:opacity-60"
                  >
                    Chat
                  </button>
                  {!isContact(person.id) && (
                    <button
                      type="button"
                      onClick={() => void addContact(person)}
                      className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm hover:bg-[var(--bg)]"
                    >
                      Add
                    </button>
                  )}
                </>
              )}
            </div>
          ))}
        </div>

        {error && <p role="alert" className="px-5 pb-2 text-sm text-red-600">{error}</p>}
        {groupMode && (
          <footer className="flex items-center justify-between border-t border-[var(--border)] px-5 py-4">
            <span className="text-sm text-[var(--text-secondary)]">{selected.length} selected</span>
            <button
              type="button"
              disabled={busy || !groupName.trim() || selected.length === 0}
              onClick={() => void createGroup()}
              className="rounded-lg bg-[var(--blue)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {busy ? "Creating…" : "Create group"}
            </button>
          </footer>
        )}
      </section>
    </div>
  );
}
