/**
 * Shared stroke icons — single source for the product's icon set (tasteskill
 * rule: one grid family, uniform 1.5 stroke). Icons are decorative by
 * default (`aria-hidden`): pair with an aria-label or visually-hidden text
 * when the icon is the only content of a control.
 */
import { svgProps, type IconProps } from "./svg-props.ts";
export { RefreshIcon, CloseIcon } from "./ShellIcons.tsx";

export function GearIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M6.7 1.3h2.6l.36 1.5c.4.16.79.38 1.14.65l1.48-.45 1.3 2.25-1.12 1.04c.03.24.04.47.04.71s-.01.47-.04.71l1.12 1.04-1.3 2.25-1.48-.45c-.35.27-.73.49-1.14.65l-.36 1.5H6.7l-.36-1.5a5.3 5.3 0 0 1-1.14-.65L3.72 11l-1.3-2.25 1.12-1.04A5.8 5.8 0 0 1 3.5 7c0-.24.01-.47.04-.71L2.42 5.25 3.72 3l1.48.45c.35-.27.73-.49 1.14-.65l.36-1.5Z" />
      <circle cx="8" cy="7" r="1.75" />
    </svg>
  );
}

/** Session settings: model, permissions, sandbox. */
export function SlidersIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M2.5 5h6M11.5 5h2M2.5 11h2M7.5 11h6" />
      <circle cx="10" cy="5" r="1.5" />
      <circle cx="6" cy="11" r="1.5" />
    </svg>
  );
}

export function SkillsIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M3 3.5h4v4H3zM9 8.5h4v4H9zM7 5.5h2M5 7.5v3h4" />
    </svg>
  );
}

export function MemoryIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M4 2.5h8v11H4zM6 5h4M6 7h4M6 9h2" />
    </svg>
  );
}

export function ConnectorsIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M5 3H3v10h2M11 3h2v10h-2M5 8h6M8 5v6" />
    </svg>
  );
}

export function CronIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <circle cx="8" cy="8" r="5.5" />
      <path d="M8 5v3l2 1.5" />
    </svg>
  );
}

/** Usage: what the server's ledger recorded. */
export function UsageIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M2.5 13.5h11" />
      <path d="M4.5 11V8.5M8 11V4.5M11.5 11V7" />
    </svg>
  );
}

/** Expert teams: several people on one task. */
export function ExpertsIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <circle cx="8" cy="5" r="2" />
      <path d="M4.5 13c0-2 1.57-3.5 3.5-3.5s3.5 1.5 3.5 3.5" />
      <circle cx="3.5" cy="6.5" r="1.5" />
      <path d="M1.25 12.5c0-1.45.85-2.55 2.15-2.85" />
      <circle cx="12.5" cy="6.5" r="1.5" />
      <path d="M14.75 12.5c0-1.45-.85-2.55-2.15-2.85" />
    </svg>
  );
}

export function ModelsIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <ellipse cx="8" cy="3.5" rx="5.5" ry="2" />
      <path d="M2.5 3.5v4c0 1.1 2.46 2 5.5 2s5.5-.9 5.5-2v-4M2.5 7.5v4c0 1.1 2.46 2 5.5 2s5.5-.9 5.5-2v-4" />
    </svg>
  );
}

export function ChevronDownIcon({ size = 14, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 14 14", className)}>
      <path d="M3.5 5.25 7 8.75l3.5-3.5" />
    </svg>
  );
}

export function MicrophoneIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 20 20", className)}>
      <rect x="7" y="1.5" width="6" height="11" rx="3" />
      <path d="M4 9.5a6 6 0 0 0 12 0M10 15.5v3" />
    </svg>
  );
}

export function CheckIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="m3.4 8.2 2.8 2.8 6.4-6.4" />
    </svg>
  );
}

export function ShieldIcon({
  size = 16,
  className,
  dangerous = false,
}: IconProps & { dangerous?: boolean }) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M8 1.1 14 3.35v3.32c0 4.55-3.42 6.57-6 7.56-2.58-.99-6-3.01-6-7.56V3.35L8 1.1Z" />
      {dangerous ? (
        <path
          d="M8.7 4.5v4H7.3v-4h1.4Zm0 5v1.5H7.3V9.5h1.4Z"
          fill="currentColor"
          stroke="none"
        />
      ) : (
        <path d="m5 7.8 1.9 1.9L11.2 5" />
      )}
    </svg>
  );
}

