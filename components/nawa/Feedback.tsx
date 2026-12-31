"use client";
import { CheckCircle2, ImagePlus, Loader2, Paperclip, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, session, shrink } from "@/lib/nawa/account";
import { useNawa } from "@/lib/nawa/client";
import { t } from "@/lib/nawa/i18n";
import { Choice } from "./GamePage";
import Shell from "./Shell";

const MB = 1024 * 1024;
const MAX = { image: 8 * MB, video: 80 * MB, files: 3 };
interface Mine {
  id: number;
  type: "bug" | "idea";
  text: string;
  status: "new" | "doing" | "done";
  reply: string;
  at: number;
  files: number;
}
interface Item {
  id: number;
  file: File;
  url: string;
  video: boolean;
}
const STATUS = { new: "وصلنا", doing: "نعمل عليه", done: "تم" };

/** يرفع الملف أجزاءً ويكمل من حيث وقف إذا انقطع الاتصال */
async function upload(report: number, it: Item, progress: (k: number) => void) {
  const body = it.video ? it.file : await shrink(it.file, 1920);
  const f = await api<{ id: string; chunk: number }>("POST", "reports/files", { report, kind: it.video ? "video" : "image", size: body.size });
  let at = 0;
  let fails = 0;
  while (at < body.size) {
    try {
      at = (await api<{ have: number }>("PUT", `reports/files/${f.id}?at=${at}`, body.slice(at, at + f.chunk))).have;
      fails = 0;
      progress(at / body.size);
    } catch (e) {
      const st = (e as ApiError).status;
      if ((st && st < 500 && st !== 409) || ++fails > 4) throw e;
      await new Promise((r) => setTimeout(r, 1000 * fails));
    }
  }
}

