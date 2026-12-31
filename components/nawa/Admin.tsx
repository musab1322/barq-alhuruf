"use client";
import { Bug, Lightbulb, Loader2, LogOut, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, session } from "@/lib/nawa/account";
import { type NawaClient, useNawa } from "@/lib/nawa/client";
import { pointsText } from "@/lib/nawa/games";
import Avatar from "./Avatar";
import Shell from "./Shell";

/** لوحة صاحب الموقع، بالعربي فقط */
type Status = "new" | "doing" | "done";
interface Report {
  id: number;
  name: string;
  type: "bug" | "idea";
  text: string;
  page: string;
  agent: string;
  status: Status;
  reply: string;
  at: number;
  files: { id: string; mime: string; size: number }[];
}
interface Player {
  id: string;
  name: string;
  avatar: string;
  seen: number;
  muted: number;
  pts: number;
}
const TABS: { id: Status | "all"; name: string }[] = [
  { id: "new", name: "جديد" },
  { id: "doing", name: "قيد العمل" },
  { id: "done", name: "تم الحل" },
  { id: "all", name: "الكل" },
];
const when = (at: number) => new Date(at).toLocaleString("ar-SA-u-ca-gregory-nu-latn", { timeZone: "Asia/Riyadh", dateStyle: "medium", timeStyle: "short" });
const device = (a: string) => (/iPhone|iPad/.test(a) ? "آيفون أو آيباد" : /Android/.test(a) ? "أندرويد" : /Macintosh/.test(a) ? "ماك" : /Windows/.test(a) ? "ويندوز" : "جهاز آخر");

export default function Admin() {
  const { c, s } = useNawa();
  const [ok, setOk] = useState<boolean | null>(null);
  const [view, setView] = useState<"reports" | "players">("reports");
  useEffect(() => {
    session().then((x) => setOk(x.admin));
  }, []);
  return (
    <Shell s={s}>
      <div dir="rtl" lang="ar">
        <div className="flex items-center justify-between gap-3 pt-2 pb-5">
          <h1 className="font-display text-5xl leading-tight">لوحة الإدارة</h1>
          {ok && (
            <button
              className="nw-btn nw-dark px-3 text-base"
              onClick={async () => {
                await api("POST", "admin/logout").catch(() => {});
                c?.setAdmin(false);
                setOk(false);
              }}
            >
              <LogOut className="h-5 w-5" aria-hidden /> خروج
            </button>
          )}
        </div>
        {!c || ok === null ? (
          <Loader2 className="mx-auto my-20 h-8 w-8 animate-spin" aria-label="جاري التحميل" />
        ) : !ok ? (
          <Login
            done={() => {
              c.setAdmin(true);
              setOk(true);
            }}
          />
        ) : (
          <>
            <div className="mb-4 grid grid-cols-2 gap-2" role="group" aria-label="القسم">
              {(["reports", "players"] as const).map((v) => (
                <button key={v} aria-pressed={view === v} onClick={() => setView(v)} className={`min-h-12 cursor-pointer rounded-xl text-lg font-bold ${view === v ? "bg-pick text-white" : "bg-raise hover:bg-raise2"}`}>
                  {v === "reports" ? "المشاكل والمقترحات" : "اللاعبون"}
                </button>
              ))}
            </div>
            {view === "reports" ? <Reports c={c} out={() => setOk(false)} /> : <Players c={c} />}
          </>
        )}
      </div>
    </Shell>
  );
}

function Login({ done }: { done: () => void }) {
  const [key, setKey] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="nw-panel space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr("");
        try {
          await api("POST", "admin/login", { key });
          done();
        } catch (x) {
          setErr((x as Error).message);
          setBusy(false);
        }
      }}
    >
      <input type="text" name="username" autoComplete="username" value="nawa-admin" readOnly hidden />
      <label htmlFor="key" className="block font-bold">
        كلمة مرور الإدارة
      </label>
      <input id="key" type="password" autoComplete="current-password" className="nw-input" dir="ltr" value={key} aria-describedby="key-err" onChange={(e) => setKey(e.target.value)} />
      <p id="key-err" role="alert" className={err ? "font-bold text-bad" : "sr-only"}>
        {err}
      </p>
      <button className="nw-btn nw-gold w-full" disabled={busy || !key}>
        دخول
      </button>
    </form>
  );
}

