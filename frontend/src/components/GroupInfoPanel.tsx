"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Ban,
  Bell,
  Camera,
  ChevronDown,
  ChevronRight,
  Flag,
  Link2,
  LogOut,
  Palette,
  Pencil,
  Search,
  Shield,
  Tag,
  Timer,
  UserPlus,
  Users,
  Video,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import Avatar from "@/components/Avatar";
import { ApiError, api } from "@/lib/api";
import type { GroupMember, User } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useChats } from "@/store/chats";

type Props = {
  conversationId: number;
  group?: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onClose: () => void;
};

const cardClass = "rounded-2xl border border-[var(--border)] bg-[var(--panel-bg)] px-4";
const rowClass = "flex min-h-11 w-full items-center gap-3 text-left text-sm";

export default function GroupInfoPanel({
  conversationId,
  group = true,
  muted,
  onToggleMute,
  onClose,
}: Props) {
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
  const [editingName, setEditingName] = useState(false);
  const [addingMembers, setAddingMembers] = useState(false);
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
    const timeout = setTimeout(() => {
      api<User[]>(`/users/search?q=${encodeURIComponent(trimmed)}`)
        .then((people) => !cancelled && setResults(people))
        .catch(() => !cancelled && setError("Could not search people."));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [query]);

  const myRole = members.find((member) => member.user.id === me?.id)?.role;
  const isAdmin = myRole === "admin";

  const rename = async () => {
    setBusy(true);
    setError("");
    try {
      await api(`/conversations/${conversationId}`, {
        method: "PATCH",
        body: JSON.stringify({ name }),
      });
      setEditingName(false);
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
      setAddingMembers(false);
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
    <section className="flex h-full min-h-0 flex-1 flex-col bg-[var(--bg)]" aria-labelledby="group-info-title">
      <header className="flex h-16 shrink-0 items-center gap-3 border-b border-[var(--border)] px-4">
        <button type="button" onClick={onClose} aria-label="Back to chat" className="rounded-full p-2 hover:bg-[var(--hover)]">
          <ArrowLeft size={21} />
        </button>
        <h1 id="group-info-title" className="text-base font-semibold">
          {group ? "Group settings" : "Conversation settings"}
        </h1>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto flex w-full max-w-lg flex-col gap-3 pb-6">
          <section className="flex flex-col items-center px-4 pb-4 pt-2 text-center">
            <div className="relative">
              <Avatar
                name={conversation?.name ?? name ?? "?"}
                src={conversation?.avatar_url}
                group={group}
                size={88}
              />
              <button
                type="button"
                disabled
                title="Group photo editing is not available in the demo"
                aria-label="Change group photo"
                className="absolute bottom-0 right-0 rounded-full bg-[var(--selected)] p-2 disabled:opacity-60"
              >
                <Camera size={16} />
              </button>
            </div>

            {group && editingName ? (
              <div className="mt-3 flex w-full max-w-sm gap-2">
                <input
                  autoFocus
                  value={name}
                  maxLength={80}
                  onChange={(event) => setName(event.target.value)}
                  aria-label="Group name"
                  className="h-10 min-w-0 flex-1 rounded-lg bg-[var(--input-bg)] px-3 outline-none"
                />
                <button
                  type="button"
                  disabled={busy || !name.trim()}
                  onClick={() => void rename()}
                  className="rounded-lg bg-[var(--blue)] px-3 text-sm text-white disabled:opacity-60"
                >
                  Save
                </button>
              </div>
            ) : (
              <div className="mt-3 flex items-center gap-2">
                <h2 className="text-xl font-semibold">{conversation?.name ?? name}</h2>
                {group && isAdmin && (
                  <button
                    type="button"
                    onClick={() => setEditingName(true)}
                    aria-label="Edit group name"
                    className="rounded-full p-1.5 hover:bg-[var(--hover)]"
                  >
                    <Pencil size={15} />
                  </button>
                )}
              </div>
            )}

            {group && (
              <button
                type="button"
                disabled
                title="Group descriptions are not available in the demo"
                className="mt-1 text-sm text-[var(--text-secondary)] disabled:cursor-not-allowed"
              >
                Add group description
              </button>
            )}

            <div className="mt-4 flex gap-3">
              <ActionButton icon={Video} label="Video" disabled />
              <ActionButton
                icon={Bell}
                label={muted ? "Unmute" : "Mute"}
                onClick={onToggleMute}
              />
              <ActionButton icon={Search} label="Search" disabled />
            </div>
          </section>

          <section className={`${cardClass} divide-y divide-[var(--border)]`}>
            <div className="py-3">
              <div className="flex items-start gap-3">
                <Timer size={18} className="mt-0.5 text-[var(--text-secondary)]" />
                <label className="min-w-0 flex-1 text-sm font-medium">
                  Disappearing messages
                  <p className="mt-1 text-xs font-normal text-[var(--text-secondary)]">
                    Messages disappear after they have been seen.
                  </p>
                </label>
                <div className="relative shrink-0">
                  <select
                    value={timer}
                    onChange={(event) => void updateTimer(event.target.value)}
                    aria-label="Disappearing messages timer"
                    className="h-12 w-32 appearance-none rounded-full bg-[var(--selected)] pl-4 pr-10 text-center text-base font-semibold"
                  >
                    <option value="0">Off</option>
                    <option value="30">30 seconds</option>
                    <option value="300">5 minutes</option>
                    <option value="3600">1 hour</option>
                    <option value="86400">1 day</option>
                    <option value="604800">1 week</option>
                  </select>
                  <ChevronDown
                    size={18}
                    className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2"
                  />
                </div>
              </div>
            </div>
            <DisabledSetting icon={Palette} label="Chat color" value="Coming soon" />
            <div className={rowClass}>
              <Bell size={17} className="text-[var(--text-secondary)]" />
              <span className="flex-1">Notifications</span>
              <button
                type="button"
                role="switch"
                aria-checked={!muted}
                onClick={onToggleMute}
                className="rounded-full bg-[var(--selected)] px-3 py-1 text-xs"
              >
                {muted ? "Off" : "On"}
              </button>
            </div>
          </section>

          {group && (
            <>
              <section className={`${cardClass} py-2`}>
                <div className="flex items-center gap-2 py-2">
                  <Users size={18} className="text-[var(--text-secondary)]" />
                  <h3 className="flex-1 text-sm font-semibold">{members.length} members</h3>
                  <button
                    type="button"
                    onClick={() => setAddingMembers((open) => !open)}
                    aria-label="Add members"
                    disabled={!isAdmin}
                    className="rounded-full p-2 hover:bg-[var(--hover)] disabled:opacity-50"
                  >
                    <UserPlus size={17} />
                  </button>
                </div>
                {addingMembers && isAdmin && (
                  <div className="border-b border-[var(--border)] pb-2">
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Search people to add"
                      aria-label="Search people to add"
                      className="h-9 w-full rounded-lg bg-[var(--input-bg)] px-3 text-sm outline-none"
                    />
                    {results.map((person) => {
                      const alreadyMember = members.some((member) => member.user.id === person.id);
                      return (
                        <button
                          key={person.id}
                          type="button"
                          disabled={busy || alreadyMember}
                          onClick={() => void addMember(person)}
                          className="mt-1 flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-[var(--hover)] disabled:opacity-50"
                        >
                          <Avatar name={person.display_name} src={person.avatar_url} size={32} />
                          <span className="flex-1 truncate text-sm">{person.display_name}</span>
                          <span className="text-xs text-[var(--blue)]">{alreadyMember ? "Added" : "Add"}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="divide-y divide-[var(--border)]">
                  {members.map((member) => (
                    <div key={member.user.id} className="flex items-center gap-3 py-2">
                      <Avatar name={member.user.display_name} src={member.user.avatar_url} size={36} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {member.user.display_name}{member.user.id === me?.id ? " (you)" : ""}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">{member.role}</p>
                      </div>
                      {isAdmin && member.user.id !== me?.id && (
                        <button
                          type="button"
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
              </section>

              <section className={`${cardClass} divide-y divide-[var(--border)]`}>
                <DisabledSetting icon={Link2} label="Group link" value="Off" />
                <DisabledSetting icon={Tag} label="Member label" value="Coming soon" />
                <DisabledSetting icon={Users} label="Requests & invites" value="0" />
                <DisabledSetting icon={Shield} label="Permissions" />
              </section>

              <section className={`${cardClass} divide-y divide-[var(--border)]`}>
                <DisabledSetting icon={LogOut} label="Leave group" danger />
                <DisabledSetting icon={Ban} label="Block group" danger />
                <DisabledSetting icon={Flag} label="Report spam" danger />
              </section>
              {isAdmin && (
                <section className={cardClass}>
                  <DisabledSetting icon={XCircle} label="End group" danger />
                </section>
              )}
            </>
          )}

          {error && <p role="alert" className="px-1 py-2 text-sm text-red-600">{error}</p>}
        </div>
      </div>
    </section>
  );
}

function ActionButton({
  icon: Icon,
  label,
  disabled = false,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex min-w-16 flex-col items-center gap-1 rounded-xl px-3 py-2 text-xs hover:bg-[var(--hover)] disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Icon size={18} />
      {label}
    </button>
  );
}

function DisabledSetting({
  icon: Icon,
  label,
  value,
  danger = false,
}: {
  icon: LucideIcon;
  label: string;
  value?: string;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      disabled
      title={`${label} is not available in the demo`}
      className={`${rowClass} cursor-not-allowed opacity-55`}
    >
      <Icon size={17} className={danger ? "text-red-600" : "text-[var(--text-secondary)]"} />
      <span className={danger ? "flex-1 text-red-600" : "flex-1"}>{label}</span>
      {value && <span className="text-xs text-[var(--text-secondary)]">{value}</span>}
      {!value && <ChevronRight size={16} className="text-[var(--text-secondary)]" />}
    </button>
  );
}
