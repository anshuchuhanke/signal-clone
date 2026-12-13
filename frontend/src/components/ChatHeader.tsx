import Link from "next/link";
import { ArrowLeft, Ellipsis, Phone, Search, Video } from "lucide-react";
import Avatar from "@/components/Avatar";

type Props = {
  name: string;
  avatar?: string | null;
  group?: boolean;
  typing?: boolean;
  status?: string;
  onInfo?: () => void;
};

// Top bar of the chat pane. Group chats have no voice-call button (as in Signal).
export default function ChatHeader({ name, avatar, group, typing, status, onInfo }: Props) {
  const btn = "flex h-10 w-10 items-center justify-center rounded-full hover:bg-[var(--hover)]";
  const icon = { size: 24, strokeWidth: 1.5 };
  return (
    <header className="flex h-16 shrink-0 items-center gap-3 px-4">
      <Link href="/" className={`${btn} md:hidden`} aria-label="Back">
        <ArrowLeft size={22} />
      </Link>
      <Avatar name={name || "?"} src={avatar} group={group} size={36} />
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-base font-semibold">{name}</h2>
        {(typing || status) && (
          <p className={`truncate text-xs ${typing ? "text-[var(--blue)]" : "text-[var(--text-secondary)]"}`}>
            {typing ? "typing…" : status}
          </p>
        )}
      </div>
      <button className={btn} aria-label="Video call"><Video {...icon} /></button>
      {!group && <button className={btn} aria-label="Voice call"><Phone {...icon} /></button>}
      <button className={btn} aria-label="Search"><Search {...icon} /></button>
      <button className={btn} aria-label="More" onClick={onInfo}><Ellipsis {...icon} /></button>
    </header>
  );
}
