"use client";
import Link from "next/link";
import { ChevronDown, Loader2, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { BOT_POINTS, DAILY_CAP, PER_EXTRA_PLAYER, WIN_POINTS } from "@/games/points.mjs";
import { api, session } from "@/lib/nawa/account";
import { useNawa } from "@/lib/nawa/client";
import { GAMES, pointsText } from "@/lib/nawa/games";
import { t } from "@/lib/nawa/i18n";
import type { GameId } from "@/lib/nawa/types";
import Avatar from "./Avatar";
import Shell from "./Shell";

type Period = "day" | "week" | "month" | "year" | "all";
interface Board {
  list: { id: string; name: string; avatar: string; pts: number; wins: number }[];
  mine: { pts: number; rank: number | null } | null;
}
const PERIODS: { id: Period; name: string }[] = [
  { id: "day", name: "اليوم" },
  { id: "week", name: "الأسبوع" },
  { id: "month", name: "الشهر" },
  { id: "year", name: "السنة" },
  { id: "all", name: "الكل" },
];
const MEDAL = ["#ffc53d", "#c3ccd4", "#d99a5b"];

export default function Top() {
  const { s } = useNawa();
  const [period, setPeriod] = useState<Period>("week");
  const [data, setData] = useState<Board | null>(null);
  const [err, setErr] = useState("");
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let live = true;
    setData(null);
    setErr("");
    session()
      .then(() => api<Board>("GET", `top?period=${period}`))
      .then(
        (d) => live && setData(d),
        (e) => live && setErr(e.message),
      );
    return () => {
      live = false;
    };
  }, [period, again]);
  const me = s.me;
  return (
    <Shell s={s}>
      <h1 className="pt-2 font-display text-5xl leading-tight">{t("المتصدرون")}</h1>
      <p className="mt-1 mb-5 text-lg text-on/85">{t("كل فوز يعطيك نقاطاً. الأكثر نقاطاً في الأعلى.")}</p>
      <div className="mb-4 grid grid-cols-5 gap-1.5" role="group" aria-label={t("الفترة")}>
        {PERIODS.map((p) => (
          <button
            key={p.id}
            aria-pressed={p.id === period}
            onClick={() => setPeriod(p.id)}
            className={`min-h-12 cursor-pointer rounded-xl px-1 font-bold transition ${p.id === period ? "bg-gold text-coal" : "bg-raise hover:bg-raise2"}`}
          >
            {t(p.name)}
          </button>
        ))}
      </div>
      {me && data?.mine && (
        <div className="mb-4 flex items-center gap-3 rounded-2xl bg-pick p-3 text-white">
          <Avatar av={me.avatar} className="h-11 w-11" />
          <span className="min-w-0 flex-1 truncate font-bold">{data.mine.rank ? t("ترتيبك {0}", data.mine.rank) : t("ما جمعت نقاطاً في هذه الفترة بعد")}</span>
          <b>{pointsText(data.mine.pts)}</b>
        </div>
      )}
      <div className="nw-panel min-h-72 p-2 sm:p-3">
        {err ? (
          <div className="grid h-64 place-items-center content-center gap-3 text-center">
            <p className="font-bold text-bad">{err}</p>
            <button className="nw-btn nw-line" onClick={() => setAgain(again + 1)}>
              {t("حاول مرة ثانية")}
            </button>
          </div>
        ) : !data ? (
          <div className="grid h-64 place-items-center">
            <Loader2 className="h-8 w-8 animate-spin" aria-label={t("جاري التحميل")} />
          </div>
        ) : !data.list.length ? (
          <div className="grid h-64 place-items-center content-center gap-3 text-center">
            <Trophy className="h-12 w-12 text-soft" aria-hidden />
            <p className="text-lg font-bold">{t("ما فاز أحد في هذه الفترة بعد. كن الأول!")}</p>
            <Link href="/" className="nw-btn nw-gold">
              {t("العب الآن")}
            </Link>
          </div>
        ) : (
          <ol className="divide-y divide-line">
            {data.list.map((x, i) => {
              const rank = data.list.findIndex((y) => y.pts === x.pts) + 1;
              return (
                <li key={x.id} aria-current={x.id === me?.id || undefined} className={`flex min-h-16 items-center gap-3 rounded-xl px-2 sm:px-3 ${x.id === me?.id ? "bg-gold/20" : ""}`}>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-lg font-black tabular-nums" style={rank <= 3 ? { background: MEDAL[rank - 1], color: "#14292b" } : undefined}>
                    {rank}
                  </span>
                  <Avatar av={x.avatar} className="h-10 w-10" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{x.name}</span>
                    <span className="block text-sm text-soft">{t("مرات الفوز: {0}", x.wins)}</span>
                  </span>
                  <b className="shrink-0">{pointsText(x.pts)}</b>
                </li>
              );
            })}
          </ol>
        )}
      </div>
      <details className="nw-panel group mt-4">
        <summary className="flex cursor-pointer list-none items-center justify-between text-xl font-bold">
          {t("كيف تُحسب النقاط؟")} <ChevronDown className="h-5 w-5 transition group-open:rotate-180" aria-hidden />
        </summary>
        <ul className="mt-3 list-disc space-y-2 ps-5 leading-relaxed">
          <li>{GAMES.map((g) => `${t(g.name)} ${WIN_POINTS[g.id as GameId]}`).join(t("، "))}</li>
          <li>{t("كل لاعب إضافي في الغرفة يزيد الفائز {0} نقاط.", PER_EXTRA_PLAYER)}</li>
          <li>{t("ضد الكمبيوتر: سهل {0}، متوسط {1}، صعب {2}، وبحد {3} نقطة في اليوم.", BOT_POINTS.easy, BOT_POINTS.medium, BOT_POINTS.hard, DAILY_CAP.bot)}</li>
          <li>{t("غرف الأصدقاء بحد {0} نقطة في اليوم. مع المجهولين بدون حد.", DAILY_CAP.private)}</li>
          <li>{t("الفترات بتوقيت الرياض، والأسبوع يبدأ يوم الأحد.")}</li>
        </ul>
      </details>
    </Shell>
  );
}