export function EyeIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M1.5 8s2.2-4 6.5-4 6.5 4 6.5 4-2.2 4-6.5 4-6.5-4-6.5-4Z" />
      <circle cx="8" cy="8" r="2" />
    </svg>
  );
}

export function PencilIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="m3 11.5-.5 3 3-.5L14 5.5 10.5 2 3 11.5Z" />
      <path d="m8.8 3.7 3.5 3.5M2.5 14.5l2-2" />
    </svg>
  );
}

export function SearchIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <circle cx="7" cy="7" r="4.25" />
      <path d="m10.25 10.25 3.25 3.25" />
    </svg>
  );
}

/** Outline star; the caller fills it (`fill: currentColor`) when starred. */
export function StarIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="m8 1.9 1.85 3.76 4.15.6-3 2.93.71 4.13L8 11.37l-3.71 1.95.71-4.13-3-2.93 4.15-.6L8 1.9Z" />
    </svg>
  );
}

export function FileIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M4 1.75h4.5L12 5.25v9H4v-12.5Z" />
      <path d="M8.5 1.75v3.5H12M6 8h4M6 10.5h4" />
    </svg>
  );
}

export function FolderIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 18 18", className)}>
      <path d="M2.25 4.5c0-.69.56-1.25 1.25-1.25h3.13l1.25 1.5h6.62c.69 0 1.25.56 1.25 1.25v7.25c0 .69-.56 1.25-1.25 1.25h-11c-.69 0-1.25-.56-1.25-1.25V4.5Z" />
    </svg>
  );
}

export function PlusIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M8 3v10M3 8h10" />
    </svg>
  );
}

export function ArrowLeftIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 15 15", className)}>
      <path d="m8.75 3.25-4.25 4.25 4.25 4.25M4.75 7.5h6" />
    </svg>
  );
}

export function ArrowUpIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M8 13V3m-4 4 4-4 4 4" />
    </svg>
  );
}

export function PanelRightIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <rect x="2" y="2.75" width="12" height="10.5" rx="1.75" />
      <path d="M10 2.75v10.5" />
    </svg>
  );
}

export function LinkIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M6.75 9.25a2.75 2.75 0 0 0 3.9 0l2.1-2.1a2.75 2.75 0 0 0-3.9-3.9l-.7.7" />
      <path d="M9.25 6.75a2.75 2.75 0 0 0-3.9 0l-2.1 2.1a2.75 2.75 0 0 0 3.9 3.9l.7-.7" />
    </svg>
  );
}

/** A four-point spark: What's new (N74). */
export function SparkIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 24 24", className)}>
      <path d="M12 3.5c.6 4.3 2.2 5.9 6.5 6.5-4.3.6-5.9 2.2-6.5 6.5-.6-4.3-2.2-5.9-6.5-6.5 4.3-.6 5.9-2.2 6.5-6.5Z" />
      <path d="M18.5 15.5v4M16.5 17.5h4" />
    </svg>
  );
}

export function BookOpenIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M2 3.25h4.25c.97 0 1.75.78 1.75 1.75v8.25c0-.69-.56-1.25-1.25-1.25H2v-8.75Z" />
      <path d="M14 3.25H9.75C8.78 3.25 8 4.03 8 5v8.25c0-.69.56-1.25 1.25-1.25H14v-8.75Z" />
    </svg>
  );
}

export function GlobeIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <circle cx="8" cy="8" r="5.75" />
      <path d="M2.5 8h11M8 2.25c1.7 1.6 2.5 3.6 2.5 5.75S9.7 12.15 8 13.75C6.3 12.15 5.5 10.15 5.5 8S6.3 3.85 8 2.25Z" />
    </svg>
  );
}

