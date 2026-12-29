/** Icons used before the optional workspace surfaces have loaded. */
import { svgProps, type IconProps } from "./svg-props.ts";

export function RefreshIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" />
      <path d="M13.5 1.5v3h-3" />
    </svg>
  );
}

export function CloseIcon({ size = 14, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 14 14", className)}>
      <path d="m3.5 3.5 7 7m0-7-7 7" />
    </svg>
  );
}

export function MenuIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M3 4h10M3 8h10M3 12h10" />
    </svg>
  );
}

export function HelpIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 24 24", className)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.6" />
      <circle cx="12" cy="17" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function MoreIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M3 8h.01M8 8h.01M13 8h.01" strokeWidth={2.5} />
    </svg>
  );
}

export function CloudIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 20 20", className)}>
      <path d="M5 15.75a3.75 3.75 0 0 1-.6-7.45 5.6 5.6 0 0 1 10.92-.37A4 4 0 0 1 15 15.75Z" />
      <circle cx="10" cy="10.5" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}
