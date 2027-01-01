"use client";
import { Ban, Layers, RefreshCw, RotateCcw, RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import type { BoardProps } from "@/lib/nawa/types";
import { Modal } from "../Table";
import { isAr, t } from "@/lib/nawa/i18n";

interface View {
  top: string;
  color: string;
  dir: 1 | -1;
  t: number;
  hand: string[];
  can: string[];
  counts: number[];
  deckCount: number;
  drawn: string | null;
  uno: boolean[];
  pend: { seat: number; until: number } | null;
}

const BG: Record<string, string> = { r: "#d92d3a", y: "#f2b01e", g: "#23894a", b: "#1c74cf", w: "#17181c" };
const NAME: Record<string, string> = { r: "أحمر", y: "أصفر", g: "أخضر", b: "أزرق" };
const VALUE: Record<string, string> = { s: "تخطي", v: "عكس الاتجاه", d: "سحب 2", w: "تغيير اللون", f: "سحب 4" };
const ORDER = "rygbw";
const label = (c: string) => (c[0] === "w" ? t(VALUE[c[1]]) : isAr() ? `${VALUE[c[1]] || c[1]} ${NAME[c[0]]}` : `${t(NAME[c[0]])} ${t(VALUE[c[1]] || c[1])}`);

export function UnoCard({ c, color, className = "w-20" }: { c: string; color?: string; className?: string }) {
  const bg = BG[c[0]];
  const v = c[1];
  const face = (size: string, ink: string) => {
    if (v === "s") return <Ban style={{ color: ink }} className={size} strokeWidth={3} aria-hidden />;
    if (v === "v") return <RefreshCw style={{ color: ink }} className={size} strokeWidth={3} aria-hidden />;
    if (v === "w") return <Wheel className={size} />;
    return null;
  };
  // خط تحت 6 و9 حتى لا يختلطا مع الورقة المقلوبة
  const text = v === "d" ? "+2" : v === "f" ? "+4" : v === "6" || v === "9" ? <u className="decoration-[0.09em] underline-offset-[0.08em]">{v}</u> : v;
  const icon = "svw".includes(v);
  return (
    <span className={`@container relative block aspect-[5/8] shrink-0 rounded-[10%/6%] bg-white p-[5%] shadow-md shadow-black/40 ${className}`} dir="ltr">
      <span className="relative grid h-full place-items-center overflow-hidden rounded-[9%/5%]" style={{ background: bg }}>
        <span className="absolute h-[78%] w-[64%] rotate-[24deg] rounded-[50%] bg-white" />
        <span className="relative grid place-items-center text-[52cqw] leading-none font-black" style={{ color: bg }}>
          {icon ? face("h-[44cqw] w-[44cqw]", bg) : text}
        </span>
        <span className="absolute end-[7%] top-[4%] text-[19cqw] leading-none font-black text-white">{icon ? face("h-[17cqw] w-[17cqw]", "#fff") : text}</span>
        <span className="absolute start-[7%] bottom-[4%] rotate-180 text-[19cqw] leading-none font-black text-white">{icon ? face("h-[17cqw] w-[17cqw]", "#fff") : text}</span>
        {v === "f" && <Wheel className="absolute bottom-[4%] end-[7%] h-[18cqw] w-[18cqw]" />}
      </span>
      {color && c[0] === "w" && <span className="absolute -inset-1.5 -z-10 rounded-[14%/9%]" style={{ background: BG[color] }} />}
    </span>
  );
}
function Wheel({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path d="M20 20V2a18 18 0 0 1 18 18z" fill={BG.b} />
      <path d="M20 20h18a18 18 0 0 1-18 18z" fill={BG.g} />
      <path d="M20 20v18A18 18 0 0 1 2 20z" fill={BG.y} />
      <path d="M20 20H2A18 18 0 0 1 20 2z" fill={BG.r} />
    </svg>
  );
}
const Back = ({ className }: { className: string }) => (
  <span className={`block aspect-[5/8] rounded-[10%/6%] bg-white p-[5%] shadow-md shadow-black/40 ${className}`}>
    <span className="grid h-full place-items-center rounded-[9%/5%] bg-felt-950">
      <svg viewBox="0 0 64 64" className="w-1/2" aria-hidden="true">
        <path d="M32 4c12 9 17 18 17 28s-5 19-17 28C20 51 15 42 15 32S20 13 32 4z" fill="#ffc53d" />
        <path d="M32 18v28" stroke="#052322" strokeWidth="5" strokeLinecap="round" />
      </svg>
    </span>
  </span>
);

export default function Uno({ view, room, my, act }: BoardProps<View>) {
  const [wild, setWild] = useState<string | null>(null);
  useEffect(() => {
    if (!my) setWild(null);
  }, [my]);
  const hand = [...view.hand].sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]) || a[1].localeCompare(b[1]));
  const playing = room.phase === "playing";
  const pend = playing && view.pend?.seat === room.you;
  const canUno = playing && !view.uno[room.you] && (pend || (my && view.hand.length === 2 && view.can.length > 0));
  const play = (card: string) => (card[0] === "w" ? setWild(card) : act({ type: "play", card }));
  const Dir = view.dir === 1 ? RotateCcw : RotateCw;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-center gap-6 rounded-3xl bg-raise py-6 sm:gap-10">
        <button
          className={`group relative ${my && !view.drawn ? "cursor-pointer" : ""}`}
          disabled={!my || !!view.drawn}
          onClick={() => act({ type: "draw" })}
          aria-label={t("اسحب ورقة، باقي {0}", view.deckCount)}
        >
          <Back className="absolute w-20 translate-x-1.5 translate-y-1.5 sm:w-24" />
          <Back className={`relative w-20 transition sm:w-24 ${my && !view.drawn ? "group-hover:-translate-y-1" : ""}`} />
          <span className="mt-3 flex items-center justify-center gap-1 text-sm font-bold">
            <Layers className="h-4 w-4" aria-hidden /> {my && !view.drawn ? t("اسحب") : view.deckCount}
          </span>
        </button>
        <div className="relative z-0 text-center" aria-live="polite" aria-label={t("الورقة المكشوفة {0}، اللون {1}", label(view.top), t(NAME[view.color]))}>
          <div key={view.top} className="animate-[land_.22s_ease-out]">
            <UnoCard c={view.top} color={view.color} className="w-24 sm:w-28" />
          </div>
          <span className="mt-3 flex items-center justify-center gap-1.5 text-sm font-bold">
            <span className="h-4 w-4 rounded-full ring-2 ring-white" style={{ background: BG[view.color] }} /> {t(NAME[view.color])}
          </span>
        </div>
        {room.seats.length > 2 && <Dir className="h-9 w-9 text-on/85" aria-label={view.dir === 1 ? t("الدور لليسار") : t("الدور لليمين")} />}
      </div>

      <div className="flex min-h-13 flex-wrap items-center justify-center gap-3">
        <p className="text-lg font-bold" aria-live="polite">
          {!playing ? "" : my ? (view.drawn ? t("تقدر تلعب الورقة أو تمرر") : view.can.length ? t("دورك، العب ورقة") : t("ما عندك ورقة مناسبة، اسحب")) : t("دور {0}", room.seats[view.t]?.name)}
        </p>
        {my && view.drawn && (
          <button className="nw-btn nw-dark" onClick={() => act({ type: "pass" })}>
            {t("مرر")}
          </button>
        )}
        {(canUno || (playing && view.hand.length <= 2)) && (
          <button
            className={`nw-btn font-display text-2xl ${canUno ? "nw-gold" : "nw-dark"} ${pend ? "animate-[halo_.5s_ease-in-out_infinite]" : ""}`}
            disabled={!canUno}
            onClick={() => act({ type: "uno" })}
          >
            {t("آخر ورقة!")}
          </button>
        )}
      </div>

      <div className="flex flex-wrap justify-center gap-y-3 ps-9 sm:ps-11" role="group" aria-label={t("أوراقك")}>
        {hand.map((c) => {
          const ok = my && view.can.includes(c);
          return (
            <button
              key={c}
              disabled={!ok}
              onClick={() => play(c)}
              aria-label={label(c)}
              className={`-ms-9 rounded-xl transition duration-150 sm:-ms-11 ${ok ? "z-10 -translate-y-2 cursor-pointer hover:-translate-y-5 focus-visible:-translate-y-5" : my ? "brightness-60" : ""}`}
            >
              <UnoCard c={c} className="w-20 sm:w-24" />
            </button>
          );
        })}
      </div>

      {wild && (
        <Modal title={t("اختر اللون")} onClose={() => setWild(null)}>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {[..."rygb"].map((k) => (
              <button
                key={k}
                className="min-h-20 cursor-pointer rounded-2xl text-xl font-black text-white hover:brightness-110"
                style={{ background: BG[k], color: k === "y" ? "#14292b" : undefined }}
                onClick={() => {
                  act({ type: "play", card: wild, color: k });
                  setWild(null);
                }}
              >
                {t(NAME[k])}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
