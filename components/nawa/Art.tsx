import type { GameId } from "@/lib/nawa/types";

/** لون كل لعبة ورسمتها على البطاقات */
export const TINT: Record<GameId, string> = {
  barq: "#7c4dff",
  xo: "#ff6b57",
  connect4: "#2563eb",
  uno: "#d92d3a",
  jackaroo: "#8a4b1f",
  rummy: "#2b2a33",
  ludo: "#1f9d63",
};

export function Mark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="11" cy="13" r="7" fill="#ff5a4f" />
      <circle cx="53" cy="13" r="7" fill="#4aa8ff" />
      <circle cx="11" cy="51" r="7" fill="#58c26a" />
      <circle cx="53" cy="51" r="7" fill="#b58cff" />
      <path d="M32 4c12 9 17 18 17 28s-5 19-17 28C20 51 15 42 15 32S20 13 32 4z" fill="#ffc53d" />
      <path d="M32 18v28" stroke="#08302e" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

const T = "Tajawal, sans-serif";

export default function Art({ id, className }: { id: GameId; className?: string }) {
  return (
    <svg viewBox="0 0 200 130" className={className} aria-hidden="true" direction="ltr">
      {ART[id]}
    </svg>
  );
}

const tile = (x: number, y: number, r: number, text: string, color: string) => (
  <g key={text + x} transform={`translate(${x} ${y}) rotate(${r})`}>
    <rect x="-17" y="-23" width="34" height="46" rx="6" fill="#fff6df" stroke="#0003" />
    <text y="7" textAnchor="middle" fontFamily={T} fontWeight="900" fontSize="25" fill={color}>
      {text}
    </text>
    <circle cy="15" r="4" fill="#0000000f" />
  </g>
);
const card = (x: number, y: number, r: number, color: string, text: string) => (
  <g key={text + x} transform={`translate(${x} ${y}) rotate(${r})`}>
    <rect x="-24" y="-36" width="48" height="72" rx="8" fill="#fff" />
    <rect x="-20" y="-32" width="40" height="64" rx="6" fill={color} />
    <ellipse rx="15" ry="25" transform="rotate(24)" fill="#fff" />
    <text y="10" textAnchor="middle" fontFamily={T} fontWeight="900" fontSize="27" fill={color}>
      {text}
    </text>
  </g>
);

const ART: Record<GameId, React.ReactNode> = {
  barq: (
    <>
      {[
        [44, 44, -10, "إ", "#ffd166"],
        [88, 78, 6, "ح", "#ff8fab"],
        [134, 42, 8, "ن", "#9bf6c4"],
        [166, 86, -8, "ب", "#a0d8ff"],
      ].map(([x, y, r, t, c]) => (
        <g key={t} transform={`translate(${x} ${y}) rotate(${r})`}>
          <rect x="-23" y="-23" width="46" height="46" rx="12" fill={c as string} />
          <text y="11" textAnchor="middle" fontFamily={T} fontWeight="900" fontSize="32" fill="#2a1463">
            {t}
          </text>
        </g>
      ))}
      <path d="M112 8 86 60h20l-14 48 40-60h-22l16-40z" fill="#ffc53d" stroke="#3d1fa3" strokeWidth="4" strokeLinejoin="round" />
    </>
  ),
  xo: (
    <g fill="none" strokeLinecap="round" strokeWidth="9">
      <path d="M80 18v94M120 18v94M53 45h94M53 85h94" stroke="#ffffff55" strokeWidth="5" />
      <path d="m57 22 14 14m0-14L57 36M93 58l14 14m0-14L93 72M129 94l14 14m0-14-14 14" stroke="#14292b" />
      <circle cx="136" cy="29" r="9" stroke="#fff" />
      <circle cx="64" cy="65" r="9" stroke="#fff" />
    </g>
  ),
  connect4: (
    <>
      <rect x="35" y="14" width="130" height="102" rx="10" fill="#17409f" />
      <path d="M24 116h152l8 10H16z" fill="#0f2f7a" />
      {[0, 1, 2, 3].flatMap((r) =>
        [0, 1, 2, 3, 4].map((c) => {
          const v = ["     ", "  r  ", " yry ", "ryyrr"][r][c];
          return <circle key={`${r}${c}`} cx={50 + c * 25} cy={27 + r * 25} r="10" fill={v === "r" ? "#ef3b36" : v === "y" ? "#ffc928" : "#cfe0ff"} />;
        }),
      )}
    </>
  ),
  uno: (
    <>
      {card(54, 72, -20, "#1d7fd6", "7")}
      {card(84, 62, -7, "#2f9e44", "+2")}
      {card(116, 62, 7, "#f2b01e", "3")}
      {card(146, 72, 20, "#17181c", "+4")}
    </>
  ),
  jackaroo: (
    <>
      <circle cx="100" cy="65" r="56" fill="#c98a4b" />
      <circle cx="100" cy="65" r="56" fill="none" stroke="#5e3110" strokeWidth="4" />
      {Array.from({ length: 20 }, (_, i) => {
        const a = (i / 20) * Math.PI * 2;
        const col = ({ 1: "#ef3b36", 6: "#2f86eb", 11: "#2f9e44", 16: "#ffc928", 3: "#ef3b36", 13: "#2f9e44" } as Record<number, string>)[i];
        return <circle key={i} cx={+(100 + Math.cos(a) * 44).toFixed(2)} cy={+(65 + Math.sin(a) * 44).toFixed(2)} r={col ? 6.5 : 4} fill={col || "#5e3110"} />;
      })}
      <g transform="translate(100 65) rotate(-8)">
        <rect x="-16" y="-23" width="32" height="46" rx="5" fill="#fffdf7" />
        <text y="4" textAnchor="middle" fontFamily={T} fontWeight="900" fontSize="22" fill="#c4262e">
          K
        </text>
        <path d="M0 19c-9-6-6-12-2-11 1 0 2 1 2 2 0-1 1-2 2-2 4-1 7 5-2 11z" fill="#c4262e" />
      </g>
    </>
  ),
  rummy: (
    <>
      <path d="M14 100h172l8 16H6z" fill="#4a4855" />
      {tile(46, 74, -4, "8", "#d5303a")}
      {tile(82, 74, 0, "9", "#d5303a")}
      {tile(118, 74, 0, "10", "#d5303a")}
      {tile(154, 74, 4, "☻", "#1c1b22")}
      {tile(64, 30, -8, "7", "#1f6fd1")}
      {tile(134, 30, 8, "7", "#e07b00")}
    </>
  ),
  ludo: (
    <>
      <rect x="44" y="9" width="112" height="112" rx="12" fill="#fffdf7" />
      <rect x="50" y="15" width="42" height="42" rx="8" fill="#ef3b36" />
      <rect x="108" y="15" width="42" height="42" rx="8" fill="#2f86eb" />
      <rect x="50" y="73" width="42" height="42" rx="8" fill="#ffc928" />
      <rect x="108" y="73" width="42" height="42" rx="8" fill="#2f9e44" />
      <g transform="translate(100 65) rotate(14)">
        <rect x="-19" y="-19" width="38" height="38" rx="9" fill="#fff" stroke="#14292b" strokeWidth="3" />
        {[-9, 0, 9].flatMap((y) => [-8, 8].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="3.4" fill="#14292b" />))}
      </g>
    </>
  ),
};