function Reports({ c, out }: { c: NawaClient; out: () => void }) {
  const [tab, setTab] = useState<Status | "all">("new");
  const [list, setList] = useState<Report[] | null>(null);
  const [counts, setCounts] = useState<Partial<Record<Status, number>>>({});
  const load = useCallback(async () => {
    try {
      const d = await api<{ list: Report[]; counts: Partial<Record<Status, number>> }>("GET", `admin/reports?status=${tab}`);
      setList(d.list);
      setCounts(d.counts);
      c.setAdmin(true, d.counts.new || 0);
    } catch (e) {
      if ((e as ApiError).status === 401) return out();
      setList((l) => l ?? []);
      c.toast((e as Error).message, "error");
    }
  }, [tab, c]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setList(null);
    load();
  }, [load]);
  const total = (counts.new || 0) + (counts.doing || 0) + (counts.done || 0);
  return (
    <>
      <div className="mb-4 flex gap-1.5">
        {TABS.map((x) => (
          <button key={x.id} aria-pressed={tab === x.id} onClick={() => setTab(x.id)} className={`min-h-12 flex-1 cursor-pointer rounded-xl px-1 font-bold ${tab === x.id ? "bg-gold text-coal" : "bg-raise hover:bg-raise2"}`}>
            {x.name} {x.id === "all" ? total : counts[x.id] || 0}
          </button>
        ))}
        <button className="grid h-12 w-12 shrink-0 cursor-pointer place-items-center rounded-xl bg-raise hover:bg-raise2" aria-label="تحديث" onClick={load}>
          <RefreshCw className="h-5 w-5" aria-hidden />
        </button>
      </div>
      {!list ? (
        <Loader2 className="mx-auto my-16 h-8 w-8 animate-spin" aria-label="جاري التحميل" />
      ) : !list.length ? (
        <p className="nw-panel py-16 text-center text-lg text-soft">لا يوجد شيء هنا</p>
      ) : (
        <ul className="space-y-4">
          {list.map((r) => (
            <Card key={r.id} r={r} c={c} reload={load} />
          ))}
        </ul>
      )}
    </>
  );
}

