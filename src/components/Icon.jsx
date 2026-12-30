// Small inline icon set (stroke icons, 24x24 viewBox).
const P = {
  leaf: <><path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14" /><path d="M5 19c2-5 5-8 10-10" /></>,
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.2" /></>,
  market: <><path d="M4 9l2-5h12l2 5" /><path d="M4 9v11h16V9" /><path d="M9 20v-6h6v6" /></>,
  map: <><path d="M9 4L4 6v14l5-2 6 2 5-2V4l-5 2-6-2z" /><path d="M9 4v14M15 6v14" /></>,
  shield: <><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M9 12l2 2 4-4" /></>,
  phone: <><rect x="7" y="2.5" width="10" height="19" rx="2" /><path d="M11 18.5h2" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></>,
  bolt: <><path d="M13 2L5 14h6l-1 8 8-12h-6z" /></>,
  recycle: <><path d="M7 17l-2-4 4-3" /><path d="M5 13l5-8 4 6" /><path d="M14 11l4 1-2 4" /><path d="M18 16l-4 4H8" /><path d="M11 20l-3-3" /></>,
  doc: <><path d="M6 3h9l4 4v14H6z" /><path d="M15 3v4h4" /><path d="M9 12h7M9 16h5" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0014 0" /><path d="M12 18v3" /></>,
  play: <><path d="M7 5l12 7-12 7z" /></>,
  stop: <><rect x="6" y="6" width="12" height="12" rx="1" /></>,
  printer: <><path d="M7 8V3h10v5" /><rect x="4" y="8" width="16" height="8" rx="1" /><path d="M7 14h10v7H7z" /></>,
  arrow: <><path d="M5 12h14" /><path d="M13 6l6 6-6 6" /></>,
  check: <><path d="M5 12l5 5 9-10" /></>,
  alert: <><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17v.5" /></>,
  close: <><path d="M6 6l12 12M18 6L6 18" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>,
  drop: <><path d="M12 3c4 5 7 8 7 12a7 7 0 01-14 0c0-4 3-7 7-12z" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19" /></>,
  cloud: <><path d="M7 18a4 4 0 010-8 5.5 5.5 0 0110.5-1.5A4 4 0 0117 18z" /></>,
  rain: <><path d="M7 15a4 4 0 010-8 5.5 5.5 0 0110.5-1.5A4 4 0 0117 15z" /><path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3" /></>,
  logout: <><path d="M10 4H5v16h5" /><path d="M14 8l4 4-4 4" /><path d="M18 12H9" /></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
  home: <><path d="M4 11l8-7 8 7" /><path d="M6 10v10h12V10" /></>,
  pin: <><path d="M12 21s7-6 7-12a7 7 0 10-14 0c0 6 7 12 7 12z" /><circle cx="12" cy="9" r="2.5" /></>,
  truck: <><path d="M3 6h11v10H3z" /><path d="M14 9h4l3 3v4h-7z" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></>,
  rupee: <><path d="M7 4h10M7 8h10M7 4c5 0 7 2 7 4s-2 4-7 4l7 8" /></>,
  wheat: <><path d="M12 21V9" /><path d="M12 9c-3 0-5-2-5-5 3 0 5 2 5 5zM12 9c3 0 5-2 5-5-3 0-5 2-5 5zM12 15c-3 0-5-2-5-5 3 0 5 2 5 5zM12 15c3 0 5-2 5-5-3 0-5 2-5 5z" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  minus: <><path d="M5 12h14" /></>,
  grid: <><rect x="4" y="4" width="7" height="7" /><rect x="13" y="4" width="7" height="7" /><rect x="4" y="13" width="7" height="7" /><rect x="13" y="13" width="7" height="7" /></>,
  message: <><rect x="3" y="5" width="18" height="13" rx="2" /><path d="M7 10h.01M12 10h.01M17 10h.01" strokeWidth="2.4" /><path d="M7 18l-2 3v-3" /></>,
  download: <><path d="M12 4v11" /><path d="M7 11l5 5 5-5" /><path d="M5 20h14" /></>,
  speaker: <><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M16 9c1.5 1.5 1.5 4.5 0 6M19 6c3 3 3 9 0 12" /></>,
  eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  megaphone: <><path d="M4 10v4l12 5V5z" /><path d="M16 8a3 3 0 010 8" /><path d="M7 15l1 4h3l-1-4" /></>,
  rupee2: <><path d="M7 4h10M7 8h10M7 4c5 0 7 2 7 4s-2 4-7 4l7 8" /></>,
  tree: <><path d="M12 3l5 8h-3l4 6H6l4-6H7z" /><path d="M12 17v4" /></>,
};

export default function Icon({ name, size = 20, strokeWidth = 1.7, className = '', style }) {
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={style}
    >
      {P[name] || P.leaf}
    </svg>
  );
}
