"use client";
import { ArrowDownWideNarrow, Check, Layers, Palette, Plus, Undo2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { checkPlay, isJoker, readSet } from "@/games/rummy.mjs";
import type { BoardProps } from "@/lib/nawa/types";
import { dir, t } from "@/lib/nawa/i18n";

interface View {
  table: string[][];
  hand: string[];
  hands?: string[][];
  melded: boolean[];
  t: number;
  poolCount: number;
  fresh?: string[];
  evId?: number;
}
interface Draft {
  table: string[][];
  rack: string[];
}
type Sort = "color" | "num";

const INK: Record<string, string> = { r: "#d5303a", b: "#1f63c9", k: "#1c1b22", y: "#c96a00" };
const NAME: Record<string, string> = { r: "أحمر", b: "أزرق", k: "أسود", y: "برتقالي" };
const COLORS = "rbky";
const num = (t: string) => (isJoker(t) ? 99 : parseInt(t.slice(1), 10));
const label = (x: string) => (isJoker(x) ? t("جوكر") : `${num(x)} ${t(NAME[x[0]])}`);
const sorted = (h: string[], by: Sort) => {
  const c = (t: string) => (isJoker(t) ? 9 : COLORS.indexOf(t[0]));
  return [...h].sort((a, b) => (by === "color" ? c(a) - c(b) || num(a) - num(b) : num(a) - num(b) || c(a) - c(b)));
};

function Face({ t, className = "" }: { t: string; className?: string }) {
  return (
    <span className={`flex h-13 w-9.5 shrink-0 flex-col items-center justify-center rounded-md bg-[#fff6df] shadow-[0_2px_0_#cbb98d,0_3px_5px_#0006] sm:h-15 sm:w-11 ${className}`}>
      {isJoker(t) ? (
        <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
          <path d="M5 13c-3-5 0-9 4-8 4 0 6 3 7 6 1-3 3-6 7-6 4-1 7 3 4 8l-3 7H8z" fill={t === "j1" ? INK.r : INK.k} />
          <circle cx="5" cy="14" r="2.500" fill="#ffc53d" />
          <circle cx="27" cy="14" r="2.500" fill="#ffc53d" />
          <circle cx="16" cy="20" r="6.500" fill="#fff" stroke={INK.k} strokeWidth="1.500" />
          <path d="M13 21.500c1.500 2 4.500 2 6 0" fill="none" stroke={INK.k} strokeWidth="1.500" strokeLinecap="round" />
          <circle cx="13.800" cy="18.500" r="1" fill={INK.k} />
          <circle cx="18.200" cy="18.500" r="1" fill={INK.k} />
        </svg>
      ) : (
        <>
          <span className="text-2xl leading-none font-black tabular-nums sm:text-[1.7rem]" style={{ color: INK[t[0]] }}>
            {num(t)}
          </span>
          {/* شكل لكل لون لمن لا يميز الألوان */}
          <svg viewBox="0 0 10 10" className="mt-1 h-2.5 w-2.5" fill={INK[t[0]]} aria-hidden="true">
            {t[0] === "r" ? <circle cx="5" cy="5" r="4.500" /> : t[0] === "b" ? <rect x="1" y="1" width="8" height="8" /> : t[0] === "k" ? <path d="M5 0l5 9.500H0z" /> : <path d="M5 0l5 5-5 5-5-5z" />}
          </svg>
        </>
      )}
    </span>
  );
}

export default function Rummy({ view, room, my, act }: BoardProps<View>) {
  const [by, setBy] = useState<Sort>("color");
  const fresh = (): Draft => ({ table: view.table, rack: sorted(view.hand, by) });
  const [d, setD] = useState<Draft>(fresh);
  const [sel, setSel] = useState<string[]>([]);
  const [past, setPast] = useState<Draft[]>([]);
  const [drag, setDrag] = useState<{ t: string[]; x: number; y: number } | null>(null);
  const dragged = useRef(false); // المتصفح يرسل click بعد الإفلات، نتجاهله
  const press = useRef<{ t: string; x: number; y: number; id: number; moved: boolean } | null>(null);

  // وصلت حالة جديدة من الخادم: نرجع لها
  useEffect(() => {
    setD(fresh());
    setSel([]);
    setPast([]);
    setDrag(null);
  }, [view.evId, room.round]); // eslint-disable-line react-hooks/exhaustive-deps

  const mine = useMemo(() => new Set(view.hand), [view.hand]);
  const melded = view.melded[room.you];
  const used = view.hand.length - d.rack.length;
  const touched = past.length > 0;
  const check = my && used > 0 ? checkPlay(view.table, view.hand, melded, d.table) : null;
  const ok = !!check && !("error" in check && check.error);
  const opening = !melded && used > 0 ? d.table.filter((s) => s.every((t) => mine.has(t))).reduce((x, s) => x + (readSet(s)?.points || 0), 0) : null;

  const change = (n: Draft) => {
    setPast([...past, d]);
    setD({ ...n, table: n.table.filter((x) => x.length) });
    setSel([]);
  };
  const without = (tiles: string[]): Draft => ({
    table: d.table.map((s) => s.filter((t) => !tiles.includes(t))),
    rack: d.rack.filter((t) => !tiles.includes(t)),
  });
  /** الوجهة: رقم مجموعة، أو new، أو rack */
  const moveTo = (tiles: string[], to: string) => {
    if (!my || !tiles.length) return;
    const n = without(tiles);
    if (to === "rack") {
      if (tiles.some((t) => !mine.has(t))) return; // قطع الطاولة ما ترجع لليد
      if (tiles.every((t) => d.rack.includes(t))) return;
      return change({ ...n, rack: sorted([...n.rack, ...tiles], by) });
    }
    const add = to === "new" ? [] : n.table[+to];
    if (!add) return;
    const list = sorted(tiles, "num");
    // نجرب الطرفين، ونرتبها تلقائياً إذا صارت صحيحة
    const set = readSet([...add, ...list])?.tiles || readSet([...list, ...add])?.tiles || (add.length && num(list[0]) < num(add[0]) ? [...list, ...add] : [...add, ...list]);
    change({ ...n, table: to === "new" ? [...n.table, set] : n.table.map((s, i) => (i === +to ? set : s)) });
  };

  const tap = (t: string) => {
    if (!my) return;
    // قطع محددة ثم لمست مجموعة: تنضم لها
    const at = d.table.findIndex((s) => s.includes(t));
    if (sel.length && at >= 0 && !sel.includes(t) && !sel.some((x) => d.table[at].includes(x))) return moveTo(sel, String(at));
    setSel(sel.includes(t) ? sel.filter((x) => x !== t) : [...sel, t]);
  };
  const down = (e: React.PointerEvent, t: string) => {
    dragged.current = false;
    if (!my || e.button) return;
    press.current = { t, x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 9) return;
    p.moved = true;
    dragged.current = true;
    setDrag({ t: sel.includes(p.t) ? sel : [p.t], x: e.clientX, y: e.clientY });
  };
  const up = (e: React.PointerEvent) => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    if (p.moved) {
      const to = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-drop]")?.dataset.drop;
      if (to && drag) moveTo(drag.t, to);
      setDrag(null);
    }
  };
  // render function (ليس مكوّناً) حتى لا يعاد تركيب القطعة أثناء السحب
  const tile = (t: string) => (
    <button
      key={t}
      type="button"
      aria-pressed={sel.includes(t)}
      aria-label={label(t)}
      disabled={!my}
      onPointerDown={(e) => down(e, t)}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => {
        press.current = null;
        setDrag(null);
      }}
      onClick={() => {
        if (!dragged.current) tap(t);
        dragged.current = false;
      }}
      className={`touch-none rounded-md transition-transform duration-100 select-none ${my ? "cursor-grab" : ""} ${sel.includes(t) ? "-translate-y-1.5 ring-3 ring-gold" : view.fresh?.includes(t) && !touched ? "ring-2 ring-emerald-300" : ""} ${drag?.t.includes(t) ? "opacity-30" : ""}`}
    >
      <Face t={t} />
    </button>
  );

  const over = room.phase === "over";
  return (
    <div className="space-y-3">
      <div className="min-h-52 rounded-3xl bg-raise p-3 sm:p-4" aria-label={t("الطاولة")}>
        <div className="flex flex-wrap items-start gap-x-3 gap-y-3" dir="ltr">
          {d.table.map((s, i) => {
            const good = !!readSet(s);
            return (
              <div
                key={i}
                data-drop={i}
                onClick={(e) => e.target === e.currentTarget && sel.length > 0 && moveTo(sel, String(i))}
                className={`flex flex-wrap gap-0.5 rounded-xl p-1.5 ${good ? "bg-black/20" : "bg-rose-600/50 ring-2 ring-rose-300"}`}
              >
                {s.map(tile)}
              </div>
            );
          })}
          {my && (
            <button
              data-drop="new"
              disabled={!sel.length && !drag}
              onClick={() => moveTo(sel, "new")}
              className="flex h-16 min-w-32 items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-white/50 px-3 font-bold text-white enabled:cursor-pointer enabled:border-gold enabled:bg-gold/15 sm:h-18"
              dir={dir()}
            >
              <Plus className="h-5 w-5" aria-hidden />{" "}{t("مجموعة جديدة")}
            </button>
          )}
        </div>
        {!d.table.length && !my && <p className="py-16 text-center text-on/85">{t("الطاولة فاضية")}</p>}
      </div>

      <p className="min-h-7 text-center text-lg font-bold" aria-live="polite">
        {over
          ? ""
          : !my
            ? t("دور {0}", room.seats[view.t]?.name)
            : opening !== null
              ? t("النزول الأول: {0} من 30", opening)
              : check && "error" in check && check.error
                ? t(check.error, ...(check.args || []))
                : sel.length
                  ? t("اختر مكانها على الطاولة")
                  : melded
                    ? t("دورك، اختر قطعاً أو اسحبها للطاولة")
                    : t("دورك، انزل بـ 30 نقطة أو أكثر من قطعك")}
      </p>

      <div data-drop="rack" className="rounded-2xl bg-[#2b2a33] p-3 shadow-[inset_0_-6px_0_#1a1920]" aria-label={t("قطعك")}>
        <div className="flex min-h-15 flex-wrap justify-center gap-1" dir="ltr" data-drop="rack">
          {d.rack.map(tile)}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button className="nw-btn nw-dark px-3 text-base" aria-pressed={by === "color"} onClick={() => (setBy("color"), setD({ ...d, rack: sorted(d.rack, "color") }))}>
            <Palette className="h-5 w-5" aria-hidden />{" "}{t("باللون")}
          </button>
          <button className="nw-btn nw-dark px-3 text-base" aria-pressed={by === "num"} onClick={() => (setBy("num"), setD({ ...d, rack: sorted(d.rack, "num") }))}>
            <ArrowDownWideNarrow className="h-5 w-5" aria-hidden />{" "}{t("بالرقم")}
          </button>
          {my && (
            <>
              <button
                className="nw-btn nw-dark px-3 text-base"
                disabled={!touched}
                onClick={() => {
                  setD(past[past.length - 1]);
                  setPast(past.slice(0, -1));
                  setSel([]);
                }}
              >
                <Undo2 className="h-5 w-5" aria-hidden />{" "}{t("تراجع")}
              </button>
              {sel.some((t) => mine.has(t) && !d.rack.includes(t)) && sel.every((t) => mine.has(t)) && (
                <button className="nw-btn nw-dark px-3 text-base" onClick={() => moveTo(sel, "rack")}>
                  {t("رجّعها لقطعي")}
                </button>
              )}
              {used > 0 ? (
                <button className="nw-btn nw-gold" disabled={!ok} onClick={() => act({ type: "play", table: d.table })}>
                  <Check className="h-5 w-5" aria-hidden />{" "}{t("أنهِ الدور")}
                </button>
              ) : (
                <button className="nw-btn nw-gold" onClick={() => act({ type: "draw" })}>
                  <Layers className="h-5 w-5" aria-hidden /> {view.poolCount ? t("اسحب ({0})", view.poolCount) : t("مرر الدور")}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {over && view.hands && (
        <div className="space-y-2">
          {view.hands.map((h, i) =>
            i === room.you || !h.length ? null : (
              <div key={i} className="rounded-xl bg-raise p-3">
                <p className="mb-1.5 font-bold">{t("بقي مع {0}", room.seats[i]?.name)}</p>
                <div className="flex flex-wrap gap-1" dir="ltr">
                  {sorted(h, "color").map((t) => (
                    <Face key={t} t={t} />
                  ))}
                </div>
              </div>
            ),
          )}
        </div>
      )}
      {drag && (
        <div className="pointer-events-none fixed z-50 flex gap-0.5" dir="ltr" style={{ left: drag.x, top: drag.y, transform: "translate(-50%, -60%)" }}>
          {drag.t.map((t) => (
            <Face key={t} t={t} />
          ))}
        </div>
      )}
    </div>
  );
}
