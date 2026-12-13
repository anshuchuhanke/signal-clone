import { Phone, Plus } from "lucide-react";

export const instant = false;

export default function Page() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-[var(--text-secondary)]">
      <Phone size={30} strokeWidth={1.5} />
      <p className="text-xs">
        Click <span className="inline-flex items-center gap-0.5 align-middle"><Phone size={12} /><Plus size={8} /></span>
        {" "}to start a new voice or video call.
      </p>
    </div>
  );
}
