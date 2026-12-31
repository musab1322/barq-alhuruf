"use client";
import type { BoardProps } from "@/lib/nawa/types";
import { SEAT_COLORS } from "../Table";

interface View {
  b: (number | null)[];
  line: number[] | null;
  last?: number;
}

export default function Xo({ view, room, my, act }: BoardProps<View>) {
  return (
    <div className="mx-auto w-full max-w-md">
      <p className="mb-2 h-7 text-center text-lg font-bold">{my ? "دورك، اختر خانة" : ""}</p>
      <div className="grid grid-cols-3 gap-2.5" role="grid" aria-label="لوحة إكس أو">
        {view.b.map((v, i) => {
          const win = view.line?.includes(i);
          return (
            <button
              key={i}
              disabled={!my || v !== null}
              onClick={() => act({ type: "put", i })}
              aria-label={`خانة ${i + 1}: ${v === null ? "فارغة" : v === 0 ? "إكس" : "أو"}`}
              className={`grid aspect-square place-items-center rounded-2xl transition ${win ? "bg-paper" : "bg-felt-800"} ${my && v === null ? "cursor-pointer hover:bg-felt-700" : ""} ${view.line && !win ? "opacity-50" : ""}`}
            >
              {v !== null && <Sign v={v} />}
            </button>
          );
        })}
      </div>
      <p className="mt-3 flex items-center justify-center gap-2 text-white/85">
        علامتك <Sign v={room.you} small />
      </p>
    </div>
  );
}

function Sign({ v, small }: { v: number; small?: boolean }) {
  const p = { fill: "none", stroke: SEAT_COLORS.xo[v], strokeWidth: 15, strokeLinecap: "round" as const, pathLength: 1, strokeDasharray: 1, className: "animate-[stroke_.25s_ease-out]" };
  return (
    <svg viewBox="0 0 100 100" className={small ? "h-6 w-6" : "w-3/5"} aria-hidden="true">
      {v === 0 ? (
        <>
          <path {...p} d="M18 18 82 82" />
          <path {...p} d="M82 18 18 82" />
        </>
      ) : (
        <circle {...p} cx="50" cy="50" r="33" />
      )}
    </svg>
  );
}
