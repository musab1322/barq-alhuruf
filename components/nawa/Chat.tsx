"use client";
import { MessageCircle, Send, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { NawaClient } from "@/lib/nawa/client";
import type { Room } from "@/lib/nawa/types";
import { sounds } from "@/lib/sound";
import { t } from "@/lib/nawa/i18n";

/** شات الغرفة. مع المجهولين عبارات جاهزة فقط */
export default function Chat({ c, room }: { c: NawaClient; room: Room }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const last = room.chat[room.chat.length - 1];
  const [seen, setSeen] = useState(last?.id ?? 0);
  const heard = useRef(last?.id ?? 0);
  const list = useRef<HTMLDivElement>(null);
  const phrases = c.snap.phrases;

  useEffect(() => {
    if (!last || last.id <= heard.current) return;
    heard.current = last.id;
    if (last.seat !== room.you) {
      sounds.chat();
      if (!open) c.toast(`${last.name}: ${t(last.text)}`);
    }
  }, [last?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    if (last) setSeen(last.id);
    list.current?.scrollTo({ top: 1e6 });
  }, [open, last?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (room.kind === "bot") return null;
  const unread = room.chat.filter((m) => m.id > seen && m.seat !== room.you).length;
  const say = (t: string) => {
    if (t.trim()) c.send({ t: "chat", text: t });
    setText("");
  };
  return (
    <>
      <button
        className="fixed bottom-4 end-4 z-30 grid h-13 w-13 cursor-pointer place-items-center rounded-full bg-gold text-coal shadow-lg shadow-black/40"
        aria-label={unread ? t("الشات، {0} رسائل جديدة", unread) : t("الشات")}
        onClick={() => setOpen(!open)}
      >
        <MessageCircle className="h-6 w-6" aria-hidden />
        {unread > 0 && <span className="absolute -end-1 -top-1 grid h-6 min-w-6 place-items-center rounded-full bg-rose-700 px-1 text-sm font-bold text-white">{unread}</span>}
      </button>
      {open && (
        <div className="fixed inset-x-3 bottom-20 z-40 flex max-h-[60dvh] flex-col overflow-hidden rounded-2xl bg-paper text-ink shadow-2xl shadow-black/50 sm:start-auto sm:end-4 sm:w-88" role="dialog" aria-label={t("شات الغرفة")}>
          <div className="flex items-center justify-between border-b border-line ps-4">
            <h2 className="font-bold">{t("شات الغرفة")}</h2>
            <button className="grid h-12 w-12 cursor-pointer place-items-center" aria-label={t("إغلاق الشات")} onClick={() => setOpen(false)}>
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
          <div ref={list} className="min-h-24 flex-1 space-y-2 overflow-y-auto p-3">
            {!room.chat.length && <p className="py-4 text-center text-soft">{t("سلّم على اللاعبين")}</p>}
            {room.chat.map((m) => (
              <p key={m.id} className={`w-fit max-w-[85%] rounded-xl px-3 py-1.5 leading-relaxed ${m.seat === room.you ? "ms-auto bg-pick text-white" : "bg-line"}`}>
                {m.seat !== room.you && <b className="block text-sm">{m.name}</b>}
                {t(m.text)}
              </p>
            ))}
          </div>
          <div className="flex gap-1.5 overflow-x-auto border-t border-line p-2">
            {phrases.map((p) => (
              <button key={p} className="min-h-11 shrink-0 cursor-pointer rounded-xl border-2 border-line bg-field px-3 hover:border-accent" onClick={() => say(p)}>
                {t(p)}
              </button>
            ))}
          </div>
          {room.kind === "private" && (
            <form
              className="flex gap-2 p-2 pt-0"
              onSubmit={(e) => {
                e.preventDefault();
                say(text);
              }}
            >
              <input className="nw-input min-h-11 text-base" aria-label={t("رسالة")} placeholder={t("اكتب رسالة")} maxLength={120} value={text} onChange={(e) => setText(e.target.value)} />
              <button className="grid h-12 w-12 shrink-0 cursor-pointer place-items-center rounded-xl bg-pick text-white" aria-label={t("إرسال")}>
                <Send className="h-5 w-5 rtl:-scale-x-100" aria-hidden />
              </button>
            </form>
          )}
        </div>
      )}
    </>
  );
}
