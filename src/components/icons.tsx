import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement>;
const base = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

export const Logo = (p: P) => (
  <svg viewBox="0 0 40 40" width={32} height={32} aria-hidden {...p}>
    <defs>
      <linearGradient id="tl-g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#6d83ff" />
        <stop offset="1" stopColor="#22e3a5" />
      </linearGradient>
    </defs>
    <rect x="1" y="1" width="38" height="38" rx="11" fill="#0b1020" stroke="url(#tl-g)" strokeWidth="2" />
    <path d="M9 20c3-5.2 6.8-7.8 11-7.8S28 14.8 31 20c-3 5.2-6.8 7.8-11 7.8S12 25.2 9 20Z" fill="none" stroke="url(#tl-g)" strokeWidth="2.4" />
    <circle cx="20" cy="20" r="3.6" fill="#22e3a5" />
    <path d="M27 27l5 5" stroke="#6d83ff" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

export const Check = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);
export const Cross = (p: P) => (
  <svg {...base} {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
export const Alert = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 8v5M12 16.5v.5" />
  </svg>
);
export const Info = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 11v6M12 7.5v.5" />
  </svg>
);
export const Upload = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
  </svg>
);
export const Shield = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 3l7 3v6c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6l7-3Z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
);
export const Clock = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </svg>
);
export const Copy = (p: P) => (
  <svg {...base} {...p}>
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
  </svg>
);
export const Chat = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 20l1.5-4A8 8 0 1 1 8 18.6L4 20Z" />
  </svg>
);
export const Refresh = (p: P) => (
  <svg {...base} {...p}>
    <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" />
  </svg>
);
export const Arrow = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);
export const Layers = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 3l9 5-9 5-9-5 9-5ZM3 13l9 5 9-5" />
  </svg>
);
export const Bank = (p: P) => (
  <svg {...base} {...p}>
    <path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" />
  </svg>
);
export const Fingerprint = (p: P) => (
  <svg {...base} {...p}>
    <path d="M6.5 18c1-2 1.5-4 1.5-6a4 4 0 0 1 8 0c0 2.5-.4 5-1.5 7.5M12 12c0 3-.6 5.5-2 8M16 7.5A6 6 0 0 0 6 12M18 12c0 1.6-.2 3-.5 4.3" />
  </svg>
);
export const Sparkle = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2Z" />
  </svg>
);
