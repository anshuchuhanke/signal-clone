"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/store/auth";
import type { AuthResponse, VerifyResponse } from "@/lib/types";

type Step = "phone" | "otp" | "profile";

export default function LoginPage() {
  const router = useRouter();
  const { status, hydrate, setSession } = useAuth();
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // If a valid session already exists, skip onboarding.
  useEffect(() => { hydrate(); }, [hydrate]);
  useEffect(() => { if (status === "authed") router.replace("/"); }, [status, router]);

  // Wraps each step: shows a loading state and turns failures into a message.
  async function run(fn: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Can't reach the server. It may be waking up, try again.");
    } finally {
      setBusy(false);
    }
  }

  const post = <T,>(path: string, body: object) =>
    api<T>(path, { method: "POST", body: JSON.stringify(body) });

  const submitPhone = () => run(async () => {
    await post("/auth/request-otp", { phone });
    setStep("otp");
  });

  const submitOtp = () => run(async () => {
    const r = await post<VerifyResponse>("/auth/verify-otp", { phone, otp });
    if (r.is_new_user) setStep("profile");
    else setSession(r.token!, r.user!);
  });

  const submitProfile = () => run(async () => {
    const r = await post<AuthResponse>("/auth/register", { phone, otp, display_name: name });
    setSession(r.token, r.user);
  });

  const input =
    "w-full rounded-xl border border-[var(--border)] bg-[var(--input-bg)] px-4 py-3 text-[var(--text)] outline-none placeholder:text-[var(--text-secondary)] focus:border-[var(--blue)]";
  const button =
    "w-full rounded-full bg-[var(--blue)] py-3 font-medium text-white transition-colors hover:bg-[var(--blue-hover)] disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--panel-bg)] px-4 py-8">
      <div className="w-full max-w-[400px] rounded-3xl border border-[var(--border)] bg-[var(--bg)] p-6 shadow-[0_18px_55px_rgba(20,30,60,0.10)] sm:p-8">
        <div className="mb-7 flex justify-center">
          <Image
            src="/signal-lockup-ultramarine.png"
            alt="Signal"
            width={269}
            height={77}
            priority
            className="h-auto w-36 sm:w-40"
          />
        </div>
        {step === "phone" && (
          <section className="space-y-5">
            <div className="space-y-1.5 text-center">
              <h1 className="text-xl font-semibold text-[var(--text)]">Welcome</h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Enter your account phone number. Demo code:{" "}
                <strong className="font-medium text-[var(--text)]">123456</strong>
              </p>
            </div>
            <label className="block space-y-2 text-sm font-medium">
              Phone number
              <input
                className={input}
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="Phone number"
                autoComplete="tel"
                inputMode="tel"
              />
            </label>
            <button
              type="button"
              className={button}
              disabled={busy || phone.replace(/\D/g, "").length < 7}
              onClick={submitPhone}
            >
              {busy ? "Please wait…" : "Continue"}
            </button>
          </section>
        )}
        {step === "otp" && (
          <section className="space-y-5">
            <div className="space-y-1.5 text-center">
              <h1 className="text-xl font-semibold text-[var(--text)]">Enter the code</h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Demo verification code for {phone}: <strong className="font-medium text-[var(--text)]">123456</strong>
              </p>
            </div>
            <input
              className={`${input} text-center text-lg tracking-[0.3em]`}
              aria-label="Verification code"
              value={otp}
              onChange={(event) => setOtp(event.target.value)}
              maxLength={6}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
            />
            <button
              type="button"
              className={button}
              disabled={busy || otp.length !== 6}
              onClick={submitOtp}
            >
              {busy ? "Verifying…" : "Verify"}
            </button>
            <button
              type="button"
              className="w-full text-sm font-medium text-[var(--blue)] hover:underline"
              onClick={() => {
                setStep("phone");
                setOtp("");
              }}
            >
              Change number
            </button>
          </section>
        )}
        {step === "profile" && (
          <section className="space-y-5">
            <div className="space-y-1.5 text-center">
              <h1 className="text-xl font-semibold text-[var(--text)]">Create your profile</h1>
              <p className="text-sm text-[var(--text-secondary)]">Choose the name others will see.</p>
            </div>
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[var(--blue)] text-3xl font-semibold text-white">
              {name.trim() ? name.trim()[0].toUpperCase() : "?"}
            </div>
            <input
              className={input}
              aria-label="Your name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Your name"
              maxLength={60}
            />
            <button
              type="button"
              className={button}
              disabled={busy || !name.trim()}
              onClick={submitProfile}
            >
              {busy ? "Creating profile…" : "Get started"}
            </button>
          </section>
        )}
        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-center text-sm text-red-700">{error}</p>}
      </div>
    </main>
  );
}