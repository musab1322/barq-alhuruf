"use client";
import Link from "next/link";
import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useState } from "react";
import type { Snapshot } from "@/lib/nawa/client";
import { isMuted, setMuted, sounds } from "@/lib/sound";
import { Mark } from "./Art";

export function MuteButton() {
  const [m, set] = useState(false);
  useEffect(() => set(isMuted()), []);
  return (
    <button
      className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-xl bg-white/10 hover:bg-white/20"
      aria-label={m ? "تشغيل الصوت" : "كتم الصوت"}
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

export default function Shell({ s, children, wide, slim }: { s: Snapshot; children: React.ReactNode; wide?: boolean; slim?: boolean }) {
  return (
    <div className="nw flex min-h-dvh flex-col bg-felt-900 text-white">
      <header className={`mx-auto flex w-full items-center gap-3 px-4 ${slim ? "py-2" : "py-4"} ${wide ? "max-w-6xl" : "max-w-3xl"}`}>
        <Link href="/" className="flex items-center gap-2 rounded-xl" aria-label="ألعاب نوى، الصفحة الرئيسية">
          <Mark />
          <span className="font-display text-2xl leading-none">ألعاب نوى</span>
        </Link>
        <span className="flex-1" />
        {s.lobby && s.lobby.online > 1 && !slim && (
          <span className="flex items-center gap-2 text-sm text-white/85">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> {s.lobby.online} متصل
          </span>
        )}
        <MuteButton />
      </header>
      {s.status === "offline" && <div className="bg-amber-300 px-4 py-2 text-center font-bold text-ink">انقطع الاتصال، نحاول الرجوع…</div>}
      <main className={`mx-auto w-full flex-1 px-4 ${wide ? "max-w-6xl" : "max-w-3xl"}`}>{children}</main>
      {!slim && (
        <footer className="mt-12 px-4 pb-6 text-center text-sm text-white/75">
          برمجة وتصميم الأستاذ <span className="font-bold text-white">مصعب العبدالعالي</span> · جميع الحقوق محفوظة © 2026
        </footer>
      )}
      <div className="pointer-events-none fixed inset-x-0 top-16 z-50 flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
        {s.toasts.map((t) => (
          <div
            key={t.id}
            className={`animate-[slideup_.2s_ease-out] rounded-xl px-5 py-2.5 text-center font-bold shadow-lg shadow-black/30 ${
              t.kind === "error" ? "bg-rose-700 text-white" : t.kind === "success" ? "bg-emerald-700 text-white" : "bg-paper text-ink"
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
