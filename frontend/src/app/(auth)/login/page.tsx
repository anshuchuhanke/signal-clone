"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { useAuth } from "@/store/auth";

export default function LoginPage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();
  const status = useAuth((state) => state.status);
  const hydrate = useAuth((state) => state.hydrate);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (status === "authed") router.replace("/");
  }, [status, router]);

  useEffect(() => {
    if (!configured) return;
    let active = true;
    void hydrate().then((message) => {
      if (active && message) setError(message);
    });
    return () => {
      active = false;
    };
  }, [configured, hydrate]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      const { error: authError } = await getSupabase().auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options: {
          shouldCreateUser: false,
          emailRedirectTo: `${window.location.origin}/login`,
        },
      });
      if (authError) {
        throw authError;
      }
      setSent(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send a sign-in link.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--panel-bg)] px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-8 shadow-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--blue)] text-2xl font-semibold text-white">
            S
          </div>
          <h1 className="text-2xl font-semibold">Signal Clone</h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Sign in with an email address invited to this private beta.
          </p>
        </div>

        <form onSubmit={submit} className="space-y-4">
          {!configured && (
            <p role="alert" className="text-sm text-red-600">
              Sign-in is not configured. Contact the beta administrator.
            </p>
          )}
          <label className="block text-sm font-medium">
            Email address
            <input
              type="email"
              autoComplete="email"
              autoFocus
              required
              disabled={sent}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="mt-2 h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 outline-none focus:border-[var(--blue)] disabled:opacity-60"
            />
          </label>

          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          {sent && (
            <p role="status" className="text-sm text-[var(--text-secondary)]">
              If this email has been invited, a sign-in link is on its way.
            </p>
          )}

          <button
            type="submit"
            disabled={busy || sent || !configured}
            className="h-11 w-full rounded-lg bg-[var(--blue)] font-medium text-white hover:bg-[var(--blue-hover)] disabled:opacity-60"
          >
            {busy ? "Sending…" : "Send sign-in link"}
          </button>
        </form>
      </section>
    </main>
  );
}
