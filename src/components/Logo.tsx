interface LogoProps {
  className?: string
}

export function Logo({ className }: LogoProps) {
  return (
    <svg viewBox="0 0 44 44" aria-hidden="true" className={className}>
      <rect width="44" height="44" rx="10" fill="#48a260" />
      <path d="M13 14v16M13 25h14" fill="none" stroke="#09090b" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="13" cy="10.5" r="4" fill="#09090b" />
      <circle cx="13" cy="33.5" r="4" fill="#09090b" />
      <rect x="26" y="21" width="9" height="8" rx="3" fill="#09090b" />
    </svg>
  )
}
