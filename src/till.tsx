import type { Mood } from "./facts.js";

/** Till, the cash register. The face is the screen; the drawer slides out at the bottom. */
export function Till({ mood, says, open }: { mood: Mood; says: string; open?: boolean }) {
  const eye = (x: number) => {
    if (mood === "happy") return <path d={`M${x - 15} 112 q15 -20 30 0`} className="face-line" />;
    if (mood === "shock") return <g><circle cx={x} cy="108" r="19" fill="#fff" /><circle cx={x} cy="108" r="7" fill="#241452" /></g>;
    if (mood === "lost") return <path d={`M${x - 11} 97 l22 22 m0 -22 l-22 22`} className="face-line" />;
    return <ellipse cx={x} cy="108" rx="9" ry={mood === "hmm" ? 7 : 13} fill="#baffd9" className={mood === "scan" ? "eye scan-eye" : "eye"} />;
  };
  const mouth = {
    idle: <path d="M196 134 q24 18 48 0" className="face-line" />,
    scan: <path d="M204 140 h32" className="face-line" />,
    happy: <path d="M190 130 q30 40 60 0z" fill="#ff70a6" stroke="#baffd9" strokeWidth="5" strokeLinejoin="round" />,
    hmm: <path d="M196 142 q12 -12 24 0 t24 0" className="face-line" />,
    shock: <ellipse cx="220" cy="146" rx="13" ry="16" fill="#ff70a6" />,
    lost: <path d="M196 148 q24 -18 48 0" className="face-line" />,
  }[mood];
  const keys = ["#ffd166", "#2bc48a", "#fff", "#7bdff2", "#ff70a6", "#fff", "#2bc48a", "#ffd166", "#fff", "#ff70a6", "#7bdff2", "#fff"];
  return (
    <svg className={`till till-${mood}${open ? " till-open" : ""}`} viewBox="0 0 440 440" role="img" aria-label={`Till says: ${says}`}>
      <g className="till-drawer">
        <ellipse cx="220" cy="418" rx="200" ry="14" fill="#241452" opacity=".18" />
        <rect x="44" y="300" width="352" height="108" rx="12" fill="#8f1029" stroke="#241452" strokeWidth="7" />
        <g className="drawer-coins">{[70, 114, 158, 202, 246, 290, 334, 372].map((x, i) => <circle key={x} cx={x} cy={i % 2 ? 358 : 350} r="19" fill={i % 3 ? "#ffd166" : "#ffb703"} stroke="#241452" strokeWidth="5" />)}</g>
        <rect x="38" y="366" width="364" height="48" rx="12" fill="#f94144" stroke="#241452" strokeWidth="7" />
        <rect x="190" y="382" width="60" height="15" rx="7" fill="#ffd166" stroke="#241452" strokeWidth="5" />
      </g>
      <path d="M44 222 L78 190 H362 L396 222 V332 H44Z" fill="#f94144" stroke="#241452" strokeWidth="8" strokeLinejoin="round" />
      <path d="M58 226 L84 202 H356 L382 226Z" fill="#ff7b72" />
      <rect x="188" y="176" width="64" height="24" fill="#c81d3a" stroke="#241452" strokeWidth="7" />
      <rect x="86" y="36" width="268" height="148" rx="26" fill="#f94144" stroke="#241452" strokeWidth="8" />
      <rect x="106" y="54" width="228" height="112" rx="16" fill="#1b6b5a" stroke="#241452" strokeWidth="6" />
      <path d="M118 66 h70 l-34 42 h-36z" fill="#fff" opacity=".1" />
      <g className="face">{eye(176)}{eye(264)}{mouth}</g>
      {mood === "scan" ? <rect x="110" y="60" width="220" height="6" fill="#ff4d6d" className="beam" /> : null}
      <g>{keys.map((c, i) => <rect key={i} className="key" style={{ animationDelay: `${(i * 137) % 700}ms` }} x={84 + (i % 6) * 47} y={238 + Math.floor(i / 6) * 44} width="37" height="34" rx="9" fill={c} stroke="#241452" strokeWidth="5" />)}</g>
      <g className="flag"><path d="M220 36 V14" stroke="#241452" strokeWidth="7" /><circle cx="220" cy="12" r="9" fill="#ffd166" stroke="#241452" strokeWidth="5" /></g>
    </svg>
  );
}
