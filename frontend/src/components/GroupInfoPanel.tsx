"use client";

import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import Avatar from "@/components/Avatar";
import { ApiError, api } from "@/lib/api";
import type { GroupMember, User } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useChats } from "@/store/chats";

type Props = { conversationId: number; group?: boolean; onClose: () => void };

export default function GroupInfoPanel({ conversationId, group = true, onClose }: Props) {
  const me = useAuth((state) => state.user);
  const loadChats = useChats((state) => state.load);
  const conversation = useChats((state) =>
    state.conversations.find((item) => item.id === conversationId)
  );
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<User[]>([]);
  const [name, setName] = useState(conversation?.name ?? "");
  const [timer, setTimer] = useState(String(conversation?.disappearing_timer ?? 0));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadMembers = useCallback(async () => {
    try {
      setMembers(await api<GroupMember[]>(`/conversations/${conversationId}/members`));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not load group members.");
    }
  }, [conversationId]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  useEffect(() => {
    if (!group) return;
    let cancelled = false;
    api<GroupMember[]>(`/conversations/${conversationId}/members`)
      .then((people) => !cancelled && setMembers(people))
      .catch((cause) => !cancelled && setError(
        cause instanceof ApiError ? cause.message : "Could not load group members."
      ));
    const refresh = (event: Event) => {
      const payload = (event as CustomEvent).detail as {
        type?: string;
        data?: { conversation_id?: number };
      };
      if (payload.type === "group.updated" && payload.data?.conversation_id === conversationId) {
        void loadMembers();
        void loadChats();
      }
    };
    window.addEventListener("signal:event", refresh);
    return () => {
      cancelled = true;
      window.removeEventListener("signal:event", refresh);
    };
  }, [conversationId, group, loadChats, loadMembers]);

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

  const myRole = members.find((member) => member.user.id === me?.id)?.role;
  const isAdmin = myRole === "admin";
  const visibleResults = query.trim() ? results : [];

  const rename = async () => {
    setBusy(true);
    setError("");
    try {
      await api(`/conversations/${conversationId}`, {
        method: "PATCH",
        body: JSON.stringify({ name }),
      });
      await Promise.all([loadMembers(), loadChats()]);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not update the group.");
    } finally {
      setBusy(false);
    }
  };

  const addMember = async (person: User) => {
    setBusy(true);
    setError("");
    try {
      await api(`/conversations/${conversationId}/members`, {
        method: "POST",
        body: JSON.stringify({ user_ids: [person.id] }),
      });
      setQuery("");
      setResults([]);
      await Promise.all([loadMembers(), loadChats()]);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not add this member.");
    } finally {
      setBusy(false);
    }
  };

  const removeMember = async (member: GroupMember) => {
    setBusy(true);
    setError("");
    try {
      await api(`/conversations/${conversationId}/members/${member.user.id}`, { method: "DELETE" });
      await Promise.all([loadMembers(), loadChats()]);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not remove this member.");
    } finally {
      setBusy(false);
    }
  };

  const updateTimer = async (value: string) => {
    const previous = timer;
    setTimer(value);
    setError("");
    try {
      await api(`/conversations/${conversationId}`, {
        method: "PATCH",
        body: JSON.stringify({ disappearing_timer: Number(value) || null }),
      });
      await loadChats();
    } catch (cause) {
      setTimer(previous);
      setError(cause instanceof ApiError ? cause.message : "Could not update disappearing messages.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex justify-end bg-black/40"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="group-info-title"
        className="flex h-full w-full max-w-md flex-col border-l border-[var(--border)] bg-[var(--bg)] shadow-xl"
      >
        <header className="flex items-center border-b border-[var(--border)] px-5 py-4">
          <h2 id="group-info-title" className="flex-1 text-lg font-semibold">
            {group ? "Group details" : "Conversation settings"}
          </h2>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-2 hover:bg-[var(--hover)]">
            <X size={20} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5">
          {group && isAdmin && (
            <div className="mb-6">
              <label className="block text-sm font-medium">
                Group name
                <div className="mt-2 flex gap-2">
                  <input
                    value={name}
                    maxLength={80}
                    onChange={(event) => setName(event.target.value)}
                    className="h-10 min-w-0 flex-1 rounded-lg bg-[var(--input-bg)] px-3 outline-none"
                  />
                  <button
                    disabled={busy || !name.trim()}
                    onClick={() => void rename()}
                    className="rounded-lg bg-[var(--blue)] px-3 text-sm text-white disabled:opacity-60"
                  >
                    Save
                  </button>
                </div>
              </label>
            </div>
          )}

          {group && (
            <>
              <h3 className="mb-3 text-sm font-semibold">Members ({members.length})</h3>
              <div className="space-y-1">
                {members.map((member) => (
              <div key={member.user.id} className="flex items-center gap-3 rounded-xl px-2 py-2">
                <Avatar name={member.user.display_name} src={member.user.avatar_url} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {member.user.display_name}{member.user.id === me?.id ? " (you)" : ""}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">{member.role}</p>
                </div>
                {isAdmin && member.user.id !== me?.id && (
                  <button
                    disabled={busy}
                    onClick={() => void removeMember(member)}
                    className="rounded-lg px-2 py-1 text-xs text-red-600 hover:bg-[var(--hover)] disabled:opacity-60"
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
              </div>
            </>
          )}

          <div className={`${group ? "mt-6 border-t border-[var(--border)] pt-5" : ""}`}>
            <label className="block text-sm font-semibold">
              Disappearing messages
              <select
                value={timer}
                onChange={(event) => void updateTimer(event.target.value)}
                className="mt-2 h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-sm font-normal"
              >
                <option value="0">Off</option>
                <option value="30">After 30 seconds</option>
                <option value="300">After 5 minutes</option>
                <option value="3600">After 1 hour</option>
                <option value="86400">After 1 day</option>
                <option value="604800">After 1 week</option>
              </select>
            </label>
          </div>

          {group && isAdmin && (
            <div className="mt-6 border-t border-[var(--border)] pt-5">
              <h3 className="mb-2 text-sm font-semibold">Add members</h3>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search people"
                className="h-10 w-full rounded-lg bg-[var(--input-bg)] px-3 text-sm outline-none"
              />
              {visibleResults.map((person) => (
                <button
                  key={person.id}
                  disabled={busy || members.some((member) => member.user.id === person.id)}
                  onClick={() => void addMember(person)}
                  className="mt-2 flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-[var(--hover)] disabled:opacity-50"
                >
                  <Avatar name={person.display_name} src={person.avatar_url} size={32} />
                  <span className="flex-1 truncate text-sm">{person.display_name}</span>
                  <span className="text-xs text-[var(--blue)]">
                    {members.some((member) => member.user.id === person.id) ? "Added" : "Add"}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        {error && <p role="alert" className="border-t border-[var(--border)] px-5 py-3 text-sm text-red-600">{error}</p>}
      </section>
    </div>
  );
}
