/**
 * The site's mark: a square, squared. The small filled square sits where the
 * exponent goes in CS².
 */
export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="2" y="8" width="22" height="22" rx="3" fill="none" stroke="currentColor" strokeWidth="3" />
      <rect x="19" y="1" width="12" height="12" rx="2" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />
    </svg>
  );
}

export function Logo() {
  return (
    <a href="#" className="flex items-center gap-2.5 text-ink no-underline">
      <LogoMark />
      <span className="text-lg leading-none font-extrabold tracking-tight">
        CS<sup className="text-[0.65em] font-extrabold">2</sup> for Everyone
      </span>
    </a>
  );
}
