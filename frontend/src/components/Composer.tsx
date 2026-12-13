import { ChevronDown, ChevronUp, Mic, Plus, SendHorizontal, Smile } from "lucide-react";
import EmojiPicker, { Theme } from "emoji-picker-react";
import { useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent } from "react";

type PickerTheme = Theme.LIGHT | Theme.DARK;

function getPickerTheme(): PickerTheme {
  const preference = localStorage.getItem("signal_theme");
  if (preference === "light") return Theme.LIGHT;
  if (preference === "dark") return Theme.DARK;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? Theme.DARK : Theme.LIGHT;
}

function subscribeToTheme(onChange: () => void) {
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  window.addEventListener("signal:theme-change", onChange);
  window.addEventListener("storage", onChange);
  systemTheme.addEventListener("change", onChange);
  return () => {
    window.removeEventListener("signal:theme-change", onChange);
    window.removeEventListener("storage", onChange);
    systemTheme.removeEventListener("change", onChange);
  };
}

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
  const [expanded, setExpanded] = useState(false);
  const emojiTheme = useSyncExternalStore<PickerTheme>(subscribeToTheme, getPickerTheme, () => Theme.LIGHT);
  const fileInput = useRef<HTMLInputElement>(null);
  const messageInput = useRef<HTMLTextAreaElement>(null);
  const emojiButton = useRef<HTMLButtonElement>(null);
  const emojiPicker = useRef<HTMLDivElement>(null);
  const btn = "flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-[var(--hover)]";
  const icon = { size: 24, strokeWidth: 1.5 };

  useEffect(() => {
    if (!emojiOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (!emojiButton.current?.contains(event.target) && !emojiPicker.current?.contains(event.target)) {
        setEmojiOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setEmojiOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [emojiOpen]);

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

  const insertEmoji = (emoji: string) => {
    const input = messageInput.current;
    const start = input?.selectionStart ?? body.length;
    const end = input?.selectionEnd ?? body.length;
    const next = `${body.slice(0, start)}${emoji}${body.slice(end)}`;
    setBody(next);
    onTyping(next.length > 0);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const expansionControl = (
    <button
      type="button"
      onClick={() => setExpanded((open) => !open)}
      aria-label={expanded ? "Collapse message composer" : "Expand message composer"}
      aria-expanded={expanded}
      title={expanded ? "Collapse composer" : "Expand composer"}
      className="absolute left-1/2 top-[-24px] z-20 flex h-6 w-8 -translate-x-1/2 items-center justify-center rounded-full text-[var(--text-secondary)] opacity-0 transition-opacity hover:text-[var(--text)] focus-visible:opacity-100 group-hover/field:opacity-100 group-focus-within/field:opacity-100"
    >
      {expanded ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
    </button>
  );

  return (
    <div
      className={`relative flex shrink-0 flex-col border-t border-[var(--border)] px-4 pb-3 ${
        expanded ? "h-[min(55vh,480px)] pt-6" : "pt-5"
      }`}
    >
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
      {expanded ? (
        <>
          <div className="group/field relative min-h-0 flex-1">
            <textarea
              ref={messageInput}
              value={body}
              onChange={(event) => {
                setBody(event.target.value);
                onTyping(event.target.value.length > 0);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape" && emojiOpen) {
                  setEmojiOpen(false);
                  return;
                }
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void submit();
                }
              }}
              disabled={sending}
              placeholder="Message"
              className="h-full min-h-0 w-full resize-none rounded-[28px] bg-[var(--input-bg)] px-6 py-4 text-base outline-none placeholder:text-[var(--text-secondary)]"
            />
            {expansionControl}
          </div>
          <div className="flex h-14 shrink-0 items-center justify-between">
            <div className="flex items-center gap-1">
              <button
                ref={emojiButton}
                type="button"
                className={btn}
                aria-label="Open emoji picker"
                aria-haspopup="dialog"
                aria-expanded={emojiOpen}
                onClick={() => setEmojiOpen((open) => !open)}
              >
                <Smile {...icon} />
              </button>
              <button
                type="button"
                className={btn}
                aria-label="Attach file"
                title="Attach file"
                onClick={() => pickFile("image/*,application/pdf,audio/*")}
              >
                <Plus {...icon} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => void submit()}
              disabled={!body.trim() || sending}
              aria-label="Send message"
              title="Send message"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#514bff] text-white hover:bg-[#433be8] disabled:opacity-50"
            >
              <SendHorizontal size={20} fill="currentColor" />
            </button>
          </div>
        </>
      ) : (
        <div className="flex shrink-0 items-center gap-1">
          <button
            ref={emojiButton}
            type="button"
            className={btn}
            aria-label="Open emoji picker"
            aria-haspopup="dialog"
            aria-expanded={emojiOpen}
            onClick={() => setEmojiOpen((open) => !open)}
          >
            <Smile {...icon} />
          </button>
          <div className="group/field relative mx-1 h-9 min-w-0 flex-1 sm:mx-2">
            <textarea
              ref={messageInput}
              rows={1}
              value={body}
              onChange={(event) => {
                setBody(event.target.value);
                onTyping(event.target.value.length > 0);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape" && emojiOpen) {
                  setEmojiOpen(false);
                  return;
                }
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void submit();
                }
              }}
              disabled={sending}
              placeholder="Message"
              className="h-full min-h-0 w-full resize-none overflow-hidden rounded-full bg-[var(--input-bg)] px-5 py-2 text-[15px] leading-5 outline-none placeholder:text-[var(--text-secondary)]"
            />
            {expansionControl}
          </div>
          <button
            type="button"
            className={btn}
            aria-label="Voice messages coming soon"
            title="Voice messages coming soon"
            disabled
          >
            <Mic {...icon} />
          </button>
          <button
            type="button"
            className={btn}
            aria-label="Attach file"
            title="Attach file"
            onClick={() => pickFile("image/*,application/pdf,audio/*")}
          >
            <Plus {...icon} />
          </button>
        </div>
      )}
      <input
        ref={fileInput}
        type="file"
        accept="image/*,application/pdf,audio/*"
        className="sr-only"
        onChange={(event) => void attach(event)}
      />
      {emojiOpen && (
        <div ref={emojiPicker} className="absolute bottom-16 left-2 z-30">
          <EmojiPicker
            theme={emojiTheme}
            width={300}
            height={380}
            previewConfig={{ showPreview: false }}
            onEmojiClick={(selection) => insertEmoji(selection.emoji)}
          />
        </div>
      )}
    </div>
  );
}
