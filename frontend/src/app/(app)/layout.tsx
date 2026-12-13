import { Suspense } from "react";
import AppShell, { Loading } from "@/components/AppShell";

// Wraps EVERY page inside the (app) folder. This file stays a SERVER component.
// The client-side work (guard + 3-column layout) lives in <AppShell>. Next 16 needs
// anything that reads the URL (usePathname) to sit inside <Suspense>, otherwise the
// production build fails with "blocking-prerender-client-hook".
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Loading />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
