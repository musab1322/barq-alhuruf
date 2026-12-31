"use client";
import confetti from "canvas-confetti";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Bot, CircleHelp, Layers, LayoutGrid, Loader2, LogOut, MessageCircle, RotateCcw, Shuffle, Trophy, WifiOff, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type NawaClient, type Snapshot, useCountdown } from "@/lib/nawa/client";
import { playEvent } from "@/lib/nawa/events";
import { countText, gameMeta, LEVELS, pointsText } from "@/lib/nawa/games";
import { addResult } from "@/lib/nawa/stats";
import type { BoardProps, Room } from "@/lib/nawa/types";
import { sounds } from "@/lib/sound";
import Avatar from "./Avatar";
import { Rules } from "./GamePage";
import Shell from "./Shell";
import { t } from "@/lib/nawa/i18n";

const Wait = () => (
  <div className="grid h-80 place-items-center">
    <Loader2 className="h-8 w-8 animate-spin" aria-label={t("جاري التحميل")} />
  </div>
);
// كل لوحة تُحمّل وقت الحاجة فقط
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const BOARDS: Record<string, React.ComponentType<BoardProps<any>>> = {
  xo: dynamic(() => import("./boards/Xo"), { loading: Wait }),
  connect4: dynamic(() => import("./boards/Connect4"), { loading: Wait }),
  uno: dynamic(() => import("./boards/Uno"), { loading: Wait }),
  jackaroo: dynamic(() => import("./boards/Jackaroo"), { loading: Wait }),
  rummy: dynamic(() => import("./boards/Rummy"), { loading: Wait }),
  ludo: dynamic(() => import("./boards/Ludo"), { loading: Wait }),
};
/** ألوان المقاعد في كل لعبة، حتى يطابق اسم اللاعب لون قطعه */
export const SEAT_COLORS: Record<string, string[]> = {
  xo: ["#ff7a66", "#ffc53d"],
  connect4: ["#ff4b45", "#ffc928"],
  ludo: ["#ef3b36", "#2f86eb", "#ffc928", "#2fa84f"],
  jackaroo: ["#ef3b36", "#2f86eb", "#ffc928", "#2fa84f", "#b06cf5", "#ff8b2b"],
};

