"use client";
import { Ban, ChevronRight, Flag, MessageCircle, Send, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ChatTab, NawaClient, Person, Snapshot } from "@/lib/nawa/client";
import { gameMeta } from "@/lib/nawa/games";
import { t } from "@/lib/nawa/i18n";
import { isNative } from "@/lib/nawa/native";
import Avatar from "./Avatar";

interface Line {
  id: number;
  mine: boolean;
  name: string;
  av?: string;
  /** حساب المرسل، لمراسلته أو التبليغ عنه */
  acc?: string;
  text: string;
}

/** زر الشات في أعلى كل صفحة: شات الغرفة، والشات العام، ومراسلة لاعب بعينه */
export default function Chat({ c, s }: { c: NawaClient; s: Snapshot }) {
  const unread = s.dms.reduce((n, x) => n + x.unread, 0) + c.roomUnread();
  return (
    <>
      <button
        className="relative grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-xl bg-gold text-coal hover:brightness-105"
        aria-label={unread ? t("الشات، {0} رسائل جديدة", unread) : t("الشات")}
        aria-expanded={!!s.chat}
        onClick={() => c.openChat(s.chat ? null : undefined)}
      >
        <MessageCircle className="h-5 w-5" aria-hidden />
        {unread > 0 && <span className="absolute -end-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-700 px-1 text-xs font-bold text-white">{unread}</span>}
      </button>
      {s.chat && <Panel c={c} s={s} tab={s.chat} />}
    </>
  );
}

/** الجزء الظاهر من الشاشة فوق لوحة المفاتيح (سفاري لا يغيّر vh عند فتحها) */
function useVisible() {
  const [box, set] = useState<{ top: number; height: number } | null>(null);
  useEffect(() => {
    const v = window.visualViewport;
    const f = () => set({ top: (v?.offsetTop ?? 0) + 8, height: Math.min(680, (v?.height ?? innerHeight) - 16) });
    f();
    v?.addEventListener("resize", f);
    v?.addEventListener("scroll", f);
    return () => {
      v?.removeEventListener("resize", f);
      v?.removeEventListener("scroll", f);
    };
  }, []);
  return box;
}

function Panel({ c, s, tab }: { c: NawaClient; s: Snapshot; tab: ChatTab }) {
  const box = useVisible();
  const room = s.room && s.room.kind !== "bot" ? s.room : null;
  const hidden = new Set(s.blocked.map((x) => x.id));
  const close = () => c.openChat(null);
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === "Escape" && c.openChat(null);
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [c]);
  if (!box) return null;

  const dm = s.dms.reduce((n, x) => n + x.unread, 0);
  const tabs: { id: ChatTab; name: string; n: number }[] = [
    ...(room ? [{ id: "room" as const, name: t("الغرفة"), n: c.roomUnread() }] : []),
    // المتاجر لا تقبل شاتاً مفتوحاً بين مجهولين
    ...(isNative() ? [] : [{ id: "all" as const, name: t("الجميع"), n: 0 }]),
    { id: "people", name: t("اللاعبون"), n: dm },
  ];
  const lines: Line[] =
    tab === "room"
      ? (room?.chat ?? []).filter((m) => !m.acc || !hidden.has(m.acc))
      : (tab === "all" ? s.all : (s.thread?.list ?? [])).filter((m) => tab !== "all" || !hidden.has(m.from)).map((m) => ({ id: m.id, mine: m.from === s.me?.id, name: m.name, av: m.av, acc: m.from, text: m.text }));
  const say = (text: string) => c.say(text);
  return (
    <div className="nw-chat fixed inset-x-2 z-40 flex flex-col overflow-hidden rounded-2xl bg-paper text-ink shadow-2xl shadow-black/60 sm:start-auto sm:end-4 sm:w-96" style={{ top: `calc(${box.top}px + env(safe-area-inset-top))`, height: `calc(${box.height}px - env(safe-area-inset-top) - env(safe-area-inset-bottom))` }} role="dialog" aria-label={t("الشات")}>
      {tab === "thread" ? (
        <ThreadHead c={c} s={s} close={close} />
      ) : (
        <div className="flex items-center gap-1 border-b border-line ps-2">
          {tabs.map((x) => (
            <button key={x.id} aria-pressed={x.id === tab} onClick={() => c.openChat(x.id)} className={`flex min-h-13 cursor-pointer items-center gap-1.5 border-b-3 px-3 font-bold ${x.id === tab ? "border-accent text-accent" : "border-transparent text-soft"}`}>
              {x.name}
              {x.n > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-rose-700 px-1 text-xs text-white">{x.n}</span>}
            </button>
          ))}
          <span className="flex-1" />
          <Close onClick={close} />
        </div>
      )}
      {tab === "people" ? <People c={c} s={s} hidden={hidden} /> : <Lines c={c} s={s} tab={tab} lines={lines} />}
      {tab !== "people" && (s.me || tab === "room" ? <Write phrases={tab === "thread" ? [] : s.phrases} say={say} /> : <NeedName c={c} />)}
    </div>
  );
}

