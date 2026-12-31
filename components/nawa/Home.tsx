"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bot, Play, Trophy, UserRoundPlus, Users, Shuffle } from "lucide-react";
import { useEffect, useState } from "react";
import { type NawaClient, parseCode, roomPath, useCountdown, useNawa } from "@/lib/nawa/client";
import { countText, GAMES, gameMeta, playersText } from "@/lib/nawa/games";
import { readStats } from "@/lib/nawa/stats";
import type { GameMeta, OpenRoom } from "@/lib/nawa/types";
import Art, { TINT } from "./Art";
import Shell from "./Shell";
import { t } from "@/lib/nawa/i18n";

export default function Home() {
  const { c, s } = useNawa();
  const router = useRouter();
  const [stats, setStats] = useState<ReturnType<typeof readStats>>({});
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    // روابط برق الحروف القديمة كانت على الصفحة الرئيسية: /?r=12345
    if (new URLSearchParams(location.search).has("r")) location.replace(`/barq${location.search}`);
    setStats(readStats());
  }, []);
  useEffect(() => {
    c?.lobby(true);
    return () => c?.lobby(false);
  }, [c]);

  // ادخلت رمزاً من هنا: لما نعرف لعبته ننتقل لصفحتها
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (!asked) return;
    if (s.joinError) {
      setErr(s.joinError);
      setAsked(false);
    } else if (s.room) router.push(roomPath(s.room.game, s.room.code));
  }, [asked, s.joinError, s.room, router]);

  const enter = (e: React.FormEvent) => {
    e.preventDefault();
    const d = parseCode(code);
    if (d.length === 5) return void (location.href = `/barq?r=${d}`);
    if (d.length !== 6) return setErr(t("رمز الغرفة 6 أرقام (أو 5 لبرق الحروف)"));
    setErr("");
    setAsked(true);
    c?.join(d);
  };

  const mine = s.room && s.room.phase !== "over" ? s.room : null;
  const open = s.lobby?.open ?? [];
  return (
    <Shell s={s} wide>
      <section className="flex flex-col gap-6 pt-4 pb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-5xl leading-[1.15] sm:text-6xl">{t("اختر لعبتك")}</h1>
          <p className="mt-2 max-w-md text-lg leading-relaxed text-on/85">{t("العب مع أصحابك برابط، أو مع شخص ما تعرفه، أو ضد الكمبيوتر. بدون تسجيل.")}</p>
        </div>
        <form onSubmit={enter} className="w-full md:w-80">
          <label htmlFor="code" className="mb-1.5 block font-bold">
            {t("عندك رمز غرفة؟")}
          </label>
          <div className="flex gap-2">
            <input
              id="code"
              className="nw-input text-center font-bold tracking-[.2em]"
              dir="ltr"
              inputMode="numeric"
              autoComplete="off"
              maxLength={7}
              placeholder="000000"
              value={code}
              aria-invalid={!!err}
              aria-describedby="code-err"
              onChange={(e) => {
                setCode(e.target.value);
                setErr("");
              }}
            />
            <button className="nw-btn nw-gold shrink-0" disabled={asked}>
              {t("ادخل")}
            </button>
          </div>
          <p id="code-err" className="mt-1.5 min-h-6 text-sm font-bold text-warn">
            {err}
          </p>
        </form>
      </section>

      {mine && (
        <Link href={roomPath(mine.game, mine.code)} className="mb-6 flex items-center gap-4 rounded-2xl bg-gold p-4 text-coal hover:brightness-105">
          <Play className="h-7 w-7 shrink-0 rtl:-scale-x-100" aria-hidden />
          <span className="flex-1 text-lg font-bold">{t("عندك لعبة {0} مستمرة", t(gameMeta(mine.game)!.name))}</span>
          <span className="font-bold underline underline-offset-4">{t("ارجع لها")}</span>
        </Link>
      )}

      {c && open.length > 0 && (
        <section className="mb-8" aria-label={t("غرف تنتظر لاعبين")}>
          <h2 className="mb-3 font-display text-2xl">{t("ينتظرون لاعبين الآن")}</h2>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {open.map((r) => (
              <OpenCard key={r.code} r={r} c={c} />
            ))}
          </div>
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label={t("الألعاب")}>
        {GAMES.map((g, i) => (
          <GameCard key={g.id} g={g} big={i === 0} playing={s.lobby?.playing[g.id] || 0} rec={stats[g.id]} />
        ))}
      </section>
    </Shell>
  );
}

export function OpenCard({ r, c }: { r: OpenRoom; c: NawaClient }) {
  const left = useCountdown(c, r.waitUntil);
  const g = gameMeta(r.game)!;
  return (
    <Link href={roomPath(r.game, r.code)} className="flex w-64 shrink-0 items-center gap-3 rounded-2xl bg-raise p-3 hover:bg-raise2">
      <span className="grid h-14 w-16 shrink-0 place-items-center overflow-hidden rounded-xl" style={{ background: TINT[r.game] }}>
        <Art id={r.game} className="w-full" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">
          {t("{0} مع {1}", t(g.name), r.host)}
        </span>
        <span className="block text-sm text-on/85">
          {t("{0} من {1}", r.count, r.size)}
          {left !== null && t(" · تبدأ خلال {0} ث", left)}
        </span>
      </span>
    </Link>
  );
}

function GameCard({ g, big, playing, rec }: { g: GameMeta; big: boolean; playing: number; rec?: { played: number; won: number } }) {
  return (
    <Link
      href={`/play/${g.id}`}
      className={`group flex flex-col overflow-hidden rounded-3xl text-white transition duration-200 hover:-translate-y-1 ${big ? "sm:col-span-2" : ""}`}
      style={{ background: TINT[g.id] }}
    >
      <div className="relative grid h-44 place-items-center overflow-hidden bg-black/10">
        <Art id={g.id} className={`transition duration-300 group-hover:scale-105 ${big ? "h-44" : "h-40"}`} />
        {playing > 0 && <span className="absolute start-3 top-3 rounded-lg bg-black/55 px-2.5 py-1 text-sm font-bold">{t("{0} الآن", countText(playing))}</span>}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h2 className="font-display text-3xl leading-tight">{t(g.name)}</h2>
        <p className="mt-1 leading-relaxed text-white/95">{t(g.tagline)}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-bold text-white/95">
          <span className="flex items-center gap-1.5">
            <Users className="h-4 w-4" aria-hidden /> {playersText(g)}
          </span>
          {rec && rec.played > 0 && (
            <span className="flex items-center gap-1.5">
              <Trophy className="h-4 w-4" aria-hidden />{" "}{t("فزت {0} من {1}", rec.won, rec.played)}
            </span>
          )}
        </div>
        <div className="mt-auto flex items-center gap-3 pt-4">
          <span className="nw-btn flex-1 bg-white text-coal group-hover:bg-gold">
            <Play className="h-5 w-5 rtl:-scale-x-100" aria-hidden />{" "}{t("العب الآن")}
          </span>
          <span className="flex gap-1.5 text-white/90" aria-hidden>
            {g.bots && <Bot className="h-5 w-5" />}
            <UserRoundPlus className="h-5 w-5" />
            <Shuffle className="h-5 w-5" />
          </span>
        </div>
        <span className="sr-only">
          {t("الأوضاع:")}{" "}{g.bots && t("ضد الكمبيوتر، ")}{t("مع الأصدقاء، مع مجهولين.")}{" "}{countText(g.min)}{" "}{t("على الأقل")}
        </span>
      </div>
    </Link>
  );
}
