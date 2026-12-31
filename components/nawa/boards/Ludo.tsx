"use client";
import { useEffect } from "react";
import type { BoardProps } from "@/lib/nawa/types";
import { SEAT_COLORS } from "../Table";
import { t } from "@/lib/nawa/i18n";

interface View {
  arms: number[];
  p: number[][];
  t: number;
  die: number | null;
  roll: { seat: number; die: number } | null;
  rollId: number;
  can: number[];
}
type XY = [number, number];

// مسار الذراع 0 (13 خانة) على شبكة 15×15، ثم نديره 90 درجة لبقية الأذرع
const ARM: XY[] = [[6, 13], [6, 12], [6, 11], [6, 10], [6, 9], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8], [0, 7], [0, 6]];
const turn = ([x, y]: XY, k: number): XY => {
  for (let i = 0; i < k; i++) [x, y] = [14 - y, x];
  return [x, y];
};
const TRACK: XY[] = [0, 1, 2, 3].flatMap((k) => ARM.map((p) => turn(p, k)));
const STARS = [0, 8, 13, 21, 26, 34, 39, 47];
const YARD: XY[] = [[1.6, 10.6], [3.4, 10.6], [1.6, 12.4], [3.4, 12.4]];

function place(arm: number, p: number, i: number): XY {
  if (p < 0) return turn(YARD[i], arm);
  if (p <= 50) return TRACK[(arm * 13 + p) % 52];
  if (p === 56) return turn([7 + [-0.7, 0.7, 0, 0][i], 8.35 + [0.15, 0.15, 0.25, -0.35][i]], arm);
  return turn([7, 13 - (p - 51)], arm);
}

