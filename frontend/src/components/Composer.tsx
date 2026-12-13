import { Mic, Plus, Smile, Sticker } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";

type ReplyTarget = { id: number; sender_name: string | null; body: string };
type Props = {
  onSend: (body: string, replyToId?: number) => Promise<void>;
  onAttachment: (file: File, caption: string, replyToId?: number) => Promise<void>;
  onTyping: (typing: boolean) => void;
  replyTo: ReplyTarget | null;
  onCancelReply: () => void;
};

export default function Composer({ onSend, onAttachment, onTyping, replyTo, onCancelReply }: Props) {
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const btn = "flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-[var(--hover)]";
  const icon = { size: 24, strokeWidth: 1.5 };

  const submit = async () => {
    const message = body.trim();
    if (!message || sending) return;
    setSending(true);
    setError("");
    try {
      await onSend(message, replyTo?.id);
      setBody("");
      onTyping(false);
      onCancelReply();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Message could not be sent.");
    } finally {
      setSending(false);
    }
  };

  const attach = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setSending(true);
    setError("");
    try {
      await onAttachment(file, body.trim(), replyTo?.id);
      setBody("");
      onTyping(false);
      onCancelReply();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Attachment could not be sent.");
    } finally {
      setSending(false);
      input.value = "";
    }
  };

  const pickFile = (accept: string) => {
    if (!fileInput.current || sending) return;
    fileInput.current.accept = accept;
    fileInput.current.click();
  };

  return (
    <div className="relative border-t border-[var(--border)] px-4 pb-3 pt-2">
      {replyTo && (
        <div className="mb-2 flex items-center gap-3 rounded-lg bg-[var(--panel-bg)] px-3 py-2 text-sm">
          <div className="min-w-0 flex-1 border-l-2 border-[var(--blue)] pl-2">
            <p className="font-medium">{replyTo.sender_name ?? "Message"}</p>
            <p className="truncate text-[var(--text-secondary)]">{replyTo.body}</p>
          </div>
          <button type="button" onClick={onCancelReply} aria-label="Cancel reply" className="rounded-full p-1 hover:bg-[var(--hover)]">
            ×
          </button>
        </div>
      )}
      {error && <p role="alert" className="mb-2 text-sm text-red-600">{error}</p>}
      <div className="flex items-center gap-1">
        <button
          className={btn}
          aria-label="Emoji"
          aria-expanded={emojiOpen}
          onClick={() => setEmojiOpen((open) => !open)}
        >
          <Smile {...icon} />
        </button>
        <input
          value={body}
          onChange={(event) => {
            setBody(event.target.value);
            onTyping(event.target.value.length > 0);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void submit();
            }
          }}
          disabled={sending}
          placeholder="Message"
          className="mx-1 h-9 min-w-0 flex-1 rounded-full bg-[var(--input-bg)] px-5 text-[15px] outline-none placeholder:text-[var(--text-secondary)] sm:mx-2"
        />
        <button className={`${btn} hidden sm:flex`} aria-label="Sticker, coming soon" title="Stickers coming soon" disabled>
          <Sticker {...icon} />
        </button>
        <button className={btn} aria-label="Attach audio file" onClick={() => pickFile("audio/*")}><Mic {...icon} /></button>
        <button className={btn} aria-label="Attach file" onClick={() => pickFile("image/*,application/pdf,audio/*")}>
          <Plus {...icon} />
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*,application/pdf,audio/*"
          className="sr-only"
          onChange={(event) => void attach(event)}
        />
      </div>
      {emojiOpen && (
        <div className="absolute bottom-16 left-4 z-20 flex gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2 shadow-lg">
          {["😀", "😂", "🥰", "👍", "❤️", "🎉", "🙏", "👋"].map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                setBody((current) => current + emoji);
                onTyping(true);
                setEmojiOpen(false);
              }}
              aria-label={`Insert ${emoji}`}
              className="rounded-lg p-1.5 hover:bg-[var(--hover)]"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
