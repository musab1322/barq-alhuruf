"use client";
import { useEffect, useMemo, useState } from "react";
import { ARM, HOME } from "@/games/jackaroo.mjs";
import type { BoardProps } from "@/lib/nawa/types";
import { SEAT_COLORS } from "../Table";
import { dir, t } from "@/lib/nawa/i18n";

type Step = [number, number, number]; // لاعب، حجر، وجهة
interface Move {
  card: string;
  k: "exit" | "move" | "swap" | "seven" | "burn";
  steps: Step[];
}
interface View {
  n: number;
  L: number;
  arms: number[];
  m: number[][];
  t: number;
  top: string | null;
  hand: string[];
  moves: Move[];
  color: number | null;
  deckCount: number;
}
type XY = { x: number; y: number };

/** إحداثيات كل الخانات: كل ذراع يبدأ من خانة الخروج في زاوية الطرف، ينزل للداخل، ثم يصعد الذراع التالي حتى مدخل البيت */
function geometry(arms: number) {
  const half = Math.PI / arms;
  const w = 2;
  const r0 = (0.5 + w * Math.cos(half)) / Math.sin(half);
  const r1 = r0 + 7;
  const at = (arm: number, r: number, off: number): XY => {
    const a = Math.PI / 2 + arm * 2 * half;
    // الاتجاه للخارج (cos,sin)، والجانب الموجب مع عقارب الساعة
    return { x: r * Math.cos(a) - off * Math.sin(a), y: r * Math.sin(a) + off * Math.cos(a) };
  };
  const track: XY[] = [];
  for (let k = 0; k < arms; k++) {
    for (let i = 0; i <= 7; i++) track.push(at(k, r1 - i, w));
    for (let i = 7; i >= 0; i--) track.push(at(k + 1, r1 - i, -w));
    for (const o of [-1, 0, 1]) track.push(at(k + 1, r1, o));
  }
  const home = (arm: number, k: number) => at(arm, r1 - 1.15 * (k + 1), 0);
  const mid = arms === 4 ? r1 * 0.88 : r1 * 0.96;
  const base = (arm: number, i: number): XY => {
    const c = at(arm + 0.5, mid, 0);
    return { x: c.x + [-0.72, 0.72, -0.72, 0.72][i], y: c.y + [-0.72, -0.72, 0.72, 0.72][i] };
  };
  const label = (arm: number) => at(arm + 0.5, mid, 0);
  return { track, home, base, label, size: Math.max(r1 + 1.2, arms === 6 ? mid + 2.1 : 0) };
}

const RED = "HD";
const SUIT: Record<string, string> = { S: "♠", H: "♥", D: "♦", C: "♣" };
const RANK_NAME: Record<string, string> = { A: "آس", K: "شايب", Q: "بنت", J: "ولد" };
const HINT: Record<string, string> = { A: "خروج / 1 / 11", K: "خروج / 13", Q: "12", J: "تبديل / 11", "10": "10 / حرق", "7": "قسّمها", "5": "أي حجر", "4": "للخلف" };

function PlayingCard({ c, hint, className = "w-17" }: { c: string; hint?: boolean; className?: string }) {
  const r = c.slice(0, -1);
  const s = c.slice(-1);
  return (
    <span dir="ltr" className={`@container flex aspect-[5/7] shrink-0 flex-col items-center justify-center rounded-lg bg-white shadow-md shadow-black/40 ${RED.includes(s) ? "text-[#c4262e]" : "text-coal"} ${className}`}>
      <span className="text-[50cqw] leading-none font-black">{r}</span>
      <span className="text-[34cqw] leading-none">{SUIT[s]}</span>
      {hint && HINT[r] && (
        <span dir={dir()} className="mt-1 text-[12px] leading-none font-bold text-coal/75">
          {t(HINT[r])}
        </span>
      )}
    </span>
  );
}

