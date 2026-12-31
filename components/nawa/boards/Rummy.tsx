"use client";
import { ArrowDownWideNarrow, Check, Layers, Palette, Plus, RotateCcw, Undo2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { checkPlay, isJoker, readSet } from "@/games/rummy.mjs";
import type { BoardProps } from "@/lib/nawa/types";
import { t } from "@/lib/nawa/i18n";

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
    <span className={`flex h-12 w-9 shrink-0 flex-col items-center justify-center rounded-md bg-[#fff6df] shadow-[0_2px_0_#cbb98d,0_3px_5px_#0006] sm:h-15 sm:w-11 ${className}`}>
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
  const [drag, setDrag] = useState<{ t: string[]; x: number; y: number; to?: string } | null>(null);
  const dragged = useRef(false); // المتصفح يرسل click بعد الإفلات، نتجاهله
  const press = useRef<{ t: string; x: number; y: number; scroll: number; id: number; moved: boolean; held: boolean; el: HTMLElement; timer?: ReturnType<typeof setTimeout> } | null>(null);
  const at = useRef({ x: 0, y: 0 }); // موضع الإصبع أثناء السحب
  const root = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);

  // وصلت حالة جديدة من الخادم: نرجع لها
  useEffect(() => {
    setD(fresh());
    setSel([]);
    setPast([]);
    setDrag(null);
    clearTimeout(press.current?.timer);
    press.current = null;
  }, [view.evId, room.round]); // eslint-disable-line react-hooks/exhaustive-deps

  // السحب قرب أعلى الشاشة أو قرب قطعك يحرك الصفحة، وكلما اقتربت زادت السرعة
  const dragging = !!drag;
  useEffect(() => {
    if (!dragging) return;
    let id = 0;
    let below = false; // قطعة مسحوبة من اليد تعبر حافة التمرير وهي طالعة، فلا نحرك الصفحة حتى تتجاوزها
    const EDGE = 76;
    const step = () => {
      const d = dock.current;
      const docked = !!d && getComputedStyle(d).position === "sticky";
      const floor = docked ? d.getBoundingClientRect().top : innerHeight;
      const { y } = at.current;
      if (y < floor - EDGE) below = true;
      const up = EDGE - y;
      const down = y - (floor - EDGE);
      const inRack = docked && y > floor + 24;
      const v = up > 0 ? -up : below && down > 0 && !inRack ? down : 0;
      if (v) scrollBy(0, Math.sign(v) * (2 + (Math.min(Math.abs(v), EDGE) / EDGE) * 12));
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [dragging]);
  // بعد الإمساك بقطعة نمنع تمرير الصفحة بالإصبع. وبدونه يبتلع كروم أول لمسة بعد إفلات سريع
  useEffect(() => {
    const el = root.current;
    const f = (e: TouchEvent) => press.current?.held && e.cancelable && e.preventDefault();
    el?.addEventListener("touchmove", f, { passive: false });
    return () => el?.removeEventListener("touchmove", f);
  }, []);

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
    if (to !== "new" && tiles.every((t) => d.table[+to]?.includes(t))) return;
    const add = to === "new" ? [] : n.table[+to];
    if (!add) return;
    const list = sorted(tiles, "num");
    // نجرب الطرفين، ونرتبها تلقائياً إذا صارت صحيحة
    const set = readSet([...add, ...list])?.tiles || readSet([...list, ...add])?.tiles || (add.length && num(list[0]) < num(add[0]) ? [...list, ...add] : [...add, ...list]);
    change({ ...n, table: to === "new" ? [...n.table, set] : n.table.map((s, i) => (i === +to ? set : s)) });
    if (to === "new") requestAnimationFrame(() => board.current?.querySelector("[data-set]:last-of-type")?.scrollIntoView({ block: "nearest" }));
  };

  const tap = (t: string) => {
    if (!my) return;
    // قطع محددة ثم لمست مجموعة: تنضم لها
    const i = d.table.findIndex((s) => s.includes(t));
    if (sel.length && i >= 0 && !sel.includes(t) && !sel.some((x) => d.table[i].includes(x))) return moveTo(sel, String(i));
    setSel(sel.includes(t) ? sel.filter((x) => x !== t) : [...sel, t]);
  };
  const target = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drop]")?.dataset.drop;
  const drop = () => {
    clearTimeout(press.current?.timer);
    press.current = null;
    setDrag(null);
  };
  /** قطع اليد تُسحب فوراً. وقطع الطاولة باللمس تحتاج إمساكاً قصيراً، حتى يبقى التمرير بالإصبع ممكناً */
  const down = (e: React.PointerEvent, t: string) => {
    dragged.current = false;
    if (!my || e.button || press.current) return;
    const el = e.currentTarget as HTMLElement;
    const now = e.pointerType !== "touch" || d.rack.includes(t);
    const p = { t, x: e.clientX, y: e.clientY, scroll: scrollY, id: e.pointerId, moved: false, held: now, el, timer: undefined as ReturnType<typeof setTimeout> | undefined };
    press.current = p;
    at.current = { x: p.x, y: p.y };
    if (now) return el.setPointerCapture(e.pointerId);
    p.timer = setTimeout(() => {
      if (press.current !== p) return;
      p.held = p.moved = dragged.current = true;
      try {
        el.setPointerCapture(p.id);
        navigator.vibrate?.(25);
      } catch {}
      setDrag({ t: sel.includes(t) ? sel : [t], ...at.current });
    }, 220);
  };
  const move = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    at.current = { x: e.clientX, y: e.clientY };
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 9) return;
    if (!p.held) return drop(); // تمرير للصفحة
    p.moved = true;
    dragged.current = true;
    setDrag({ t: sel.includes(p.t) ? sel : [p.t], x: e.clientX, y: e.clientY, to: target(e.clientX, e.clientY) });
  };
  const up = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    if (p.moved && drag) {
      const to = target(e.clientX, e.clientY);
      if (scrollY === p.scroll && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 9) tap(p.t); // ضغطة طويلة بلا سحب
      else if (to) moveTo(drag.t, to);
    }
    drop();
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
      onPointerCancel={drop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (!dragged.current) tap(t);
        dragged.current = false;
      }}
      className={`${mine.has(t) && d.rack.includes(t) ? "touch-none" : "touch-pan-y"} rounded-md transition-transform duration-100 select-none [-webkit-touch-callout:none] ${my ? "cursor-grab" : ""} ${sel.includes(t) ? "-translate-y-1.5 ring-3 ring-gold" : view.fresh?.includes(t) && !touched ? "ring-2 ring-emerald-300" : ""} ${drag?.t.includes(t) ? "opacity-30" : ""}`}
    >
      <Face t={t} />
    </button>
  );

  const over = room.phase === "over";
  return (
    <div ref={root} className="space-y-3">
      <div ref={board} data-drop={my ? "new" : undefined} className="min-h-60 rounded-3xl bg-raise p-2.5 sm:p-4" aria-label={t("الطاولة")}>
        <div className="flex flex-wrap items-start gap-2 sm:gap-3" dir="ltr">
          {d.table.map((s, i) => {
            const good = !!readSet(s);
            return (
              <div
                key={i}
                data-drop={i}
                data-set
                onClick={(e) => e.target === e.currentTarget && sel.length > 0 && moveTo(sel, String(i))}
                className={`flex scroll-mt-4 scroll-mb-80 flex-wrap gap-0.5 rounded-xl p-1.5 ${drag?.to === String(i) ? "bg-gold/40 ring-3 ring-gold" : good ? "bg-black/20" : "bg-rose-600/50 ring-2 ring-rose-300"}`}
              >
                {s.map(tile)}
              </div>
            );
          })}
        </div>
        {!d.table.length && !my && <p className="py-16 text-center text-on/85">{t("الطاولة فاضية")}</p>}
      </div>

      <div ref={dock} data-drop="rack" className="z-20 -mx-2 rounded-t-2xl bg-[#2b2a33] p-2 pb-[max(.5rem,env(safe-area-inset-bottom))] shadow-[0_-8px_20px_#0006] sm:mx-0 sm:p-3 [@media(min-height:560px)]:sticky [@media(min-height:560px)]:bottom-0" aria-label={t("قطعك")}>
        <div className="mb-2 flex min-h-11 items-center gap-2">
          <p className="flex-1 leading-snug font-bold" aria-live="polite">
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
          {my && (
            <button
              data-drop="new"
              disabled={!sel.length && !drag}
              onClick={() => moveTo(sel, "new")}
              className="flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-xl border-2 border-dashed border-white/40 px-3 font-bold text-white/75 enabled:cursor-pointer enabled:border-gold enabled:bg-gold/20 enabled:text-white"
            >
              <Plus className="h-5 w-5" aria-hidden />{" "}{t("مجموعة جديدة")}
            </button>
          )}
        </div>
        <div className="flex max-h-[9.75rem] min-h-12 flex-wrap justify-center gap-1 overflow-y-auto pt-1.5 sm:max-h-none" dir="ltr">
          {d.rack.map(tile)}
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-1 sm:gap-2">
          <button
            className="nw-btn nw-dark px-2.5 text-base sm:px-3"
            onClick={() => {
              const next = by === "color" ? "num" : "color";
              setBy(next);
              setD({ ...d, rack: sorted(d.rack, next) });
            }}
          >
            {by === "color" ? <ArrowDownWideNarrow className="h-5 w-5" aria-hidden /> : <Palette className="h-5 w-5" aria-hidden />}{" "}
            <span className="max-sm:sr-only">{by === "color" ? t("رتّب بالرقم") : t("رتّب باللون")}</span>
          </button>
          {my && (
            <>
              <button
                className="nw-btn nw-dark px-2.5 text-base sm:px-3"
                disabled={!touched}
                onClick={() => {
                  setD(past[past.length - 1]);
                  setPast(past.slice(0, -1));
                  setSel([]);
                }}
              >
                <Undo2 className="h-5 w-5" aria-hidden />{" "}<span className="max-sm:sr-only">{t("تراجع خطوة")}</span>
              </button>
              <button
                className="nw-btn nw-dark px-2.5 text-base sm:px-3"
                disabled={!touched}
                onClick={() => {
                  setD(fresh());
                  setPast([]);
                  setSel([]);
                }}
              >
                <RotateCcw className="h-5 w-5" aria-hidden />{" "}{t("رجّع الكل")}
              </button>
              {used > 0 ? (
                <button className="nw-btn nw-gold px-3.5 sm:px-5" disabled={!ok} onClick={() => act({ type: "play", table: d.table })}>
                  <Check className="h-5 w-5" aria-hidden />{" "}{t("أنهِ الدور")}
                </button>
              ) : (
                <button className="nw-btn nw-gold px-3.5 sm:px-5" onClick={() => act({ type: "draw" })}>
                  <Layers className="h-5 w-5" aria-hidden /> {view.poolCount ? t("اسحب ({0})", view.poolCount) : t("مرر الدور")}
                </button>
              )}
              {sel.some((t) => mine.has(t) && !d.rack.includes(t)) && sel.every((t) => mine.has(t)) && (
                <button className="nw-btn nw-dark px-2.5 text-base sm:px-3" onClick={() => moveTo(sel, "rack")}>
                  {t("رجّعها لقطعي")}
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