export function StickyNoteIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M3 2.5h10v7.5L10 13.5H3v-11Z" />
      <path d="M10 10v3.5M10 10h3M5.5 5.75h5M5.5 8.25h3.5" />
    </svg>
  );
}

export function UploadIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M8 10.75V2.75m-3 3 3-3 3 3" />
      <path d="M2.75 10.75v1.75c0 .55.45 1 1 1h8.5c.55 0 1-.45 1-1v-1.75" />
    </svg>
  );
}

export function DownloadIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M8 2.5v8m-3-3 3 3 3-3" />
      <path d="M2.75 11v1.5c0 .55.45 1 1 1h8.5c.55 0 1-.45 1-1V11" />
    </svg>
  );
}

export function TrashIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M2.75 4.25h10.5M6 4.25V2.75h4v1.5M4.25 4.25l.6 9c.04.55.5 1 1.05 1h4.2c.55 0 1.01-.45 1.05-1l.6-9" />
    </svg>
  );
}

export function CopyIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.25" />
      <path d="M10.5 5.5V3.75c0-.69-.56-1.25-1.25-1.25h-5.5c-.69 0-1.25.56-1.25 1.25v5.5c0 .69.56 1.25 1.25 1.25H5.5" />
    </svg>
  );
}

export function ExpandIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M9.75 2.5h3.75v3.75M13.5 2.5 9 7M6.25 13.5H2.5V9.75M2.5 13.5 7 9" />
    </svg>
  );
}

export function LockIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <rect x="3.25" y="7" width="9.5" height="6.75" rx="1.5" />
      <path d="M5.5 7V5.25a2.5 2.5 0 0 1 5 0V7" />
    </svg>
  );
}

export function AlertTriangleIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M8 2.25 14 13.25H2L8 2.25Z" />
      <path d="M8 6.25v3.25M8 11.5h.01" />
    </svg>
  );
}

export function LayersIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M8 2.25 14 5.5 8 8.75 2 5.5 8 2.25Z" />
      <path d="M2 8.25 8 11.5l6-3.25M2 11 8 14.25 14 11" />
    </svg>
  );
}

export function SunIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <circle cx="8" cy="8" r="3" />
      <path d="M8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.6 3.6l1.05 1.05M11.35 11.35l1.05 1.05M12.4 3.6l-1.05 1.05M4.65 11.35 3.6 12.4" />
    </svg>
  );
}

export function MoonIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M13.25 9.85A5.5 5.5 0 0 1 6.15 2.75a5.75 5.75 0 1 0 7.1 7.1Z" />
    </svg>
  );
}

export function SpaceIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 20 20", className)}>
      <path d="M6 5.4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-1.5" />
      <path d="M4 5.5h5.2L14.5 11v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7.5a2 2 0 0 1 2-2Z" />
      <path d="M9 5.5V9a2 2 0 0 0 2 2h3.5" />
    </svg>
  );
}

export function PluginsIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 20 20", className)}>
      <rect x="2" y="2" width="6" height="6" rx="1.8" />
      <rect x="12" y="2" width="6" height="6" rx="1.8" />
      <rect x="2" y="12" width="6" height="6" rx="1.8" />
      <path d="M12 15h6m-3-3v6" />
    </svg>
  );
}

export function GitForkIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <circle cx="4.5" cy="3.5" r="1.75" />
      <circle cx="11.5" cy="3.5" r="1.75" />
      <circle cx="8" cy="12.5" r="1.75" />
      <path d="M4.5 5.25v1.25a2 2 0 0 0 2 2h3a2 2 0 0 0 2-2V5.25M8 8.5v2.25" />
    </svg>
  );
}

export function ShareExportIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <path d="M8 2.25v7.25M5.25 4.75 8 2l2.75 2.75" />
      <path d="M3.25 9.25v3a1.5 1.5 0 0 0 1.5 1.5h6.5a1.5 1.5 0 0 0 1.5-1.5v-3" />
    </svg>
  );
}

export function SmartphoneIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size, "0 0 16 16", className)}>
      <rect x="4.25" y="1.75" width="7.5" height="12.5" rx="1.75" />
      <path d="M7.25 11.75h1.5" />
    </svg>
  );
}
