"use client";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import type { BoardProps } from "@/lib/nawa/types";
import { SEAT_COLORS } from "../Table";
import { dir, t } from "@/lib/nawa/i18n";

interface View {
  b: (number | null)[];
  line: number[] | null;
  last?: number;
}
const COLS = 7;
const RIM = ["#c21f1b", "#dd9d00"];

export default function Connect4({ view, room, my, act }: BoardProps<View>) {
  const [hover, setHover] = useState<number | null>(null);
  const full = (c: number) => view.b[c] !== null;
  return (
    <div className="mx-auto w-full max-w-xl" dir="ltr">
      <p className="mb-1 h-7 text-center text-lg font-bold" dir={dir()}>
        {my ? t("دورك، اختر عموداً") : ""}
      </p>
      <div className="grid grid-cols-7 px-[3%]" aria-hidden>
        {Array.from({ length: COLS }, (_, c) => (
          <div key={c} className="grid h-8 place-items-center">
            {my && !full(c) && <ChevronDown className={`h-6 w-6 transition ${hover === c ? "opacity-100" : "opacity-45"}`} style={{ color: SEAT_COLORS.connect4[room.you] }} />}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 rounded-t-2xl bg-[#1d4fc4] p-[3%] pb-[2%] shadow-[inset_0_0_0_4px_#163f9f]">
        {Array.from({ length: COLS }, (_, c) => (
          <button
            key={c}
            disabled={!my || full(c)}
            aria-label={t("العمود {0}", c + 1)}
            onClick={() => act({ type: "drop", c })}
            onPointerEnter={() => setHover(c)}
            onPointerLeave={() => setHover(null)}
            className={`grid gap-[6%] rounded-xl p-[7%] ${my && !full(c) ? "cursor-pointer hover:bg-white/15" : ""}`}
          >
            {Array.from({ length: 6 }, (_, r) => {
              const i = r * COLS + c;
              const v = view.b[i];
              const win = view.line?.includes(i);
              return (
                <span key={r} className="relative block aspect-square w-full overflow-hidden rounded-full bg-felt-950 shadow-[inset_0_3px_5px_#0008]">
                  {v !== null && (
                    <span
                      className="absolute inset-0 rounded-full"
                      style={{
                        background: SEAT_COLORS.connect4[v],
                        boxShadow: `inset 0 0 0 5px ${RIM[v]}`,
                        opacity: view.line && !win ? 0.4 : 1,
                        ["--fall" as string]: `${(r + 1) * 115}%`,
                        animation: i === view.last ? `fall ${0.2 + r * 0.06}s cubic-bezier(.5,0,.9,.6)` : undefined,
                      }}
                    >
                      {/* رمز مختلف لكل لون حتى لا يعتمد التمييز على اللون وحده */}
                      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
                        {v === 0 ? <path d="M50 27l7 15 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2z" fill={RIM[0]} /> : <circle cx="50" cy="50" r="16" fill="none" stroke={RIM[1]} strokeWidth="7" />}
                      </svg>
                      {win && <span className="absolute inset-0 animate-[halo_1s_ease-in-out_infinite] rounded-full ring-4 ring-white ring-inset" />}
                    </span>
                  )}
                </span>
              );
            })}
          </button>
        ))}
      </div>
      <div className="-mx-2 h-5 rounded-b-xl bg-[#163f9f]" />
    </div>
  );
}
