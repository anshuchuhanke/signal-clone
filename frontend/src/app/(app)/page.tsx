"use client";

import { useAuth } from "@/store/auth";

export default function Home() {
  const { user, logout } = useAuth();
  return (
    <main className="p-8">
      <p className="text-xl">Signed in as {user?.display_name} ({user?.phone})</p>
      <button onClick={logout} className="mt-4 rounded-lg bg-[#3A76F0] px-4 py-2 text-white">
        Log out
      </button>
    </main>
  );
}