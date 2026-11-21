import { useId } from "react";
import { cn } from "@/lib/utils";

/** Marca do simple-crm: um quadro de funil estilizado. */
export function LogoMark({ className }) {
  const gradient = useId();
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6366f1" />
          <stop offset="1" stopColor="#7c3aed" />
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
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className={cn("text-base font-semibold tracking-tight", textClassName)}>simple-crm</span>
    </span>
  );
}
