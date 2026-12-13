import Link from "next/link";
import { ArrowLeft, Ellipsis, Phone, Search, Video } from "lucide-react";
import Avatar from "@/components/Avatar";

type Props = {
  name: string;
  avatar?: string | null;
  group?: boolean;
  typing?: boolean;
  status?: string;
  onTitleClick?: () => void;
  onMore?: () => void;
};

// Top bar of the chat pane. Group chats have no voice-call button (as in Signal).
export default function ChatHeader({ name, avatar, group, typing, status, onTitleClick, onMore }: Props) {
  const btn = "flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-[var(--hover)]";
  const icon = { size: 29, strokeWidth: 2 };
  return (
    <header className="relative z-10 flex h-16 shrink-0 items-center gap-3 border-b border-[var(--border)] px-4 shadow-[0_4px_12px_rgba(0,0,0,0.16)]">
      <Link href="/" className={`${btn} md:hidden`} aria-label="Back">
        <ArrowLeft size={22} />
      </Link>
      <Avatar name={name || "?"} src={avatar} group={group} size={36} />
      <div className="min-w-0 flex-1">
        {onTitleClick ? (
          <button
            type="button"
            onClick={onTitleClick}
            aria-label={`Open ${name} details`}
            aria-haspopup="dialog"
            className="block max-w-full cursor-pointer truncate text-left text-base font-semibold"
          >
            {name}
          </button>
        ) : (
          <h2 className="truncate text-base font-semibold">{name}</h2>
        )}
        {(typing || status) && (
          <p className={`truncate text-xs ${
            typing
              ? "text-[var(--blue)]"
              : status === "online"
                ? "text-emerald-500"
                : "text-[var(--text-secondary)]"
          }`}>
            {typing ? "typing…" : status}
          </p>
        )}
      </div>
      <button className={btn} aria-label="Video call"><Video {...icon} /></button>
      {!group && <button className={btn} aria-label="Voice call"><Phone size={26} strokeWidth={2} /></button>}
      <button className={btn} aria-label="Search"><Search {...icon} /></button>
      <button className={btn} aria-label="Chat options" aria-haspopup="menu" onClick={onMore}>
        <Ellipsis size={32} strokeWidth={2} />
      </button>
    </header>
  );
}
