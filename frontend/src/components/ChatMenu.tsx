"use client";

import { useEffect, useRef } from "react";
import {
  Archive,
  Bell,
  BellOff,
  Ban,
  CheckSquare,
  ChevronRight,
  Image,
  LogOut,
  Mail,
  Pin,
  Settings,
  Timer,
  Trash2,
  type LucideIcon,
} from "lucide-react";

type Props = {
  group: boolean;
  muted: boolean;
  onClose: () => void;
  onMute: () => void;
  onOpenInfo: () => void;
};

export default function ChatMenu({ group, muted, onClose, onMute, onOpenInfo }: Props) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) onClose();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("click", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("click", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [onClose]);

  const unavailable = (label: string, icon: LucideIcon) => (
    <MenuItem
      label={label}
      icon={icon}
      disabled
      title="This action is not available in the demo"
    />
  );

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Chat options"
      className="absolute right-3 top-14 z-40 w-64 rounded-xl border border-[var(--border)] bg-[var(--panel-bg)] p-1.5 shadow-xl"
    >
      <MenuItem
        label="Disappearing messages"
        icon={Timer}
        trailing={<ChevronRight size={16} />}
        onClick={onOpenInfo}
      />
      <MenuItem
        label={muted ? "Unmute notifications" : "Mute notifications"}
        icon={muted ? Bell : BellOff}
        trailing={<ChevronRight size={16} />}
        onClick={() => {
          onMute();
          onClose();
        }}
      />
      <MenuItem
        label={group ? "Group settings" : "Conversation settings"}
        icon={Settings}
        onClick={onOpenInfo}
      />
      {unavailable("All media", Image)}
      <MenuDivider />
      {unavailable("Select messages", CheckSquare)}
      {unavailable("Mark as unread", Mail)}
      {unavailable("Pin chat", Pin)}
      {unavailable("Archive", Archive)}
      <MenuDivider />
      {unavailable(group ? "Block group" : "Block", Ban)}
      {unavailable("Delete", Trash2)}
      {group && unavailable("Leave group", LogOut)}
    </div>
  );
}

function MenuItem({
  label,
  icon: Icon,
  trailing,
  disabled = false,
  title,
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  trailing?: React.ReactNode;
  disabled?: boolean;
  title?: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-[var(--hover)] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
    >
      <Icon size={16} strokeWidth={1.7} />
      <span className="flex-1">{label}</span>
      {trailing}
    </button>
  );
}

function MenuDivider() {
  return <div role="separator" className="my-1 border-t border-[var(--border)]" />;
}