function Close({ onClick }: { onClick: () => void }) {
  return (
    <button className="grid h-12 w-12 shrink-0 cursor-pointer place-items-center" aria-label={t("إغلاق الشات")} onClick={onClick}>
      <X className="h-5 w-5" aria-hidden />
    </button>
  );
}

function ThreadHead({ c, s, close }: { c: NawaClient; s: Snapshot; close: () => void }) {
  const [sure, setSure] = useState(false);
  const x = s.thread;
  const off = !!x && s.blocked.some((b) => b.id === x.id);
  return (
    <div className="border-b border-line">
      <div className="flex min-h-13 items-center gap-2">
        <button className="grid h-12 w-12 shrink-0 cursor-pointer place-items-center" aria-label={t("كل اللاعبين")} onClick={() => c.openChat("people")}>
          <ChevronRight className="h-6 w-6 ltr:-scale-x-100" aria-hidden />
        </button>
        {x && (
          <>
            <Avatar av={x.av} className="h-9 w-9" />
            <h2 className="min-w-0 flex-1 truncate text-lg font-bold">{x.name}</h2>
            <button className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-2 text-sm font-bold text-soft hover:text-bad" onClick={() => (off ? c.send({ t: "block", id: x.id, on: false }) : setSure(!sure))}>
              <Ban className="h-4 w-4" aria-hidden /> {off ? t("إلغاء الحظر") : t("حظر")}
            </button>
          </>
        )}
        {!x && <span className="flex-1" />}
        <Close onClick={close} />
      </div>
      {sure && x && !off && (
        <div className="flex items-center gap-2 bg-bad/10 px-3 py-2">
          <p className="flex-1 text-sm font-bold">{t("ما يقدر يراسلك ولا تشوف رسائله.")}</p>
          <button
            className="nw-btn nw-line px-3 text-base text-bad"
            onClick={() => {
              c.send({ t: "block", id: x.id, on: true });
              setSure(false);
              c.openChat("people");
            }}
          >
            {t("احظر {0}", x.name)}
          </button>
        </div>
      )}
    </div>
  );
}

function Lines({ c, s, tab, lines }: { c: NawaClient; s: Snapshot; tab: ChatTab; lines: Line[] }) {
  const list = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState<number | null>(null);
  const last = lines[lines.length - 1]?.id;
  useEffect(() => {
    list.current?.scrollTo({ top: 1e6 });
    if (tab === "room") c.roomSeen();
  }, [last, tab, c]);
  return (
    <div ref={list} className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-3">
      {!lines.length && <p className="py-8 text-center text-soft">{tab === "thread" ? t("اكتب أول رسالة") : t("سلّم على اللاعبين")}</p>}
      {lines.map((m) =>
        m.mine ? (
          <p key={m.id} dir="auto" className="ms-auto w-fit max-w-[85%] rounded-xl bg-pick px-3 py-1.5 leading-relaxed break-words text-white">
            {t(m.text)}
          </p>
        ) : (
          <div key={m.id} className="w-fit max-w-[88%]">
            <button className="block w-full cursor-pointer rounded-xl bg-line px-3 py-1.5 text-start leading-relaxed break-words" aria-expanded={pick === m.id} onClick={() => setPick(pick === m.id ? null : m.id)}>
              {tab !== "thread" && (
                <span className="flex items-center gap-1.5 text-sm font-bold">
                  {m.av && <Avatar av={m.av} className="h-5 w-5" />} {m.name}
                </span>
              )}
              <span dir="auto" className="block">
                {t(m.text)}
              </span>
            </button>
            {pick === m.id && m.acc && s.me && (
              <div className="mt-1 flex gap-2 text-sm font-bold">
                {tab !== "thread" && (
                  <button className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-2 text-accent" onClick={() => c.openThread(m.acc!)}>
                    <MessageCircle className="h-4 w-4" aria-hidden /> {t("راسله وحده")}
                  </button>
                )}
                <button
                  className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-2 text-bad"
                  onClick={() => {
                    c.send({ t: "flag", id: m.id, room: tab === "room" });
                    setPick(null);
                  }}
                >
                  <Flag className="h-4 w-4" aria-hidden /> {t("بلّغ عن الرسالة")}
                </button>
              </div>
            )}
          </div>
        ),
      )}
    </div>
  );
}

