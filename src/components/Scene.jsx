// Offline-friendly scenic backgrounds drawn with SVG. No external images.

function WheatRows() {
  const stalks = [];
  for (let i = 0; i < 90; i += 1) {
    const x = (i * 37) % 1600;
    const h = 60 + ((i * 53) % 110);
    const y = 900 - ((i * 29) % 40);
    stalks.push(
      <g key={i} opacity={0.25 + (i % 5) * 0.09} transform={`translate(${x} ${y}) rotate(${(i % 7) - 3})`}>
        <path d={`M0 0 C -4 -${h * 0.5}, 4 -${h * 0.8}, 0 -${h}`} stroke={i % 3 ? '#d9a13d' : '#8f7a3a'} strokeWidth="1.6" fill="none" />
        <ellipse cx="0" cy={-h} rx="4" ry="12" fill={i % 3 ? '#e0ad4b' : '#b39245'} />
      </g>
    );
  }
  return <g>{stalks}</g>;
}

function FieldScene() {
  return (
    <>
      <defs>
        <linearGradient id="fs-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#121712" />
          <stop offset="42%" stopColor="#3a3423" />
          <stop offset="62%" stopColor="#7a5a2c" />
          <stop offset="72%" stopColor="#3a3320" />
          <stop offset="100%" stopColor="#0d120d" />
        </linearGradient>
        <radialGradient id="fs-glow" cx="0.68" cy="0.52" r="0.42">
          <stop offset="0%" stopColor="#ffc56b" stopOpacity="0.85" />
          <stop offset="45%" stopColor="#e39a3f" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#e39a3f" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fs-field" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4c3f1e" />
          <stop offset="45%" stopColor="#242a16" />
          <stop offset="100%" stopColor="#080c08" />
        </linearGradient>
        <radialGradient id="fs-vig" cx="0.5" cy="0.45" r="0.75">
          <stop offset="55%" stopColor="#000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.62" />
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#fs-sky)" />
      <rect width="1600" height="900" fill="url(#fs-glow)" />
      <g fill="#1b211c" opacity="0.85">
        <ellipse cx="310" cy="120" rx="420" ry="70" />
        <ellipse cx="900" cy="70" rx="520" ry="80" />
        <ellipse cx="1320" cy="170" rx="360" ry="55" />
      </g>
      <path d="M0 520 L140 430 L260 470 L390 380 L520 455 L650 410 L800 470 L980 400 L1120 450 L1280 390 L1420 460 L1600 420 L1600 620 L0 620 Z" fill="#232a24" opacity="0.9" />
      <path d="M0 560 L200 500 L360 530 L540 470 L720 530 L900 490 L1090 540 L1280 485 L1450 530 L1600 500 L1600 640 L0 640 Z" fill="#161d18" />
      <rect y="560" width="1600" height="340" fill="url(#fs-field)" />
      <WheatRows />
      <rect y="640" width="1600" height="260" fill="url(#fs-vig)" />
      <g fill="#050805" opacity="0.72">
        <ellipse cx="170" cy="640" rx="70" ry="46" />
        <rect x="164" y="640" width="12" height="46" />
        <ellipse cx="1460" cy="620" rx="56" ry="36" />
        <rect x="1455" y="620" width="10" height="42" />
      </g>
      <rect width="1600" height="900" fill="url(#fs-vig)" />
    </>
  );
}