export default function Ludo({ view, room, my, act }: BoardProps<View>) {
  const mine = view.arms[room.you] ?? 0;
  const color = (arm: number) => {
    const s = view.arms.indexOf(arm);
    return s < 0 ? "#b9b4a4" : SEAT_COLORS.ludo[s];
  };
  // حركة وحيدة ممكنة: ننفذها تلقائياً
  const only = my && view.can.length > 0 && new Set(view.can.map((i) => view.p[room.you][i])).size === 1 ? view.can[0] : null;
  useEffect(() => {
    if (only === null) return;
    const t = setTimeout(() => act({ type: "move", i: only }), 650);
    return () => clearTimeout(t);
  }, [only, view.rollId]); // eslint-disable-line react-hooks/exhaustive-deps

  const at = new Map<string, number>();
  const pieces = view.p.flatMap((ps, seat) =>
    ps.map((p, i) => {
      const xy = place(view.arms[seat], p, i);
      const k = p >= 0 && p < 56 ? xy.join() : `${seat}-${i}`;
      const n = at.get(k) || 0;
      at.set(k, n + 1);
      return { seat, i, p, xy, n, k };
    }),
  );
  const rolled = view.die ?? view.roll?.die ?? null;
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-4">
      <div className="w-full rounded-3xl bg-cream p-2 sm:p-3">
        <svg viewBox="0 0 15 15" className="w-full" style={{ transform: `rotate(${-90 * mine}deg)` }} aria-label={t("لوحة لوودو")}>
          {[0, 1, 2, 3].map((arm) => {
            const [cx, cy] = turn([2.5, 11.5], arm);
            return (
              <g key={arm}>
                <rect x={cx - 2.35} y={cy - 2.35} width="5.7" height="5.7" rx="0.9" fill={color(arm)} />
                <rect x={cx - 1.35} y={cy - 1.35} width="3.7" height="3.7" rx="0.7" fill="#fffdf7" />
                {YARD.map((y, i) => {
                  const [x, yy] = turn(y, arm);
                  return <circle key={i} cx={x + 0.5} cy={yy + 0.5} r="0.6" fill={color(arm)} opacity="0.28" />;
                })}
                <path d={`M7.5 7.5 L${turnPt([6, 9], arm)} L${turnPt([9, 9], arm)}Z`} fill={color(arm)} />
              </g>
            );
          })}
          {TRACK.map(([x, y], i) => (
            <g key={i}>
              <rect x={x + 0.04} y={y + 0.04} width="0.92" height="0.92" rx="0.18" fill={i % 13 === 0 ? color(i / 13) : "#fff"} stroke="#cfc9b8" strokeWidth="0.05" />
              {STARS.includes(i) && <path transform={`translate(${x + 0.5} ${y + 0.5}) scale(.035)`} d="M0-10l3 6.500 7 .8-5.200 4.700 1.500 7L0 5.500-6.300 9l1.500-7L-10-2.700l7-.8z" fill={i % 13 === 0 ? "#fff" : "#b3ab93"} />}
            </g>
          ))}
          {[0, 1, 2, 3].flatMap((arm) =>
            [0, 1, 2, 3, 4].map((k) => {
              const [x, y] = turn([7, 13 - k], arm);
              return <rect key={`${arm}${k}`} x={x + 0.04} y={y + 0.04} width="0.92" height="0.92" rx="0.18" fill={color(arm)} stroke="#0002" strokeWidth="0.05" />;
            }),
          )}
          {pieces.map(({ seat, i, xy, n, k }) => {
            const total = at.get(k)!;
            const off = total > 1 ? (n - (total - 1) / 2) * 0.32 : 0;
            const can = my && seat === room.you && view.can.includes(i);
            return (
              <g
                key={`${seat}-${i}`}
                role={can ? "button" : undefined}
                tabIndex={can ? 0 : undefined}
                aria-label={can ? t("حرّك القطعة {0}", i + 1) : undefined}
                onClick={can ? () => act({ type: "move", i }) : undefined}
                onKeyDown={can ? (e) => (e.key === "Enter" || e.key === " ") && act({ type: "move", i }) : undefined}
                style={{ transform: `translate(${xy[0] + 0.5 + off}px, ${xy[1] + 0.5 + off * 0.4}px)`, transition: "transform .35s cubic-bezier(.2,.8,.3,1)", cursor: can ? "pointer" : undefined }}
              >
                <circle r="0.85" fill="transparent" />
                {can && <circle r="0.56" fill="none" stroke="#14292b" strokeWidth="0.12" className="animate-[halo_.9s_ease-in-out_infinite]" />}
                <circle r="0.4" fill={SEAT_COLORS.ludo[seat]} stroke="#14292b" strokeWidth="0.09" />
                <circle r="0.17" fill="#fff" opacity="0.85" />
              </g>
            );
          })}
        </svg>
      </div>
      <div className="flex min-h-18 items-center gap-4">
        <button
          className={`rounded-2xl transition ${my && !view.die ? "cursor-pointer hover:-translate-y-1" : ""}`}
          disabled={!my || !!view.die}
          onClick={() => act({ type: "roll" })}
          aria-label={my && !view.die ? t("ارمِ النرد") : t("النرد {0}", rolled ?? "")}
        >
          <Die key={view.rollId} n={rolled ?? 6} color={view.roll ? SEAT_COLORS.ludo[view.roll.seat] : undefined} ready={my && !view.die} />
        </button>
        <p className="text-lg font-bold" aria-live="polite">
          {room.phase !== "playing" ? "" : my ? (view.die ? (only !== null ? "" : t("اختر قطعة تحركها")) : t("اضغط النرد")) : t("دور {0}", room.seats[view.t]?.name)}
        </p>
      </div>
    </div>
  );
}

const turnPt = (p: XY, k: number) => {
  let [x, y] = p;
  for (let i = 0; i < k; i++) [x, y] = [15 - y, x];
  return `${x} ${y}`;
};

const PIPS: Record<number, XY[]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};
function Die({ n, color = "#14292b", ready }: { n: number; color?: string; ready: boolean }) {
  return (
    <svg viewBox="-34 -34 68 68" className={`h-18 w-18 ${ready ? "" : "animate-[tumble_.35s_ease-out]"}`} aria-hidden="true">
      <rect x="-30" y="-30" width="60" height="60" rx="14" fill="#fff" stroke={ready ? "#ffc53d" : color} strokeWidth="6" />
      {PIPS[n].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x * 14} cy={y * 14} r="5.500" fill="#14292b" />
      ))}
    </svg>
  );
}