function People({ c, s, hidden }: { c: NawaClient; s: Snapshot; hidden: Set<string> }) {
  const seats = s.room?.seats ?? [];
  const mates: Person[] = seats.filter((x) => x.acc && x.acc !== s.me?.id && !hidden.has(x.acc)).map((x) => ({ id: x.acc!, name: x.name, av: x.av }));
  const skip = new Set([...mates.map((x) => x.id), s.me?.id, ...hidden]);
  const talks = s.dms.filter((x) => !skip.has(x.id));
  talks.forEach((x) => skip.add(x.id));
  const online = s.people.filter((x) => !skip.has(x.id));
  const row = (x: Person, sub?: string, unread = 0, on = true) => (
    <li key={x.id}>
      <button className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl px-2 text-start hover:bg-line" onClick={() => c.openThread(x.id)}>
        <span className="relative">
          <Avatar av={x.av} className="h-10 w-10" />
          {on && <span className="absolute -end-0.5 bottom-0 h-3 w-3 rounded-full bg-emerald-600 ring-2 ring-paper" />}
        </span>
        <span className="min-w-0 flex-1">
          <b className="block truncate">{x.name}</b>
          {sub && <span className="block truncate text-sm text-soft">{sub}</span>}
        </span>
        {unread > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-rose-700 px-1 text-sm font-bold text-white">{unread}</span>}
      </button>
    </li>
  );
  const of = (id: string) => s.dms.find((x) => x.id === id);
  if (!s.me)
    return (
      <div className="flex-1">
        <NeedName c={c} />
      </div>
    );
  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3">
      {mates.length > 0 && (
        <section>
          <h3 className="mb-1 font-bold text-soft">{t("معك في الغرفة")}</h3>
          <ul>{mates.map((x) => row(x, of(x.id)?.text, of(x.id)?.unread))}</ul>
        </section>
      )}
      {talks.length > 0 && (
        <section>
          <h3 className="mb-1 font-bold text-soft">{t("محادثاتك")}</h3>
          <ul>{talks.map((x) => row(x, x.text, x.unread, x.on))}</ul>
        </section>
      )}
      <section>
        <h3 className="mb-1 font-bold text-soft">{t("متصلون الآن")}</h3>
        {online.length ? <ul>{online.map((x) => row(x, x.game && t("يلعب {0}", t(gameMeta(x.game)!.name))))}</ul> : <p className="py-3 text-soft">{t("ما فيه لاعبون غيرك متصلون الآن.")}</p>}
      </section>
      {s.blocked.length > 0 && (
        <section>
          <h3 className="mb-1 font-bold text-soft">{t("محظورون")}</h3>
          <ul>
            {s.blocked.map((x) => (
              <li key={x.id} className="flex min-h-13 items-center gap-3 px-2">
                <span className="min-w-0 flex-1 truncate">{x.name}</span>
                <button className="min-h-11 cursor-pointer px-2 font-bold text-accent" onClick={() => c.send({ t: "block", id: x.id, on: false })}>
                  {t("إلغاء الحظر")}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Write({ phrases, say }: { phrases: string[]; say: (t: string) => void }) {
  const [text, setText] = useState("");
  return (
    <div className="border-t border-line">
      {phrases.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto px-2 pt-2">
          {phrases.map((p) => (
            <button key={p} className="min-h-11 shrink-0 cursor-pointer rounded-xl border-2 border-line bg-field px-3 hover:border-accent" onClick={() => say(p)}>
              {t(p)}
            </button>
          ))}
        </div>
      )}
      <form
        className="flex gap-2 p-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          say(text);
          setText("");
        }}
      >
        <input className="nw-input min-h-11 text-base" aria-label={t("رسالة")} placeholder={t("اكتب رسالة")} maxLength={200} autoComplete="off" enterKeyHint="send" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="grid h-12 w-12 shrink-0 cursor-pointer place-items-center rounded-xl bg-pick text-white" aria-label={t("إرسال")}>
          <Send className="h-5 w-5 rtl:-scale-x-100" aria-hidden />
        </button>
      </form>
    </div>
  );
}

function NeedName({ c }: { c: NawaClient }) {
  const [name, setName] = useState("");
  return (
    <form
      className="space-y-2 border-t border-line p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) c.setName(name);
      }}
    >
      <label htmlFor="chat-name" className="block font-bold">
        {t("اكتب اسمك حتى تتحدث مع اللاعبين")}
      </label>
      <div className="flex gap-2">
        <input id="chat-name" className="nw-input min-h-11 text-base" maxLength={16} autoComplete="nickname" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="nw-btn nw-gold shrink-0">{t("ابدأ")}</button>
      </div>
      <p className="text-sm text-soft">
        {t("باستخدام الشات توافق على شروطه: لا إساءة ولا محتوى غير لائق.")}{" "}
        <Link href="/privacy" className="font-bold text-accent underline underline-offset-4">
          {t("الخصوصية والشروط")}
        </Link>
      </p>
    </form>
  );
}
