"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Avatar from "@/components/Avatar";
import ComingSoon from "@/components/ComingSoon";
import { ApiError, api } from "@/lib/api";
import type { User } from "@/lib/types";
import { useAuth } from "@/store/auth";

type SettingsTab = "profile" | "appearance" | "privacy" | "notifications" | "devices";

const TABS: { id: SettingsTab; label: string }[] = [
  { id: "profile", label: "Profile" },
  { id: "appearance", label: "Appearance" },
  { id: "privacy", label: "Privacy" },
  { id: "notifications", label: "Notifications" },
  { id: "devices", label: "Linked devices" },
];

export default function SettingsPageClient() {
  const user = useAuth((state) => state.user);
  const setUser = useAuth((state) => state.setUser);
  const [tab, setTab] = useState<SettingsTab>("profile");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const themeRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    const stored = localStorage.getItem("signal_theme");
    const theme = stored === "light" || stored === "dark" ? stored : "system";
    if (themeRef.current) themeRef.current.value = theme;
    applyTheme(theme);
  }, []);

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setNotice("");
    try {
      const updated = await api<User>("/users/me", {
        method: "PATCH",
        body: JSON.stringify({
          display_name: String(fields.get("display_name") ?? ""),
          about: String(fields.get("about") ?? ""),
        }),
      });
      setUser(updated);
      setNotice("Profile saved.");
    } catch (cause) {
      setNotice(cause instanceof ApiError ? cause.message : "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  };

  const uploadAvatar = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setNotice("Choose an image file.");
      return;
    }
    const form = new FormData();
    form.append("file", file);
    setBusy(true);
    setNotice("");
    try {
      const upload = await api<{ file_url: string }>("/upload", { method: "POST", body: form });
      const updated = await api<User>("/users/me", {
        method: "PATCH",
        body: JSON.stringify({ avatar_url: upload.file_url }),
      });
      setUser(updated);
      setNotice("Profile photo updated.");
    } catch (cause) {
      setNotice(cause instanceof ApiError ? cause.message : "Could not upload your photo.");
    } finally {
      setBusy(false);
      input.value = "";
    }
  };

  const changeTheme = (event: ChangeEvent<HTMLSelectElement>) => {
    const theme = event.currentTarget.value;
    localStorage.setItem("signal_theme", theme);
    applyTheme(theme);
    setNotice("Appearance updated.");
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-16 shrink-0 items-center border-b border-[var(--border)] px-6">
        <h1 className="text-xl font-semibold">Settings</h1>
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <nav aria-label="Settings" className="flex shrink-0 gap-1 overflow-x-auto border-b border-[var(--border)] p-3 md:w-56 md:flex-col md:border-b-0 md:border-r">
          {TABS.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setTab(item.id);
                setNotice("");
              }}
              aria-current={tab === item.id ? "page" : undefined}
              className={`shrink-0 rounded-lg px-3 py-2 text-left text-sm ${
                tab === item.id ? "bg-[var(--selected)] font-medium" : "hover:bg-[var(--hover)]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <section className="min-w-0 flex-1 overflow-y-auto p-5 md:p-8">
          <div className="mx-auto max-w-xl">
            {tab === "profile" && (
              <>
                <h2 className="text-lg font-semibold">Profile</h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">Update the name and photo people see.</p>
                <div className="my-6 flex items-center gap-4">
                  <Avatar name={user?.display_name ?? "?"} src={user?.avatar_url} size={72} />
                  <label className="cursor-pointer rounded-lg border border-[var(--border)] px-3 py-2 text-sm hover:bg-[var(--hover)]">
                    {busy ? "Uploading…" : "Change photo"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      disabled={busy}
                      onChange={(event) => void uploadAvatar(event)}
                      className="sr-only"
                    />
                  </label>
                </div>
                <form onSubmit={saveProfile} className="space-y-4">
                  <label className="block text-sm font-medium">
                    Display name
                    <input
                      name="display_name"
                      required
                      minLength={1}
                      maxLength={60}
                      defaultValue={user?.display_name ?? ""}
                      className="mt-2 h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 font-normal outline-none focus:border-[var(--blue)]"
                    />
                  </label>
                  <label className="block text-sm font-medium">
                    About
                    <textarea
                      name="about"
                      maxLength={140}
                      defaultValue={user?.about ?? ""}
                      className="mt-2 min-h-24 w-full resize-y rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 font-normal outline-none focus:border-[var(--blue)]"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-[var(--blue)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                  >
                    {busy ? "Saving…" : "Save profile"}
                  </button>
                </form>
              </>
            )}

            {tab === "appearance" && (
              <>
                <h2 className="text-lg font-semibold">Appearance</h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">Choose how Signal looks on this device.</p>
                <label className="mt-6 block text-sm font-medium">
                  Theme
                  <select
                    ref={themeRef}
                    defaultValue="system"
                    onChange={changeTheme}
                    className="mt-2 h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 font-normal"
                  >
                    <option value="system">System default</option>
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                  </select>
                </label>
              </>
            )}

            {tab === "privacy" && (
              <>
                <h2 className="text-lg font-semibold">Privacy</h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Privacy controls are planned. This demo currently stores messages in its database and does not use end-to-end encryption.
                </p>
              </>
            )}
            {tab === "notifications" && (
              <>
                <h2 className="text-lg font-semibold">Notifications</h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">Notification preferences are coming soon.</p>
              </>
            )}
            {tab === "devices" && <ComingSoon title="Linked devices" />}
            {notice && <p role="status" className="mt-4 text-sm text-[var(--text-secondary)]">{notice}</p>}
          </div>
        </section>
      </div>
    </div>
  );
}

function applyTheme(theme: string) {
  if (theme === "light" || theme === "dark") {
    document.documentElement.dataset.theme = theme;
  } else {
    delete document.documentElement.dataset.theme;
  }
  window.dispatchEvent(new Event("signal:theme-change"));
}
