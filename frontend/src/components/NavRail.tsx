"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, MessageCircle, Phone, Settings, Smartphone } from "lucide-react";
import Avatar from "@/components/Avatar";
import { useAuth } from "@/store/auth";
import { useChats } from "@/store/chats";

function NavButton({ href, active, label, children }: {
  href: string; active?: boolean; label: string; children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className={`relative flex h-[46px] w-[68px] items-center justify-center rounded-xl ${
        active ? "bg-[var(--selected)]" : "hover:bg-[var(--hover)]"
      }`}
    >
      {children}
    </Link>
  );
}

// The narrow icon column on the far left (hidden on phones).
export default function NavRail() {
  const pathname = usePathname();
  const user = useAuth((s) => s.user);
  const unread = useChats((s) => s.conversations.reduce((n, c) => n + c.unread_count, 0));
  const onChats = pathname === "/" || pathname.startsWith("/chat");
  const icon = { size: 24, strokeWidth: 1.5 };

  return (
    <nav className="hidden h-full w-[92px] shrink-0 flex-col items-center border-r border-[var(--border)] bg-[var(--panel-bg)] pb-5 pt-6 md:flex">
      <div className="flex flex-col gap-1">
        <button
          className="mb-1 flex h-[46px] w-[68px] items-center justify-center rounded-xl hover:bg-[var(--hover)]"
          aria-label="Menu"
        >
          <Menu {...icon} />
        </button>
        <NavButton href="/" active={onChats} label="Chats">
          <MessageCircle {...icon} fill={onChats ? "currentColor" : "none"} />
          {unread > 0 && (
            <span className="absolute right-3 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-medium text-white">
              {unread}
            </span>
          )}
        </NavButton>
        <NavButton href="/calls" active={pathname === "/calls"} label="Calls">
          <Phone {...icon} />
        </NavButton>
        <NavButton href="/stories" active={pathname === "/stories"} label="Stories">
          <Smartphone {...icon} />
        </NavButton>
      </div>

      <div className="mt-auto flex flex-col items-center gap-5">
        <Link href="/settings" aria-label="Settings" title="Settings">
          <Settings {...icon} />
        </Link>
        <Link href="/settings" aria-label="Profile">
          <Avatar name={user?.display_name ?? "?"} src={user?.avatar_url} size={36} />
        </Link>
      </div>
    </nav>
  );
}
