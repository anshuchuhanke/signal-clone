"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/store/auth";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { status, hydrate } = useAuth();

  useEffect(() => { hydrate(); }, [hydrate]);
  useEffect(() => { if (status === "guest") router.replace("/login"); }, [status, router]);

  if (status !== "authed") {
    return <div className="flex h-screen items-center justify-center text-gray-500">Loading…</div>;
  }
  return <>{children}</>;
}