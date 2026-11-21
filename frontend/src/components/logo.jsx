import { useId } from "react";
import { brand } from "@/config/brand.js";
import { cn } from "@/lib/utils";

/** Marca do app: o logo configurado (VITE_APP_LOGO_URL) ou um quadro de funil na cor de marca. */
export function LogoMark({ className }) {
  const gradient = useId();
  if (brand.logoUrl) {
    return <img src={brand.logoUrl} alt="" className={cn("size-8 rounded-lg object-contain", className)} />;
  }
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--brand-logo-from)" />
          <stop offset="1" stopColor="var(--brand-logo-to)" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${gradient})`} />
      <rect x="7" y="8" width="5" height="16" rx="2" fill="#fff" opacity="0.95" />
      <rect x="13.5" y="8" width="5" height="11" rx="2" fill="#fff" opacity="0.8" />
      <rect x="20" y="8" width="5" height="6.5" rx="2" fill="#fff" opacity="0.6" />
    </svg>
  );
}

export function Logo({ className, textClassName }) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2.5", className)}>
      <LogoMark className="shrink-0" />
      <span className={cn("truncate text-base font-semibold tracking-tight", textClassName)}>{brand.name}</span>
    </span>
  );
}
