"use client";

import { useEffect, useRef, useState } from "react";

export default function ToastHost() {
  const [message, setMessage] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const show = (event: Event) => {
      const text = (event as CustomEvent<{ message?: string }>).detail?.message;
      if (!text) return;
      setMessage(text);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setMessage(""), 4000);
    };
    window.addEventListener("signal:toast", show);
    return () => {
      window.removeEventListener("signal:toast", show);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  if (!message) return null;
  return (
    <div
      role="status"
      className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-[var(--text)] px-4 py-3 text-sm text-[var(--bg)] shadow-lg md:left-auto md:right-5 md:translate-x-0"
    >
      {message}
    </div>
  );
}
