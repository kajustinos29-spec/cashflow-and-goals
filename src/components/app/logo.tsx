export function Logo({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <rect width="32" height="32" rx="8" className="fill-primary" />
        <circle cx="11" cy="11" r="4" className="fill-accent" />
        <circle cx="21" cy="11" r="4" className="fill-card" />
        <circle cx="11" cy="21" r="4" className="fill-card" />
        <circle cx="21" cy="21" r="4" className="fill-accent" />
      </svg>
      <span className="text-lg font-extrabold tracking-tight text-primary">VERDIN</span>
    </div>
  );
}
