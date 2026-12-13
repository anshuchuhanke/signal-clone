"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import NavRail from "@/components/NavRail";
import SectionSidebar from "@/components/SectionSidebar";
import Sidebar from "@/components/Sidebar";
import ToastHost from "@/components/ToastHost";
import { useAuth } from "@/store/auth";
import { useSocket } from "@/hooks/useSocket";

// 1) the guard: no valid session -> redirect to /login
// 2) the 3-column shell: nav rail | chat list | the current page
// (This is a client component because it reads the URL and the auth store.)
export default function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { status, hydrate } = useAuth();
  const [navRailOpen, setNavRailOpen] = useState(true);
  useSocket(status === "authed");

  useEffect(() => {
    hydrate();
  }, [hydrate]);
  useEffect(() => {
    const theme = localStorage.getItem("signal_theme");
    if (theme === "light" || theme === "dark") {
      document.documentElement.dataset.theme = theme;
    } else {
      delete document.documentElement.dataset.theme;
    }
  }, []);
  useEffect(() => {
    const shortcuts = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      if (event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.querySelector<HTMLInputElement>("[data-chat-search]")?.focus();
      } else if (event.shiftKey && event.key.toLowerCase() === "n") {
        event.preventDefault();
        window.dispatchEvent(new Event("signal:new-chat"));
      }
    };
    window.addEventListener("keydown", shortcuts);
    return () => window.removeEventListener("keydown", shortcuts);
  }, []);
  useEffect(() => {
    if (status === "guest") router.replace("/login");
  }, [status, router]);

  if (status !== "authed") {
    return (
      <>
        <Loading />
        <ToastHost />
      </>
    );
  }

  // On phones only one pane shows at a time: the list on "/", anything else on the right.
  // From md (768px) up, both are visible side by side.
  const inMain = pathname !== "/";
  const section = pathname === "/calls" ? "calls" : pathname === "/stories" ? "stories" : null;

  return (
    <div className="flex h-screen overflow-hidden">
      {navRailOpen && <NavRail onHide={() => setNavRailOpen(false)} />}
      <aside
        className={`${inMain ? "hidden md:block" : "block"} h-full w-full shrink-0 border-r border-[var(--border)] bg-[var(--panel-bg)] ${section ? "md:w-[258px]" : "md:w-[366px]"}`}
      >
        {section ? (
          <SectionSidebar
            section={section}
            showNavRailToggle={!navRailOpen}
            onShowNavRail={() => setNavRailOpen(true)}
          />
        ) : (
          <Sidebar
            showNavRailToggle={!navRailOpen}
            onShowNavRail={() => setNavRailOpen(true)}
          />
        )}
      </aside>
      <main className={`${inMain ? "flex" : "hidden md:flex"} h-full min-w-0 flex-1 flex-col bg-[var(--bg)]`}>
        {children}
      </main>
      <ToastHost />
    </div>
  );
}

export function Loading() {
  return <div className="flex h-screen items-center justify-center text-[var(--text-secondary)]">Loading…</div>;
}
