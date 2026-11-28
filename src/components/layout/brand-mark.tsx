/**
 * Smart Property Solutions logo mark: a drone above a land plot.
 * Text lives beside it in the header and footer, so the mark is decorative.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={className ? `brand-mark ${className}` : "brand-mark"} aria-hidden="true">
      <svg viewBox="0 0 64 64" width="26" height="26" fill="none" role="presentation">
        {/* Drone: rotor bar and two rotors */}
        <line x1="13" y1="20" x2="51" y2="20" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="13" cy="20" rx="7" ry="2.7" stroke="currentColor" strokeWidth="2.4" />
        <ellipse cx="51" cy="20" rx="7" ry="2.7" stroke="currentColor" strokeWidth="2.4" />
        <rect x="26" y="16.5" width="12" height="9.5" rx="3.2" stroke="currentColor" strokeWidth="2.6" />
        <circle cx="32" cy="27.5" r="1.9" fill="currentColor" />
        {/* Land plot seen from above */}
        <path d="M16 52 L25 39 L50 43 L43 55 Z" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="round" />
        <circle cx="25" cy="39" r="2.2" fill="currentColor" />
      </svg>
    </span>
  );
}