export default function Jackaroo({ view, room, my, act }: BoardProps<View>) {
  const [card, setCard] = useState<string | null>(null);
  const [path, setPath] = useState<Step[]>([]);
  const [marble, setMarble] = useState<string | null>(null);
  const arms = view.L / ARM;
  const geo = useMemo(() => geometry(arms), [arms]);
  const colors = SEAT_COLORS.jackaroo;
  const myArm = view.arms[room.you] ?? 0;
  const reset = () => {
    setPath([]);
    setMarble(null);
  };
  useEffect(() => {
    setCard(null);
    reset();
  }, [view.t, view.hand.length]);

  // اللوحة تدور حتى يكون ذراعي في الأسفل
  const rot = -(myArm * 360) / arms;
  const pos = (seat: number, i: number, x: number): XY => (x < 0 ? geo.base(view.arms[seat], i) : x >= HOME ? geo.home(view.arms[seat], x - HOME) : geo.track[x]);

  const step = path.length;
  const same = (a: Step, b: Step) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  const live = my && card ? view.moves.filter((m) => m.card === card && path.every((p, i) => m.steps[i] && same(m.steps[i], p))) : [];
  const next = live.filter((m) => m.steps.length > step);
  const key = (s: Step) => `${s[0]}-${s[1]}`;
  const marbles = new Set(next.map((m) => key(m.steps[step])));
  const dests = [...new Set(next.filter((m) => !marble || key(m.steps[step]) === marble).map((m) => m.steps[step]).filter((x) => marble || next.length <= 6).map((x) => `${x[0]}:${x[2]}`))];
  const done = live.filter((m) => m.steps.length === step && step > 0);
  const burn = my && card ? view.moves.find((m) => m.card === card && m.k === "burn") : undefined;
  const stuck = my && !view.moves.length;

  const fire = (m: Move) => {
    act({ type: "play", card: m.card, i: view.moves.indexOf(m) });
    reset();
  };
  const choose = (s: Step) => {
    const p = [...path, s];
    const rest = live.filter((m) => p.every((x, i) => m.steps[i] && same(m.steps[i], x)));
    setMarble(null);
    if (rest.length === 1 && rest[0].steps.length === p.length) return fire(rest[0]);
    setPath(p);
  };
  const tapMarble = (k: string) => {
    if (!marbles.has(k)) return;
    const opts = next.filter((m) => key(m.steps[step]) === k);
    const targets = new Set(opts.map((m) => m.steps[step][2]));
    if (targets.size === 1) choose(opts[0].steps[step]);
    else setMarble(k);
  };
  const tapDest = (d: string) => {
    const opts = next.filter((m) => (!marble || key(m.steps[step]) === marble) && `${m.steps[step][0]}:${m.steps[step][2]}` === d);
    if (new Set(opts.map((m) => key(m.steps[step]))).size === 1) choose(opts[0].steps[step]);
  };

  // معاينة الخطوة الأولى من تقسيم 7
  const m = view.m.map((x) => [...x]);
  for (const [p, i, to] of path) m[p][i] = to;

  const say = !my
    ? room.phase === "playing"
      ? t("دور {0}", room.seats[view.t]?.name)
      : ""
    : stuck
      ? t("ما عندك حركة، اختر ورقة ترميها")
      : !card
        ? view.color !== room.you
          ? t("خلصت أحجارك! العب بأحجار شريكك")
          : t("دورك، اختر ورقة")
        : done.length > 1
          ? t("اختر الحركة")
          : marble
            ? t("اختر الخانة")
            : step
              ? t("اختر الحجر الثاني")
              : next.length
                ? t("اختر الحجر")
                : "";
  return (
    <div className="space-y-3">
      <div className="mx-auto w-full max-w-xl rounded-3xl bg-[#c98a4b] p-1.5 shadow-[inset_0_0_0_5px_#8a4b1f]">
        <svg viewBox={`${-geo.size} ${-geo.size} ${geo.size * 2} ${geo.size * 2}`} className="w-full" aria-label={t("لوحة جاكارو")}>
          <g style={{ transform: `rotate(${rot}deg)` }}>
            {geo.track.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r="0.33" fill="#6e3c16" />
            ))}
            {view.arms.map((arm, seat) => {
              const s = geo.track[arm * ARM];
              const l = geo.label(arm);
              return (
                <g key={seat}>
                  <circle cx={s.x} cy={s.y} r="0.5" fill={colors[seat]} stroke="#4b270c" strokeWidth="0.14" />
                  {[0, 1, 2, 3].map((k) => {
                    const h = geo.home(arm, k);
                    const b = geo.base(arm, k);
                    return (
                      <g key={k}>
                        <circle cx={h.x} cy={h.y} r="0.42" fill="#6e3c16" stroke={colors[seat]} strokeWidth="0.2" />
                        <circle cx={b.x} cy={b.y} r="0.42" fill="#6e3c16" />
                      </g>
                    );
                  })}
                  <circle cx={l.x} cy={l.y} r="1.75" fill="none" stroke={colors[seat]} strokeWidth="0.26" />
                </g>
              );
            })}
            {dests.map((d) => {
              const [p, to] = d.split(":").map(Number);
              const q = pos(p, 0, to);
              return <circle key={d} cx={q.x} cy={q.y} r="0.62" fill="#fffdf7" stroke="#14292b" strokeWidth="0.14" className="animate-[halo_1s_ease-in-out_infinite]" />;
            })}
            {m.flatMap((ms, seat) =>
              ms.map((x, i) => {
                const p = pos(seat, i, x);
                const k = `${seat}-${i}`;
                const can = marbles.has(k);
                return (
                  <g key={k} style={{ transform: `translate(${p.x}px, ${p.y}px)`, transition: "transform .4s cubic-bezier(.3,.7,.3,1)" }}>
                    {can && <circle r="0.68" fill="none" stroke="#fffdf7" strokeWidth="0.2" className={k === marble ? "" : "animate-[halo_.9s_ease-in-out_infinite]"} />}
                    <circle r="0.46" fill={colors[seat]} stroke="#2a1505" strokeWidth="0.12" />
                    <circle cx="-0.14" cy="-0.14" r="0.12" fill="#fff" opacity="0.8" style={{ transform: `rotate(${-rot}deg)` }} />
                  </g>
                );
              }),
            )}
            {/* مناطق اللمس فوق كل شيء، أكبر من الأحجار */}
            {dests.map((d) => {
              const [p, to] = d.split(":").map(Number);
              const q = pos(p, 0, to);
              return <Hit key={`h${d}`} p={q} label={t("اختر هذه الخانة")} onTap={() => tapDest(d)} />;
            })}
            {m.flatMap((ms, seat) =>
              ms.map((x, i) => {
                const k = `${seat}-${i}`;
                return marbles.has(k) && k !== marble && !(marble && dests.includes(`${marble.split("-")[0]}:${x}`)) ? <Hit key={`m${k}`} p={pos(seat, i, x)} label={t("حجر {0} ({1})", i + 1, room.seats[seat]?.name)} onTap={() => tapMarble(k)} /> : null;
              }),
            )}
          </g>
          {view.top && (
            <TopCard c={view.top} />
          )}
        </svg>
      </div>

      <div className="flex min-h-12 flex-wrap items-center justify-center gap-2">
        <p className="text-lg font-bold" aria-live="polite">
          {say}
        </p>
        {done.length > 0 &&
          done.map((x, i) => (
            <button key={i} className="nw-btn nw-gold" onClick={() => fire(x)}>
              {x.k === "swap" ? t("بدّل الحجرين") : x.k === "exit" ? t("أخرج الحجر") : x.k === "seven" ? t("قسّم 7") : t("امشِ")}
            </button>
          ))}
        {burn && step === 0 && (
          <button className="nw-btn nw-gold" onClick={() => fire(burn)}>
            {t("احرق ورقة {0}", room.seats[(room.you + 1) % view.n]?.name)}
          </button>
        )}
        {(step > 0 || marble) && (
          <button className="nw-btn nw-dark" onClick={reset}>
            {t("تراجع")}
          </button>
        )}
      </div>

      <div className="flex justify-center gap-2" role="group" aria-label={t("أوراقك")}>
        {view.hand.map((c) => {
          const ok = my && (stuck || view.moves.some((x) => x.card === c));
          return (
            <button
              key={c}
              disabled={!ok}
              aria-pressed={card === c}
              aria-label={`${t(RANK_NAME[c.slice(0, -1)] || c.slice(0, -1))} ${SUIT[c.slice(-1)]}`}
              onClick={() => {
                if (stuck) return act({ type: "discard", card: c });
                setCard(c === card ? null : c);
                reset();
              }}
              className={`rounded-lg transition ${card === c ? "-translate-y-3 ring-4 ring-gold" : ""} ${ok ? "cursor-pointer hover:-translate-y-2" : my ? "brightness-60" : ""}`}
            >
              <PlayingCard c={c} hint className="w-16 sm:w-21" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** ورقة وسط اللوحة مرسومة بـ SVG حتى تظهر بنفس الشكل في كل المتصفحات */
function TopCard({ c }: { c: string }) {
  const red = RED.includes(c.slice(-1));
  return (
    <svg x="-1.35" y="-1.9" width="2.7" height="3.8" viewBox="0 0 30 42" direction="ltr" aria-label={t("آخر ورقة {0}", c.slice(0, -1))}>
      <rect x="1" y="1" width="28" height="40" rx="4" fill="#fff" stroke="#4b270c" />
      <text x="15" y="21" textAnchor="middle" fontSize="17" fontWeight="900" fill={red ? "#c4262e" : "#14292b"}>
        {c.slice(0, -1)}
      </text>
      <text x="15" y="35" textAnchor="middle" fontSize="13" fill={red ? "#c4262e" : "#14292b"}>
        {SUIT[c.slice(-1)]}
      </text>
    </svg>
  );
}

function Hit({ p, label, onTap }: { p: XY; label: string; onTap: () => void }) {
  return (
    <circle
      cx={p.x}
      cy={p.y}
      r="0.95"
      fill="transparent"
      role="button"
      tabIndex={0}
      aria-label={label}
      style={{ cursor: "pointer" }}
      onClick={onTap}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onTap()}
    />
  );
}