function Card({ r, c, reload }: { r: Report; c: NawaClient; reload: () => void }) {
  const [reply, setReply] = useState(r.reply);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const run = async (f: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await f();
      c.toast(done, "success");
      reload();
    } catch (e) {
      c.toast((e as Error).message, "error");
    }
    setBusy(false);
  };
  const save = (status: Status) => run(() => api("PATCH", `admin/reports/${r.id}`, { status, reply }), "تم الحفظ");
  const about = r.page.startsWith("chat:") ? r.page.slice(5) : "";
  const Icon = r.type === "bug" ? Bug : Lightbulb;
  return (
    <li className="nw-panel space-y-4">
      <div>
        <div className="flex items-center gap-2 text-lg font-bold">
          <Icon className="h-5 w-5 text-accent" aria-hidden /> {about ? "رسالة شات، البلاغ" : r.type === "bug" ? "مشكلة" : "اقتراح"} من {r.name}
          <span className="ms-auto text-sm font-medium text-soft">رقم {r.id}</span>
        </div>
        <p className="text-sm text-soft">
          {when(r.at)}
          {!about && ` · ${device(r.agent)}`}
          {r.page && !about && (
            <>
              {" · من صفحة "}
              <bdi dir="ltr">{r.page}</bdi>
            </>
          )}
        </p>
      </div>
      <p dir="auto" className="text-lg leading-relaxed break-words whitespace-pre-wrap">
        {r.text}
      </p>
      {r.files.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {r.files.map((f) =>
            f.mime.startsWith("video") ? (
              <video key={f.id} src={`/n/admin/media/${f.id}`} controls playsInline preload="metadata" className="max-h-96 w-full rounded-xl bg-black" />
            ) : (
              <a key={f.id} href={`/n/admin/media/${f.id}`} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/n/admin/media/${f.id}`} alt="صورة مرفقة، اضغط لفتحها كاملة" loading="lazy" className="max-h-96 w-full rounded-xl bg-line object-contain" />
              </a>
            ),
          )}
        </div>
      )}
      <div>
        <label htmlFor={`rep-${r.id}`} className="mb-1.5 block font-bold">
          ردك على المرسل
        </label>
        <textarea id={`rep-${r.id}`} className="nw-input min-h-20" maxLength={1000} value={reply} onChange={(e) => setReply(e.target.value)} />
      </div>
      <div className="flex flex-wrap gap-2">
        {about && (
          <button className="nw-btn nw-line w-full text-bad" disabled={busy} onClick={() => run(() => api("POST", `admin/players/${about}`, { mute: true }), "تم منعه من الشات")}>
            امنع صاحب الرسالة من الشات
          </button>
        )}
        {r.status !== "done" && (
          <button className="nw-btn nw-gold flex-1" disabled={busy} onClick={() => save("done")}>
            تم الحل
          </button>
        )}
        {r.status !== "doing" && (
          <button className="nw-btn nw-line flex-1" disabled={busy} onClick={() => save("doing")}>
            {r.status === "done" ? "أعد فتحه" : "أعمل عليه"}
          </button>
        )}
        {reply !== r.reply && (
          <button className="nw-btn nw-line flex-1" disabled={busy} onClick={() => save(r.status)}>
            احفظ الرد
          </button>
        )}
        <button className="nw-btn text-bad hover:bg-bad/10" disabled={busy} onClick={() => (sure ? run(() => api("DELETE", `admin/reports/${r.id}`), "تم الحذف") : setSure(true))}>
          <Trash2 className="h-5 w-5" aria-hidden /> {sure ? "تأكيد الحذف النهائي" : "حذف"}
        </button>
      </div>
    </li>
  );
}

function Players({ c }: { c: NawaClient }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<Player[] | null>(null);
  const load = useCallback(
    () =>
      api<{ list: Player[] }>("GET", `admin/players?q=${encodeURIComponent(q)}`).then(
        (d) => setList(d.list),
        (e) => c.toast(e.message, "error"),
      ),
    [q, c],
  );
  useEffect(() => {
    const x = setTimeout(load, 250);
    return () => clearTimeout(x);
  }, [load]);
  const reset = (id: string, what: "name" | "avatar") => edit(id, { reset: what });
  const edit = (id: string, body: object) =>
    api("POST", `admin/players/${id}`, body).then(
      () => {
        c.toast("تم", "success");
        load();
      },
      (e) => c.toast(e.message, "error"),
    );
  return (
    <div className="nw-panel">
      <label htmlFor="find" className="mb-1.5 block font-bold">
        ابحث باسم اللاعب
      </label>
      <input id="find" className="nw-input" value={q} maxLength={16} onChange={(e) => setQ(e.target.value)} />
      <p className="my-3 text-soft">إذا رأيت اسماً أو صورة غير لائقة فامسحها من هنا. أصحاب الصور المرفوعة يظهرون أولاً.</p>
      {!list ? (
        <Loader2 className="mx-auto my-10 h-8 w-8 animate-spin" aria-label="جاري التحميل" />
      ) : (
        <ul className="divide-y divide-line">
          {list.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
              <Avatar av={p.avatar} className="h-14 w-14" />
              <span className="min-w-0 flex-1">
                <b className="block truncate">{p.name}</b>
                <span className="block text-sm text-soft">
                  {pointsText(p.pts)} · {when(p.seen)}
                </span>
              </span>
              <span className="flex flex-wrap gap-2">
                {p.avatar.startsWith("u:") && (
                  <button className="nw-btn nw-line px-3 text-base" onClick={() => reset(p.id, "avatar")}>
                    امسح الصورة
                  </button>
                )}
                <button className="nw-btn nw-line px-3 text-base" onClick={() => reset(p.id, "name")}>
                  امسح الاسم
                </button>
                <button className={`nw-btn nw-line px-3 text-base ${p.muted ? "" : "text-bad"}`} onClick={() => edit(p.id, { mute: !p.muted })}>
                  {p.muted ? "اسمح له بالشات" : "امنعه من الشات"}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
