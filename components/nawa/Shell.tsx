"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Inbox, MessageSquareWarning, Trophy, Volume2, VolumeX } from "lucide-react";
import { useEffect, useState } from "react";
import { t } from "@/lib/nawa/i18n";
import { type Snapshot, useNawa } from "@/lib/nawa/client";
import { setBars } from "@/lib/nawa/native";
import { useTheme } from "@/lib/nawa/prefs";
import { isMuted, setMuted, sounds } from "@/lib/sound";
import { Mark } from "./Art";
import Avatar from "./Avatar";
import Chat from "./Chat";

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

/** table: طاولة اللعب، خضراء في المظهرين وبدون روابط جانبية. onBack: سؤال قبل ترك اللعبة بدل الرجوع مباشرة */
export default function Shell({ s, children, wide, slim: table, onBack }: { s: Snapshot; children: React.ReactNode; wide?: boolean; slim?: boolean; onBack?: () => void }) {
  const home = usePathname() === "/";
  const theme = useTheme();
  useEffect(() => setBars(!!table || document.documentElement.dataset.theme === "dark"), [table, theme]);
  const { c, s: live } = useNawa();
  const back = "flex h-11 shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-on/10 ps-2 pe-3.5 font-bold whitespace-nowrap hover:bg-on/20";
  const backIn = (
    <>
      <ChevronRight className="h-6 w-6 ltr:-scale-x-100" aria-hidden /> {t("قائمة الألعاب")}
    </>
  );
  return (
    <div className={`nw flex min-h-dvh flex-col bg-ground text-on ${table ? "nw-table" : ""}`}>
      <header className={`mx-auto flex w-full items-center gap-1.5 px-4 sm:gap-2 ${table ? "py-2" : "py-4"} ${wide ? "max-w-6xl" : "max-w-3xl"}`}>
        {!home &&
          (onBack ? (
            <button data-back className={back} onClick={onBack}>
              {backIn}
            </button>
          ) : (
            <Link data-back href="/" className={back}>
              {backIn}
            </Link>
          ))}
        <Link href="/" className={`flex items-center gap-2 rounded-xl ${home ? "" : "max-sm:hidden"}`} aria-label={t("ألعاب نوى، الصفحة الرئيسية")}>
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
        {c && <Chat c={c} s={live} />}
        <span className={home || table ? "" : "max-sm:hidden"}>
          <MuteButton />
        </span>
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
          <Link href="/privacy" className="mb-2 flex min-h-11 items-center justify-center underline underline-offset-4">
            {t("الخصوصية والشروط")}
          </Link>
          <p>
            {t("برمجة وتصميم الأستاذ")} <span className="font-bold text-on">{t("مصعب عبدالعالي العبدالعالي")}</span>
          </p>
          <p>{t("جميع الحقوق محفوظة © 2026")}</p>
        </footer>
      )}
      <div className="pointer-events-none fixed inset-x-0 top-[calc(4rem+env(safe-area-inset-top))] z-50 flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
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
