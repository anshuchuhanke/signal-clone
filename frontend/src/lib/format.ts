// The API sends UTC timestamps WITHOUT a "Z". JavaScript would read them as local
// time (5.5h off for India), so we add the "Z" ourselves.
export const parseUtc = (s: string) =>
  new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s + "Z");

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const clock = (d: Date) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

function dayDiff(d: Date, now = new Date()) {
  return Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
}

// Chat list: "Now", "20m", then "9:30 AM" today, "Tue" this week, "Dec 4" older.
export function formatListTime(iso: string): string {
  const d = parseUtc(iso);
  const mins = Math.floor((Date.now() - d.getTime()) / 60_000);
  if (mins < 1) return "Now";
  if (mins < 60) return `${mins}m`;
  const days = dayDiff(d);
  if (days <= 0) return clock(d);
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString([], { weekday: "short" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

// Inside a bubble: "Now", "30m", then clock time, then "Dec 4, 3:42 PM".
export function formatBubbleTime(iso: string): string {
  const d = parseUtc(iso);
  const mins = Math.floor((Date.now() - d.getTime()) / 60_000);
  if (mins < 1) return "Now";
  if (mins < 60) return `${mins}m`;
  if (dayDiff(d) <= 0) return clock(d);
  return `${d.toLocaleDateString([], { month: "short", day: "numeric" })}, ${clock(d)}`;
}

// Date separator between days: "Today", "Yesterday", "Mon, Dec 7".
export function formatDay(iso: string): string {
  const d = parseUtc(iso);
  const diff = dayDiff(d);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

export const dayKey = (iso: string) => startOfDay(parseUtc(iso));
