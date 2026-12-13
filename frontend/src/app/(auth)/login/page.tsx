"use client";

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

  const input = "w-full rounded-lg border border-gray-300 px-4 py-3 text-lg outline-none focus:border-[#3A76F0]";
  const button = "w-full rounded-full bg-[#3A76F0] py-3 font-medium text-white disabled:opacity-50";

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-100 p-4">
      <div className="w-full max-w-sm space-y-5 rounded-2xl bg-white p-8 shadow">
        {step === "phone" && (
          <>
            <h1 className="text-2xl font-semibold">Your phone number</h1>
            <p className="text-sm text-gray-500">Enter your phone number to get started. Demo: +15550100001</p>
            <input className={input} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555 010 0001" />
            <button className={button} disabled={busy || phone.length < 7} onClick={submitPhone}>Next</button>
          </>
        )}
        {step === "otp" && (
          <>
            <h1 className="text-2xl font-semibold">Enter the code</h1>
            <p className="text-sm text-gray-500">We sent a code to {phone}. (Demo code: 123456)</p>
            <input className={input} value={otp} onChange={(e) => setOtp(e.target.value)} maxLength={6} inputMode="numeric" placeholder="000000" />
            <button className={button} disabled={busy || otp.length !== 6} onClick={submitOtp}>Verify</button>
            <button className="w-full text-sm text-[#3A76F0]" onClick={() => setStep("phone")}>Wrong number?</button>
          </>
        )}
        {step === "profile" && (
          <>
            <h1 className="text-2xl font-semibold">Your profile</h1>
            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-[#3A76F0] text-3xl font-semibold text-white">
              {name.trim() ? name.trim()[0].toUpperCase() : "?"}
            </div>
            <input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={60} />
            <button className={button} disabled={busy || !name.trim()} onClick={submitProfile}>Get started</button>
          </>
        )}
        {error && <p className="text-center text-sm text-red-600">{error}</p>}
      </div>
    </main>
  );
}