function ValleyScene() {
  const patches = [
    [0, 560, 260, 120, '#2a3a22'], [250, 590, 220, 110, '#3c3a1e'], [480, 560, 280, 130, '#24361f'],
    [770, 600, 240, 110, '#3b341c'], [1030, 560, 260, 140, '#20311d'], [1300, 590, 300, 150, '#2d341c'],
    [80, 690, 320, 150, '#1b2817'], [420, 710, 300, 140, '#2d2c18'], [750, 720, 340, 150, '#1c2a17'],
    [1110, 700, 340, 160, '#262d17'],
  ];
  return (
    <>
      <defs>
        <linearGradient id="vs-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0c1412" />
          <stop offset="45%" stopColor="#243029" />
          <stop offset="70%" stopColor="#5d4a2a" />
          <stop offset="100%" stopColor="#0a0f0c" />
        </linearGradient>
        <radialGradient id="vs-glow" cx="0.28" cy="0.58" r="0.45">
          <stop offset="0%" stopColor="#e8a94b" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#e8a94b" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="vs-vig" cx="0.5" cy="0.5" r="0.8">
          <stop offset="50%" stopColor="#000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.66" />
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#vs-sky)" />
      <rect width="1600" height="900" fill="url(#vs-glow)" />
      <path d="M0 520 L180 360 L320 430 L470 310 L640 420 L800 370 L960 450 L1140 350 L1300 430 L1450 380 L1600 450 L1600 640 L0 640 Z" fill="#18211d" />
      <path d="M0 560 L240 480 L430 520 L650 460 L880 530 L1080 480 L1300 540 L1600 490 L1600 660 L0 660 Z" fill="#111915" />
      <g opacity="0.5" fill="#c8b78e">
        <ellipse cx="500" cy="470" rx="260" ry="26" />
        <ellipse cx="1150" cy="520" rx="320" ry="30" />
      </g>
      {patches.map(([x, y, w, h, c], i) => (
        <rect key={i} x={x} y={y} width={w} height={h} fill={c} transform={`skewX(${i % 2 ? -8 : 6})`} opacity="0.95" />
      ))}
      <path d="M-20 640 C 280 590, 400 690, 700 670 S 1180 620, 1620 700 L1620 760 C 1180 690, 900 760, 620 740 S 240 690, -20 740 Z" fill="#6f7f8a" opacity="0.45" />
      <path d="M-20 900 L-20 800 C 320 760, 560 820, 840 800 S 1350 750, 1620 810 L1620 900 Z" fill="#0a100c" />
      <rect width="1600" height="900" fill="url(#vs-vig)" />
    </>
  );
}

function LeafScene() {
  return (
    <>
      <defs>
        <linearGradient id="ls-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0e1c14" />
          <stop offset="55%" stopColor="#1d3323" />
          <stop offset="100%" stopColor="#0a130e" />
        </linearGradient>
        <linearGradient id="ls-leaf" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3d6b44" />
          <stop offset="100%" stopColor="#132a1b" />
        </linearGradient>
        <radialGradient id="ls-vig" cx="0.5" cy="0.45" r="0.75">
          <stop offset="55%" stopColor="#000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.6" />
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#ls-bg)" />
      <g opacity="0.9">
        <path d="M-60 760 C 260 420, 620 250, 1080 120 C 1040 520, 720 800, 180 940 Z" fill="url(#ls-leaf)" />
        <path d="M-60 760 C 380 560, 720 380, 1080 120" stroke="#7fae74" strokeWidth="7" fill="none" opacity="0.55" />
        <path d="M240 640 C 360 520, 430 470, 520 400 M420 560 C 500 480, 560 450, 640 350" stroke="#79a56f" strokeWidth="3" fill="none" opacity="0.4" />
        <path d="M1660 840 C 1420 560, 1160 380, 860 300 C 900 600, 1140 820, 1540 980 Z" fill="#1a3322" opacity="0.85" />
        <path d="M1660 840 C 1340 650, 1080 470, 860 300" stroke="#86b07b" strokeWidth="5" fill="none" opacity="0.35" />
        <path d="M1180 820 C 1320 640, 1420 500, 1560 420 C 1560 660, 1460 820, 1300 940 Z" fill="#24402a" opacity="0.55" />
      </g>
      <rect width="1600" height="900" fill="url(#ls-vig)" />
    </>
  );
}

export default function Scene({ variant = 'field', className = '' }) {
  return (
    <div className={`scene scene--${variant} ${className}`} aria-hidden="true">
      <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="scene-svg">
        {variant === 'valley' ? <ValleyScene /> : variant === 'leaf' ? <LeafScene /> : <FieldScene />}
      </svg>
    </div>
  );
}
