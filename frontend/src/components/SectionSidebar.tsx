"use client";

import { Ellipsis, Link2, Menu, Phone, Plus, Search, SlidersHorizontal } from "lucide-react";
import Avatar from "@/components/Avatar";
import { useAuth } from "@/store/auth";

type Props = {
  section: "calls" | "stories";
  showNavRailToggle: boolean;
  onShowNavRail: () => void;
};

const iconButton =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[var(--hover)] disabled:cursor-not-allowed";

export default function SectionSidebar({
  section,
  showNavRailToggle,
  onShowNavRail,
}: Props) {
  const user = useAuth((state) => state.user);
  const isCalls = section === "calls";

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-16 shrink-0 items-center gap-1 px-3">
        <button
          type="button"
          onClick={onShowNavRail}
          aria-label="Show navigation"
          title="Show navigation"
          className={`${showNavRailToggle ? "flex" : "flex md:hidden"} mr-1 h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[var(--hover)]`}
        >
          <Menu size={21} strokeWidth={1.6} />
        </button>
        <h1 className="flex-1 text-base font-semibold">{isCalls ? "Calls" : "Stories"}</h1>
        {isCalls ? (
          <button
            type="button"
            disabled
            title="Calling is coming soon"
            aria-label="Start a call"
            className={iconButton}
          >
            <span className="relative">
              <Phone size={17} />
              <Plus size={10} className="absolute -right-1 -top-1 rounded-full bg-[var(--panel-bg)]" />
            </span>
          </button>
        ) : (
          <button
            type="button"
            disabled
            title="Stories are coming soon"
            aria-label="Add a story"
            className={iconButton}
          >
            <Plus size={20} />
          </button>
        )}
        <button
          type="button"
          disabled
          title="More options"
          aria-label="More options"
          className={iconButton}
        >
          <Ellipsis size={20} />
        </button>
      </header>

      <div className="flex items-center gap-2 px-4 pb-3">
        <div className="flex h-7 min-w-0 flex-1 items-center gap-2 rounded-md bg-[var(--input-bg)] px-2">
          <Search size={14} className="shrink-0 text-[var(--text-secondary)]" />
          <input
            aria-label={`Search ${section}`}
            placeholder="Search"
            className="w-full bg-transparent text-xs outline-none placeholder:text-[var(--text-secondary)]"
          />
        </div>
        {isCalls && (
          <button
            type="button"
            disabled
            title="Filter calls"
            aria-label="Filter calls"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-[var(--hover)]"
          >
            <SlidersHorizontal size={15} />
          </button>
        )}
      </div>

      {isCalls ? (
        <>
          <button
            type="button"
            disabled
            title="Call links are coming soon"
            className="mx-3 flex h-12 shrink-0 items-center gap-3 rounded-xl px-2 text-left text-xs font-medium hover:bg-[var(--hover)]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--selected)]">
              <Link2 size={16} />
            </span>
            Create a Call Link
          </button>
          <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
            <h2 className="text-sm font-semibold">No calls</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">Recent calls will appear here.</p>
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center gap-3 px-4 py-2">
            <div className="relative">
              <Avatar
                name={user?.display_name ?? "?"}
                src={user?.avatar_url}
                size={40}
              />
              <span className="absolute -bottom-0.5 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-[var(--panel-bg)] bg-[var(--blue)] text-white">
                <Plus size={11} />
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold">My Story</p>
              <p className="text-xs text-[var(--text-secondary)]">Add a story</p>
            </div>
          </div>
          <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
            <h2 className="text-sm font-semibold">No stories</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">New updates will appear here.</p>
          </div>
        </>
      )}
    </div>
  );
}
