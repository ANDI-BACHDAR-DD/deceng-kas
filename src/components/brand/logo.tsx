/** A message that is also a coin with a slot: money, written down as fast as a chat. The same drawing makes the app icons, in scripts/build-icons.mjs. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" className={className}>
      <path d="M100 16a80 80 0 1 1-42 148l-32 14a7 7 0 0 1-9-9l13-33A80 80 0 0 1 100 16Z" fill="#6366F1" />
      <circle cx="100" cy="96" r="47" fill="#10B981" />
      <rect x="91" y="68" width="18" height="56" rx="9" fill="#04130D" />
    </svg>
  );
}