export default function Table({ c, s, room }: { c: NawaClient; s: Snapshot; room: Room }) {
  const router = useRouter();
  const g = gameMeta(room.game)!;
  const Board = BOARDS[room.game];
  const over = room.phase === "over";
  const my = !over && room.turn === room.you;
  const me = room.seats[room.you];
  const [help, setHelp] = useState(false);
  const [quit, setQuit] = useState(false);
  const seenEv = useRef<number | null>(null);

  // أصوات وتنبيهات أحداث اللعبة
  const evId = room.view?.evId ?? 0;
  useEffect(() => {
    if (seenEv.current !== null && evId > seenEv.current)
      for (const e of room.view?.log ?? []) {
        if (e.id <= seenEv.current) continue;
        const text = playEvent(room, e);
        if (text) c.toast(text);
      }
    seenEv.current = evId;
  }, [evId, room.round]); // eslint-disable-line react-hooks/exhaustive-deps

  // تنبيه الدور: صوت واهتزاز وعنوان التبويب
  useEffect(() => {
    if (!my || me?.auto) return;
    const beep = setTimeout(sounds.turn, 260);
    try {
      navigator.vibrate?.(120);
    } catch {}
    const old = document.title;
    document.title = t("● دورك الآن!");
    return () => {
      clearTimeout(beep);
      document.title = old;
    };
  }, [my, me?.auto]);

  const won = !!room.over?.winners?.includes(room.you);
  useEffect(() => {
    if (!over || !room.over?.winners) return;
    const draw = !room.over.winners.length;
    if (!draw) addResult(room.game, won, `${room.code}:${room.round}`);
    if (won) {
      sounds.win();
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
        for (const x of [0.2, 0.8]) confetti({ particleCount: 90, spread: 75, origin: { x, y: 0.65 }, colors: ["#ffc53d", "#ff5a4f", "#4aa8ff", "#58c26a", "#fffdf7"] });
    } else sounds.lose();
  }, [over, room.round]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Shell s={{ ...s, lobby: null }} wide slim onBack={() => (over ? router.push("/") : setQuit(true))}>
      <div className="mx-auto flex max-w-4xl flex-col gap-3 pb-4">
        <div className="flex items-center gap-2">
          <h1 className="font-display text-2xl leading-none">{t(g.name)}</h1>
          <span className="text-sm text-on/85">
            {t("الجولة {0}", room.round)}
            {room.kind === "bot" && ` · ${t(LEVELS.find((l) => l.id === room.level)?.name || "")}`}
          </span>
          <span className="flex-1" />
          <button className="grid h-11 w-11 cursor-pointer place-items-center rounded-xl bg-on/10 hover:bg-on/20" aria-label={t("طريقة اللعب")} onClick={() => setHelp(true)}>
            <CircleHelp className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <Seats c={c} room={room} />
        {me?.auto && !over && (
          <button className="nw-btn nw-gold" onClick={() => c.send({ t: "back" })}>
            {t("الكمبيوتر يلعب عنك. اضغط هنا لترجع")}
          </button>
        )}
        {over && <Result c={c} room={room} />}
        {room.view && <Board view={room.view} room={room} my={my && !me?.auto} act={c.act} />}
      </div>
      {help && (
        <Modal title={t("طريقة لعب {0}", t(g.name))} onClose={() => setHelp(false)}>
          <Rules g={g} />
        </Modal>
      )}
      {quit && (
        <Modal title={t("ترجع لقائمة الألعاب؟")} onClose={() => setQuit(false)}>
          <p className="mt-2 leading-relaxed text-soft">
            {room.kind === "bot" ? t("لعبتك تنتظرك، وترجع لها من أعلى القائمة.") : t("مكانك محفوظ والوقت مستمر، وترجع للعبة من أعلى القائمة.")}{" "}
            {t("إذا انسحبت:")}{" "}
            {room.kind === "bot" ? t("تنتهي هذه الجولة.") : room.seats.length === 2 ? t("يفوز خصمك بهذه الجولة.") : t("يكمل الكمبيوتر عنك، وما تقدر ترجع لهذه الجولة.")}
          </p>
          <div className="mt-5 grid gap-2">
            <button
              className="nw-btn nw-gold"
              onClick={() => {
                setQuit(false);
                router.push("/");
              }}
            >
              <LayoutGrid className="h-5 w-5" aria-hidden />{" "}{t("قائمة الألعاب")}
            </button>
            <button className="nw-btn nw-line" onClick={() => setQuit(false)}>
              {t("أكمل اللعب")}
            </button>
            <button
              className="nw-btn text-bad hover:bg-bad/10"
              onClick={() => {
                c.leave();
                router.push("/");
              }}
            >
              <LogOut className="h-5 w-5" aria-hidden />{" "}{t("انسحب من اللعبة")}
            </button>
          </div>
        </Modal>
      )}
    </Shell>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close(); // Next يخفي الصفحة السابقة ولا يزيلها، فتبقى النافذة تحجب الصفحة الجديدة
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto max-h-[85dvh] w-[min(32rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl bg-paper text-ink backdrop:bg-black/65"
    >
      <div className="p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-2xl font-black">{title}</h2>
          <button className="-m-2 grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-xl hover:bg-ink/10" aria-label={t("إغلاق")} onClick={onClose}>
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** شريط اللاعبين: صاحب الدور، الوقت المتبقي، عدد الأوراق، والفوزات */
function Seats({ c, room }: { c: NawaClient; room: Room }) {
  const left = useCountdown(c, room.phase === "playing" ? room.turnEndsAt : null);
  const counts = (room.view as { counts?: number[] } | undefined)?.counts;
  const colors = SEAT_COLORS[room.game];
  const partner = room.opts.teams && (room.view as { teams?: boolean } | undefined)?.teams ? (room.you + room.seats.length / 2) % room.seats.length : -1;
  const n = room.seats.length;
  return (
    <ul className={`grid gap-2 ${n === 2 ? "grid-cols-2" : n === 3 || n > 4 ? (n > 6 ? "grid-cols-4" : "grid-cols-3") : "grid-cols-4"}`} aria-label={t("اللاعبون")}>
      {room.seats.map((x, i) => {
        const on = room.phase === "playing" && room.turn === i;
        const low = on && left !== null && left <= 8;
        return (
          <li
            key={i}
            aria-current={on || undefined}
            className={`relative min-w-0 overflow-hidden rounded-xl px-2 py-2 transition sm:px-3 ${on ? "bg-cream text-coal" : "bg-raise text-on"}`}
          >
            {x.acc && i !== room.you && <button className="absolute inset-0 z-10 cursor-pointer rounded-xl" aria-label={t("تحدث مع {0}", x.name)} onClick={() => c.openThread(x.acc!)} />}
            <div className="flex items-center gap-1.5 font-bold">
              {x.av ? (
                <span className={`shrink-0 rounded-full p-0.5 ${n > 2 ? "max-sm:hidden" : ""}`} style={{ background: colors?.[i] }}>
                  <Avatar av={x.av} className="h-7 w-7" />
                </span>
              ) : null}
              {colors && <span className={`h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-black/25 ${x.av ? (n > 2 ? "sm:hidden" : "hidden") : ""}`} style={{ background: colors[i] }} />}
              <span className="truncate">{i === room.you ? t("أنت") : x.name}</span>
              {(x.bot || x.auto) && <Bot className={`h-4 w-4 shrink-0 ${n > 2 && !x.auto ? "max-sm:hidden" : ""}`} aria-label={t("كمبيوتر")} />}
              {!x.on && <WifiOff className="h-4 w-4 shrink-0" aria-label={t("غير متصل")} />}
              {x.acc && i !== room.you && <MessageCircle className={`h-4 w-4 shrink-0 ${n > 3 ? "max-sm:hidden" : ""}`} aria-hidden />}
              {i === partner && <span className={`shrink-0 text-xs ${on ? "text-coal/75" : "text-on/85"}`}>{t("شريكك")}</span>}
            </div>
            <div className={`flex flex-wrap items-center gap-x-2 text-sm sm:gap-x-3 ${on ? "text-coal/75" : "text-on/85"}`}>
              <span className="flex items-center gap-1" title={t("الفوزات")}>
                <Trophy className="h-3.5 w-3.5" aria-label={t("فوزات")} /> {x.wins}
              </span>
              {counts && (
                <span className="flex items-center gap-1">
                  <Layers className="h-3.5 w-3.5" aria-hidden /> {counts[i]}
                  <span className="sr-only">{room.game === "rummy" ? t("قطعة") : t("ورقة")}</span>
                </span>
              )}
              {on && left !== null && <span className={`ms-auto font-bold tabular-nums ${low ? "text-rose-700" : ""}`}>{t("{0} ث", left)}</span>}
            </div>
            {on && left !== null && (
              <span className="absolute inset-x-0 bottom-0 h-1 bg-black/10">
                <span className={`block h-full ltr:origin-left rtl:origin-right transition-transform duration-300 ease-linear ${low ? "bg-rose-600" : "bg-felt-600"}`} style={{ transform: `scaleX(${Math.min(1, (left * 1000) / (room.turnMs || 1))})` }} />
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Result({ c, room }: { c: NawaClient; room: Room }) {
  const router = useRouter();
  const g = gameMeta(room.game)!;
  const w = room.over?.winners;
  const won = !!w?.includes(room.you);
  const names = w?.map((i) => room.seats[i]?.name).join(t(" و"));
  const live = room.seats.filter((x) => !x.gone);
  const enough = live.length >= g.min;
  const asked = room.again.includes(room.you);
  const others = room.seats.map((x, i) => ({ ...x, i })).filter((x) => !x.bot && x.on && x.i !== room.you);
  const waiting = others.filter((x) => !room.again.includes(x.i));
  const scores = room.over?.scores;
  const order = scores && w ? room.seats.map((x, i) => ({ name: i === room.you ? t("أنت") : x.name, v: scores[i], win: w.includes(i) })).sort((a, b) => +b.win - +a.win || b.v - a.v) : null;
  const unit = room.game === "ludo" || room.game === "jackaroo" ? t("وصلت البيت") : t("نقطة");
  return (
    <section className="animate-[slideup_.25s_ease-out] rounded-2xl bg-paper p-5 text-center text-ink" aria-live="polite">
      <h2 className="font-display text-4xl leading-tight">
        {!w ? t("انتهت الجولة") : !w.length ? t("تعادل!") : won ? (w.length > 1 ? t("فاز فريقك!") : t("فزت!")) : w.length > 1 && room.game === "jackaroo" ? t("فاز فريق {0}", names) : t("فاز {0}", names)}
      </h2>
      {!!room.over?.points?.[room.you] && <p className="mx-auto mt-2 w-fit rounded-lg bg-gold px-3 py-1 text-lg font-black text-coal">{pointsText(room.over.points[room.you]).replace(/^\d+/, "\u2066+$&\u2069")}</p>}
      {room.over?.reason === "left" && <p className="text-soft">{t("خصمك غادر اللعبة")}</p>}
      {room.seats.length === 2 && w && (
        <p className="mt-1 text-lg">
          {room.seats[0].name} <b className="text-2xl tabular-nums">{room.seats[0].wins}</b> : <b className="text-2xl tabular-nums">{room.seats[1].wins}</b> {room.seats[1].name}
          {room.draws > 0 && <span className="text-soft">{" "}· {t("تعادل {0}", room.draws)}</span>}
        </p>
      )}
      {order && order.length > 0 && room.over?.reason !== "left" && (
        <ol className="mx-auto mt-3 max-w-sm divide-y divide-line text-start">
          {order.map((x, i) => (
            <li key={i} className={`flex justify-between py-1.5 ${x.win ? "font-black" : ""}`}>
              <span>
                {i + 1}. {x.name}
              </span>
              <span>
                <span dir="ltr">{x.v}</span> {unit}
              </span>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {enough && (
          <button className="nw-btn nw-gold min-w-48" disabled={asked} onClick={() => c.send({ t: "again" })}>
            <RotateCcw className="h-5 w-5" aria-hidden /> {asked ? t("ننتظر {0}…", waiting.length === 1 ? waiting[0].name : countText(waiting.length)) : t("إعادة اللعب")}
          </button>
        )}
        {room.kind === "public" && (
          <button className={`nw-btn ${enough ? "nw-line" : "nw-gold"}`} onClick={() => c.send({ t: "quick", game: room.game, size: room.size })}>
            <Shuffle className="h-5 w-5" aria-hidden /> {g.max === 2 ? t("خصم جديد") : t("لاعبون جدد")}
          </button>
        )}
        {room.kind === "private" && room.host === room.you && (
          <button className={`nw-btn ${enough ? "nw-line" : "nw-gold"}`} onClick={() => c.send({ t: "tolobby" })}>
            {t("صالة الغرفة")}
          </button>
        )}
        <button
          className="nw-btn nw-line"
          onClick={() => {
            c.leave();
            router.push("/");
          }}
        >
          {t("كل الألعاب")}
        </button>
      </div>
      {!asked && room.again.length > 0 && <p className="mt-3 font-bold text-accent">{t("{0} يبغى يعيد!", room.again.map((i) => room.seats[i]?.name).join(t("، ")))}</p>}
    </section>
  );
}
