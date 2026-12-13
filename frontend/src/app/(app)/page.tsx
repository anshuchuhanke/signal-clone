import { MessageCircle } from "lucide-react";

export const instant = false;

// Shown on desktop before any chat is opened.
export default function Home() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-[var(--text-secondary)]">
      <MessageCircle size={56} strokeWidth={1.25} />
      <p className="text-sm">Select a conversation to start messaging</p>
    </div>
  );
}
