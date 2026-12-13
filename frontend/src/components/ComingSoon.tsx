export default function ComingSoon({ title }: { title: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 text-center">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="text-sm text-[var(--text-secondary)]">Coming soon</p>
    </div>
  );
}
