"use client";
import Link from "next/link";
import { Inbox, MessageSquareWarning, Trophy, Volume2, VolumeX } from "lucide-react";
import { useEffect, useState } from "react";
import { t } from "@/lib/nawa/i18n";
import type { Snapshot } from "@/lib/nawa/client";
import { isMuted, setMuted, sounds } from "@/lib/sound";
import { Mark } from "./Art";
import Avatar from "./Avatar";

export function MuteButton() {
  const [m, set] = useState(false);
  useEffect(() => set(isMuted()), []);
  return (
    <button
      className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-xl bg-on/10 hover:bg-on/20"
      aria-label={m ? t("تشغيل الصوت") : t("كتم الصوت")}
      aria-pressed={m}
      onClick={() => {
        setMuted(!m);
        set(!m);
        if (m) sounds.place();
      }}
    >
      {m ? <VolumeX className="h-5 w-5" aria-hidden /> : <Volume2 className="h-5 w-5" aria-hidden />}
    </button>
  );
}

/** table: طاولة اللعب، خضراء في المظهرين وبدون روابط جانبية */
export default function Shell({ s, children, wide, slim: table }: { s: Snapshot; children: React.ReactNode; wide?: boolean; slim?: boolean }) {
  return (
    <div className={`nw flex min-h-dvh flex-col bg-ground text-on ${table ? "nw-table" : ""}`}>
      <header className={`mx-auto flex w-full items-center gap-2 px-4 ${table ? "py-2" : "py-4"} ${wide ? "max-w-6xl" : "max-w-3xl"}`}>
        <Link href="/" className="flex items-center gap-2 rounded-xl" aria-label={t("ألعاب نوى، الصفحة الرئيسية")}>
          <Mark />
          <span className="font-display text-2xl leading-none whitespace-nowrap">{t("ألعاب نوى")}</span>
        </Link>
        <span className="flex-1" />
        {s.lobby && s.lobby.online > 1 && !table && (
          <span className="me-2 hidden items-center gap-2 text-sm text-on/85 sm:flex">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> {t("{0} متصل", s.lobby.online)}
          </span>
        )}
        {!table && (
          <>
            {s.admin && (
              <Link href="/admin" className="relative grid h-11 w-11 place-items-center rounded-xl bg-on/10 hover:bg-on/20" aria-label={t("البلاغات الجديدة: {0}", s.adminNew)}>
                <Inbox className="h-5 w-5" aria-hidden />
                {s.adminNew > 0 && <span className="absolute -end-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-700 px-1 text-xs font-bold text-white">{s.adminNew}</span>}
              </Link>
            )}
            <Link href="/top" className="flex h-11 min-w-11 items-center justify-center gap-2 rounded-xl bg-on/10 px-3 font-bold hover:bg-on/20" aria-label={t("المتصدرون")}>
              <Trophy className="h-5 w-5" aria-hidden /> <span className="max-sm:hidden">{t("المتصدرون")}</span>
            </Link>
          </>
        )}
        <MuteButton />
        {!table && (
          <Link href="/settings" className="grid h-11 w-11 place-items-center rounded-full" aria-label={t("حسابي والإعدادات")}>
            <Avatar av={s.me?.avatar} className="h-10 w-10" />
          </Link>
        )}
      </header>
      {s.status === "offline" && <div className="bg-amber-300 px-4 py-2 text-center font-bold text-coal">{t("انقطع الاتصال، نحاول الرجوع…")}</div>}
      <main className={`mx-auto w-full flex-1 px-4 ${wide ? "max-w-6xl" : "max-w-3xl"}`}>{children}</main>
      {!table && (
        <footer className="mt-12 px-4 pb-6 text-center text-sm text-on/80">
          <Link
            href="/feedback"
            onClick={() => {
              try {
                sessionStorage.setItem("nawa_from", location.pathname);
              } catch {}
            }}
            className="mb-2 inline-flex min-h-11 items-center gap-2 text-base font-bold text-on underline underline-offset-4"
          >
            <MessageSquareWarning className="h-5 w-5" aria-hidden /> {t("عندك مشكلة أو اقتراح؟ أرسله لنا")}
          </Link>
          <p>
            {t("برمجة وتصميم الأستاذ")} <span className="font-bold text-on">{t("مصعب عبدالعالي العبدالعالي")}</span>
          </p>
          <p>{t("جميع الحقوق محفوظة © 2026")}</p>
        </footer>
      )}
      <div className="pointer-events-none fixed inset-x-0 top-16 z-50 flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
        {s.toasts.map((x) => (
          <div
            key={x.id}
            className={`animate-[slideup_.2s_ease-out] rounded-xl px-5 py-2.5 text-center font-bold shadow-lg shadow-black/30 ${
              x.kind === "error" ? "bg-rose-700 text-white" : x.kind === "success" ? "bg-emerald-700 text-white" : "bg-paper text-ink ring-1 ring-line"
            }`}
          >
            {x.text}
          </div>
        ))}
      </div>
    </div>
  );
}