export default function Feedback() {
  const { c, s } = useNawa();
  const [type, setType] = useState<"bug" | "idea">("bug");
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [sent, setSent] = useState(false);
  const [mine, setMine] = useState<Mine[]>([]);
  const pick = useRef<HTMLInputElement>(null);
  /** بلاغ وصل نصه وتعثر مرفقه: المحاولة الثانية تكمل عليه بدل بلاغ جديد */
  const open = useRef<number | null>(null);

  const load = useCallback(() => {
    session()
      .then(() => api<{ list: Mine[] }>("GET", "reports"))
      .then((d) => setMine(d.list))
      .catch(() => {});
  }, []);
  useEffect(load, [load]);

  const add = (list: FileList | null) => {
    setErr("");
    const next = [...items];
    for (const file of list ?? []) {
      const video = file.type.startsWith("video/");
      if (!video && !file.type.startsWith("image/")) setErr(t("المرفقات صور أو فيديو فقط"));
      else if (next.length >= MAX.files) setErr(t("3 ملفات كحد أقصى"));
      else if (video && file.size > MAX.video) setErr(t("الفيديو أكبر من 80 ميجا، قصّره وحاول مرة ثانية"));
      else next.push({ id: Math.random(), file, url: URL.createObjectURL(file), video });
    }
    setItems(next);
  };
  const drop = (it: Item) => {
    URL.revokeObjectURL(it.url);
    setItems((l) => l.filter((x) => x !== it));
  };
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (text.trim().length < 3) return setErr(t("اكتب وصفاً قصيراً"));
    if (!s.name && !name.trim()) return setErr(t("اكتب اسمك"));
    setErr("");
    setBusy(0);
    try {
      let from = "";
      try {
        from = sessionStorage.getItem("nawa_from") || "";
      } catch {}
      open.current ??= (await api<{ id: number }>("POST", "reports", { type, text, name: s.name || name, page: from })).id;
      const todo = [...items];
      for (const [i, it] of todo.entries()) {
        await upload(open.current, it, (k) => setBusy((i + k) / todo.length));
        drop(it);
      }
      open.current = null;
      setText("");
      setSent(true);
    } catch (x) {
      setErr(open.current ? t("وصلنا النص، لكن تعذر رفع المرفق: {0}", (x as Error).message) : (x as Error).message);
    }
    setBusy(null);
    load();
  };
  return (
    <Shell s={s}>
      <h1 className="pt-2 font-display text-5xl leading-tight">{t("مشكلة أو اقتراح")}</h1>
      <p className="mt-1 mb-5 text-lg text-on/85">{t("اكتب لنا، وأرفق صورة أو فيديو إذا يوضّح أكثر. يظهر لك الرد هنا.")}</p>
      {sent ? (
        <div className="nw-panel grid place-items-center gap-3 py-12 text-center" role="status">
          <CheckCircle2 className="h-14 w-14 text-accent" aria-hidden />
          <h2 className="text-2xl font-black">{t("وصلتنا رسالتك، شكراً لك")}</h2>
          <button className="nw-btn nw-line" onClick={() => setSent(false)}>
            {t("أرسل رسالة ثانية")}
          </button>
        </div>
      ) : (
        <form className="nw-panel space-y-5" onSubmit={send}>
          <Choice
            label={t("النوع")}
            value={type}
            onChange={setType}
            options={[
              { id: "bug", name: t("مشكلة") },
              { id: "idea", name: t("اقتراح") },
            ]}
          />
          {c && s.status !== "connecting" && !s.name && (
            <div>
              <label htmlFor="fb-name" className="mb-1.5 block font-bold">
                {t("الاسم")}
              </label>
              <input id="fb-name" className="nw-input" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          )}
          <div>
            <label htmlFor="fb-text" className="mb-1.5 block font-bold">
              {type === "bug" ? t("وش اللي صار؟") : t("وش اقتراحك؟")}
            </label>
            <textarea id="fb-text" className="nw-input min-h-36 leading-relaxed" maxLength={2000} value={text} disabled={!!open.current} aria-describedby="fb-err" onChange={(e) => setText(e.target.value)} />
          </div>
          <div>
            <input
              ref={pick}
              type="file"
              accept="image/*,video/*"
              multiple
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => {
                add(e.target.files);
                e.target.value = "";
              }}
            />
            {items.length > 0 && (
              <ul className="mb-3 grid grid-cols-3 gap-2" aria-label={t("المرفقات")}>
                {items.map((it) => (
                  <li key={it.id} className="relative">
                    {it.video ? (
                      <video src={`${it.url}#t=0.1`} className="aspect-square w-full rounded-xl bg-black object-cover" muted playsInline preload="metadata" />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={it.url} alt="" className="aspect-square w-full rounded-xl bg-line object-cover" />
                    )}
                    <button type="button" disabled={busy !== null} className="absolute end-1 top-1 grid h-11 w-11 cursor-pointer place-items-center rounded-full bg-black/70 text-white" aria-label={t("حذف {0}", it.file.name)} onClick={() => drop(it)}>
                      <X className="h-5 w-5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {items.length < MAX.files && (
              <button type="button" className="nw-btn nw-line w-full" disabled={busy !== null} onClick={() => pick.current?.click()}>
                <ImagePlus className="h-5 w-5" aria-hidden /> {t("أضف صورة أو فيديو")}
              </button>
            )}
          </div>
          <p id="fb-err" role="alert" className={err ? "font-bold text-bad" : "sr-only"}>
            {err}
          </p>
          <button className="nw-btn nw-gold w-full text-xl" disabled={busy !== null}>
            {busy !== null && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
            {busy === null ? t("أرسل") : items.length ? t("جاري الرفع {0}%", Math.round(busy * 100)) : t("جاري الإرسال…")}
          </button>
        </form>
      )}
      {mine.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 font-display text-3xl">{t("رسائلي السابقة")}</h2>
          <ul className="space-y-3">
            {mine.map((r) => (
              <li key={r.id} className="nw-panel p-4">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <span className={`rounded-lg px-2.5 py-1 ${r.status === "done" ? "bg-emerald-700 text-white" : r.status === "doing" ? "bg-gold text-coal" : "bg-line"}`}>{t(STATUS[r.status])}</span>
                  <span className="text-soft">{r.type === "bug" ? t("مشكلة") : t("اقتراح")}</span>
                  {r.files > 0 && (
                    <span className="flex items-center gap-1 text-soft">
                      <Paperclip className="h-4 w-4" aria-hidden /> {r.files}
                    </span>
                  )}
                </div>
                <p dir="auto" className="mt-2 leading-relaxed break-words whitespace-pre-wrap">
                  {r.text}
                </p>
                {r.reply && (
                  <p dir="auto" className="mt-3 rounded-xl bg-accent/10 p-3 leading-relaxed break-words whitespace-pre-wrap">
                    <b className="block text-accent">{t("الرد")}</b>
                    {r.reply}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </Shell>
  );
}
