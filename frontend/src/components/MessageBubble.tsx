import { useState } from "react";
import { Reply, Smile, Timer, Trash2 } from "lucide-react";
import Avatar, { colorFor } from "@/components/Avatar";
import { usePrivateAsset } from "@/hooks/usePrivateAsset";
import ReceiptIcon from "@/components/ReceiptIcon";
import { formatBubbleTime } from "@/lib/format";
import type { Message } from "@/lib/types";

// Colours for sender names inside group chats ("Mom" green, "Julian Rocha" indigo).
const NAME_COLORS = ["#2e7d12", "#4b4fe0", "#c4358a", "#b86e00", "#0f7c8c", "#c0392b", "#7a4bd1"];

type Props = {
  msg: Message;
  mine: boolean;
  group: boolean;
  showName: boolean;   // first bubble of a run from this sender (group, incoming)
  showAvatar: boolean; // last bubble of a run from this sender (group, incoming)
  tight: boolean;      // continues the previous sender's run -> smaller gap
  replyPreview?: { sender_name: string | null; body: string } | null;
  onReply?: (message: Message) => void;
  onReact?: (message: Message, emoji: string) => void;
  onDelete?: (message: Message) => void;
};

const EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "👏"];

export default function MessageBubble({
  msg,
  mine,
  group,
  showName,
  showAvatar,
  tight,
  replyPreview,
  onReply,
  onReact,
  onDelete,
}: Props) {
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const asset = usePrivateAsset(msg.attachment?.file_url);
  // "Aarav set disappearing message time to 1 day." -> centered notice line
  if (msg.type === "system") {
    return (
      <div className="my-5 flex items-center justify-center gap-2 text-[15px] text-[var(--text-secondary)]">
        <Timer size={18} strokeWidth={1.5} />
        <span>{msg.body}</span>
      </div>
    );
  }

  const bubble = mine
    ? "bg-[var(--bubble-out)] text-white"
    : "bg-[var(--bubble-in)] text-[var(--text)]";

  return (
    <div className={`flex items-end gap-2.5 ${tight ? "mt-0.5" : "mt-3"} ${mine ? "justify-end" : "justify-start"}`}>
      {/* small avatar column for incoming messages in groups */}
      {group && !mine && (
        <div className="w-8 shrink-0">
          {showAvatar && <Avatar name={msg.sender_name ?? "?"} size={32} />}
        </div>
      )}

      <div className="group relative max-w-[80%] sm:max-w-[68%]">
        <div className={`rounded-[20px] px-3.5 py-2.5 ${bubble}`}>
          {group && !mine && showName && (
            <p
              className="mb-0.5 text-[15px] font-medium"
              style={{ color: colorFor(msg.sender_name ?? "?", NAME_COLORS) }}
            >
              {msg.sender_name}
            </p>
          )}
          {replyPreview && (
            <div className={`mb-2 rounded-lg border-l-2 px-2 py-1 text-sm ${mine ? "border-white/70 bg-black/10" : "border-[var(--blue)] bg-black/5"}`}>
              <p className="font-medium">{replyPreview.sender_name ?? "Message"}</p>
              <p className="line-clamp-2 opacity-80">{replyPreview.body || "Attachment"}</p>
            </div>
          )}
          {msg.attachment && msg.type === "image" && (
            asset.url ? (
              <a href={asset.url} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={asset.url}
                  alt={msg.body || "Shared image"}
                  className="mb-2 max-h-80 max-w-full rounded-xl object-contain"
                />
              </a>
            ) : <p className="mb-2 text-sm opacity-70">{asset.error || "Loading image…"}</p>
          )}
          {msg.attachment && msg.type === "audio" && (
            asset.url ? (
              <audio controls src={asset.url} className="mb-2 max-w-full" />
            ) : <p className="mb-2 text-sm opacity-70">{asset.error || "Loading audio…"}</p>
          )}
          {msg.attachment && msg.type === "file" && (
            asset.url ? (
              <a
                href={asset.url}
                target="_blank"
                rel="noreferrer"
                className={`mb-2 flex items-center gap-3 rounded-lg px-3 py-2 ${mine ? "bg-black/10" : "bg-black/5"}`}
              >
                <span className="text-xl">↗</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">Open attachment</span>
                  <span className="text-xs opacity-70">{Math.ceil(msg.attachment.size / 1024)} KB</span>
                </span>
              </a>
            ) : <p className="mb-2 text-sm opacity-70">{asset.error || "Loading attachment…"}</p>
          )}
          <div className="flex flex-wrap items-end justify-end gap-x-3">
            {msg.body && <span className="whitespace-pre-wrap break-words text-base leading-[22px]">{msg.body}</span>}
            <span className={`ml-auto flex items-center gap-1.5 text-[13px] leading-[22px] ${mine ? "text-white/80" : "text-[var(--text-secondary)]"}`}>
              {formatBubbleTime(msg.created_at)}
              {mine && msg.status && <ReceiptIcon status={msg.status} size={16} />}
            </span>
          </div>
        </div>
        {(msg.reactions?.length ?? 0) > 0 && (
          <div className={`mt-1 flex flex-wrap gap-1 ${mine ? "justify-end" : "justify-start"}`}>
            {msg.reactions?.map((reaction) => (
              <button
                key={reaction.emoji}
                onClick={() => onReact?.(msg, reaction.emoji)}
                className={`rounded-full border px-2 py-0.5 text-xs ${reaction.reacted_by_me ? "border-[var(--blue)] bg-[var(--selected)]" : "border-[var(--border)] bg-[var(--panel-bg)]"}`}
                aria-label={`${reaction.emoji}, ${reaction.count} reactions`}
              >
                {reaction.emoji} {reaction.count}
              </button>
            ))}
          </div>
        )}
        <div className={`absolute top-0 z-10 flex gap-1 rounded-full border border-[var(--border)] bg-[var(--bg)] p-1 shadow md:opacity-0 md:group-hover:opacity-100 ${mine ? "right-full mr-1" : "left-full ml-1"}`}>
          <button onClick={() => onReply?.(msg)} aria-label="Reply" className="rounded-full p-1.5 hover:bg-[var(--hover)]">
            <Reply size={16} />
          </button>
          <button onClick={() => setReactionsOpen((open) => !open)} aria-label="Add reaction" className="rounded-full p-1.5 hover:bg-[var(--hover)]">
            <Smile size={16} />
          </button>
          {mine && (
            <button onClick={() => onDelete?.(msg)} aria-label="Delete message" className="rounded-full p-1.5 text-red-600 hover:bg-[var(--hover)]">
              <Trash2 size={16} />
            </button>
          )}
        </div>
        {reactionsOpen && (
          <div className={`absolute top-9 z-10 flex gap-1 rounded-full border border-[var(--border)] bg-[var(--bg)] p-2 shadow ${mine ? "right-0" : "left-0"}`}>
            {EMOJIS.map((emoji) => (
              <button
                key={emoji}
                onClick={() => {
                  onReact?.(msg, emoji);
                  setReactionsOpen(false);
                }}
                aria-label={`React ${emoji}`}
                className="rounded-full p-1 hover:bg-[var(--hover)]"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
