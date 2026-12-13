import { Smartphone } from "lucide-react";

export const instant = false;

export default function Page() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-[var(--text-secondary)]">
      <Smartphone size={30} strokeWidth={1.5} />
      <p className="text-xs">Click + to add an update.</p>
    </div>
  );
}
