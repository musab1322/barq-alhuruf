"use client";
import { Check, Copy, ImageUp, Loader2, Monitor, Moon, Smartphone, Sun } from "lucide-react";
import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { api, type Me, shrink } from "@/lib/nawa/account";
import { type NawaClient, parseCode, type Snapshot, useNawa } from "@/lib/nawa/client";
import { pointsText } from "@/lib/nawa/games";
import { t } from "@/lib/nawa/i18n";
import { forget } from "@/lib/nawa/native";
import { type Lang, setLang, setTheme, type Theme, useLang, useTheme } from "@/lib/nawa/prefs";
import { site } from "@/lib/nawa/site";
import Avatar, { PRESETS } from "./Avatar";
import Shell from "./Shell";

export default function Settings() {
  const { c, s } = useNawa();
  return (
    <Shell s={s}>
      <h1 className="pt-2 pb-5 font-display text-5xl leading-tight">{t("الإعدادات")}</h1>
      <div className="space-y-4">
        {c && s.status !== "connecting" ? (
          <>
            <Profile key={s.me?.id} c={c} s={s} />
            <Look />
            <Move c={c} s={s} />
            <Remove c={c} has={!!s.me} />
          </>
        ) : (
          <>
            <div className="nw-panel grid h-64 place-items-center">
              <Loader2 className="h-8 w-8 animate-spin" aria-label={t("جاري التحميل")} />
            </div>
            <Look />
          </>
        )}
      </div>
    </Shell>
  );
}

function Profile({ c, s }: { c: NawaClient; s: Snapshot }) {
  const [name, setName] = useState(s.name);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const run = async (f: () => Promise<{ me: Me }>, done: string) => {
    setErr("");
    setBusy(true);
    try {
      c.setMe((await f()).me);
      c.toast(done, "success");
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  };
  /** اختيار صورة قبل حفظ الاسم ينشئ الحساب بالاسم المكتوب */
  const withName = () => (s.me ? {} : { name });
  const upload = (f?: File) =>
    f &&
    run(async () => {
      const img = await shrink(f, 256, true);
      if (!s.me) await api("POST", "profile", { name });
      return api("POST", "avatar", img);
    }, t("تغيرت صورتك"));
  return (
    <section className="nw-panel space-y-5">
      <div className="flex items-center gap-4">
        <Avatar av={s.me?.avatar} className="h-20 w-20" />
        <div className="min-w-0">
          <h2 className="truncate text-2xl font-black">{s.me?.name || t("حسابي")}</h2>
          <p className="text-soft">{s.me ? pointsText(s.me.points) : t("اكتب اسمك وتبدأ تجمع نقاطاً")}</p>
        </div>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(() => api("POST", "profile", { name }), t("تم حفظ الاسم"));
        }}
      >
        <label htmlFor="name" className="mb-1.5 block font-bold">
          {t("الاسم")}
        </label>
        <div className="flex gap-2">
          <input id="name" className="nw-input" maxLength={16} autoComplete="nickname" value={name} aria-describedby="acc-err" onChange={(e) => setName(e.target.value)} />
          <button className="nw-btn nw-gold shrink-0" disabled={busy || !name.trim() || name.trim() === s.me?.name}>
            {t("حفظ")}
          </button>
        </div>
      </form>
      <div>
        <h3 className="mb-2 font-bold">{t("الصورة")}</h3>
        <div className="grid grid-cols-6 gap-2 sm:grid-cols-12" role="group" aria-label={t("صور جاهزة")}>
          {PRESETS.map((p, i) => {
            const on = s.me?.avatar === `p:${i}`;
            return (
              <button
                key={i}
                type="button"
                aria-label={t(p.name)}
                aria-pressed={on}
                disabled={busy}
                onClick={() => run(() => api("POST", "profile", { avatar: `p:${i}`, ...withName() }), t("تغيرت صورتك"))}
                className={`relative grid aspect-square min-h-11 cursor-pointer place-items-center rounded-full transition ${on ? "ring-4 ring-gold" : "hover:brightness-110"}`}
              >
                <Avatar av={`p:${i}`} className="h-full w-full" />
              </button>
            );
          })}
        </div>
        <input
          ref={file}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button type="button" className="nw-btn nw-line mt-3 w-full" disabled={busy} onClick={() => file.current?.click()}>
          {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <ImageUp className="h-5 w-5" aria-hidden />} {t("ارفع صورة من جهازك")}
        </button>
        <p className="mt-2 text-sm text-soft">{t("اسمك وصورتك يظهران لكل من يلعب معك وفي قائمة المتصدرين.")}</p>
      </div>
      <p id="acc-err" role="alert" className={err ? "font-bold text-bad" : "sr-only"}>
        {err}
      </p>
    </section>
  );
}

/** حذف الحساب من داخل التطبيق شرط في المتاجر */
function Remove({ c, has }: { c: NawaClient; has: boolean }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (location.hash === "#delete") box.current?.scrollIntoView({ block: "center" });
  }, []);
  const go = async () => {
    setBusy(true);
    try {
      await api("DELETE", "profile");
      try {
        for (const k of ["nawa_token", "insan_name", "nawa_avatar", "insan_rooms", "nawa_stats"]) localStorage.removeItem(k);
        sessionStorage.clear();
      } catch {}
      await forget("nawa_token");
      location.href = "/";
    } catch (e) {
      c.toast((e as Error).message, "error");
      setBusy(false);
    }
  };
  return (
    <section ref={box} id="delete" className="nw-panel space-y-3">
      <h2 className="text-2xl font-black">{t("حذف الحساب")}</h2>
      <p className="leading-relaxed text-soft">{t(has ? "يُحذف اسمك وصورتك ونقاطك ورسائلك وبلاغاتك نهائياً من كل أجهزتك." : "ما عندك حساب محفوظ على هذا الجهاز. إذا كان حسابك على جوال آخر فاحذفه منه، أو انقله إلى هنا أولاً.")}</p>
      {!has ? null : ask ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("تأكيد الحذف")}>
          <button className="nw-btn flex-1 bg-rose-700 text-white" disabled={busy} onClick={go}>
            {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />} {t("نعم، احذف نهائياً")}
          </button>
          <button className="nw-btn nw-line flex-1" disabled={busy} onClick={() => setAsk(false)}>
            {t("لا، أبقِ حسابي")}
          </button>
        </div>
      ) : (
        <button className="nw-btn nw-line w-full text-bad" onClick={() => setAsk(true)}>
          {t("حذف الحساب")}
        </button>
      )}
    </section>
  );
}

function Segment<T extends string>({ label, value, set, options }: { label: string; value: T; set: (v: T) => void; options: { id: T; name: string; Icon?: typeof Sun }[] }) {
  return (
    <fieldset>
      <legend className="mb-2 font-bold">{label}</legend>
      <div className="flex gap-2">
        {options.map(({ id, name, Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === value}
            onClick={() => set(id)}
            className={`flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-2 font-bold transition ${id === value ? "border-pick bg-pick text-white" : "border-line bg-field hover:border-accent"}`}
          >
            {Icon && <Icon className="h-5 w-5" aria-hidden />} {name}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Look() {
  const theme = useTheme();
  const lang = useLang();
  return (
    <section className="nw-panel space-y-5">
      <Segment<Theme>
        label={t("المظهر")}
        value={theme}
        set={setTheme}
        options={[
          { id: "light", name: t("فاتح"), Icon: Sun },
          { id: "dark", name: t("داكن"), Icon: Moon },
          { id: "auto", name: t("تلقائي"), Icon: Monitor },
        ]}
      />
      <Segment<Lang>
        label={t("اللغة")}
        value={lang}
        set={setLang}
        options={[
          { id: "ar", name: "العربية" },
          { id: "en", name: "English" },
        ]}
      />
    </section>
  );
}

function Move({ c, s }: { c: NawaClient; s: Snapshot }) {
  const [out, setOut] = useState<{ code: string; until: number; qr: string; url: string } | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(0);
  const [asked, setAsked] = useState(false);
  const box = useRef<HTMLElement>(null);

  useEffect(() => {
    const m = parseCode(new URLSearchParams(location.search).get("move") || "");
    if (!m) return;
    history.replaceState(null, "", "/settings");
    setCode(m);
    setAsked(true);
    box.current?.scrollIntoView({ block: "center" });
  }, []);
  useEffect(() => {
    if (!out) return;
    const f = () => {
      const x = Math.ceil((out.until - c.now()) / 1000);
      setLeft(x);
      if (x <= 0) setOut(null);
    };
    f();
    const i = setInterval(f, 1000);
    return () => clearInterval(i);
  }, [out, c]);

  const make = async () => {
    setErr("");
    setBusy(true);
    try {
      const m = await api<{ code: string; until: number }>("POST", "move");
      const url = `${site()}/settings?move=${m.code}`;
      setOut({ ...m, url, qr: await QRCode.toDataURL(url, { width: 440, margin: 2 }) });
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  };
  const use = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const { me } = await api<{ me: Me }>("POST", "move/use", { code: parseCode(code) });
      c.setMe(me);
      c.toast(t("أهلاً {0}، حسابك صار على هذا الجهاز", me.name), "success");
      setCode("");
      setAsked(false);
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  };
  return (
    <section ref={box} className="nw-panel space-y-5">
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-black">
          <Smartphone className="h-6 w-6 text-accent" aria-hidden /> {t("نقل الحساب إلى جوال آخر")}
        </h2>
        <p className="mt-1 leading-relaxed text-soft">{t("ينتقل اسمك وصورتك ونقاطك، ويبقى الحساب شغالاً على الجهازين.")}</p>
      </div>
      {!asked && s.me && (
        <div>
          <h3 className="mb-2 font-bold">{t("من هذا الجهاز")}</h3>
          {out ? (
            <div className="text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={out.qr} alt={t("رمز للمسح بكاميرا الجوال الجديد")} className="mx-auto h-48 w-48 rounded-xl" />
              <p className="mt-3 text-soft">{t("امسحه بكاميرا الجوال الجديد، أو اكتب هذا الرمز في إعداداته")}</p>
              <p className="font-display text-5xl leading-tight tracking-wider text-accent" dir="ltr">
                {out.code.slice(0, 4)} {out.code.slice(4)}
              </p>
              <p className="tabular-nums text-soft">
                {t("ينتهي خلال {0}", `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`)} · {t("لا ترسله لأحد غيرك")}
              </p>
              <button
                className="nw-btn nw-line mt-3"
                onClick={() =>
                  navigator.clipboard.writeText(out.url).then(
                    () => c.toast(t("تم نسخ الرابط"), "success"),
                    () => c.toast(out.code),
                  )
                }
              >
                <Copy className="h-5 w-5" aria-hidden /> {t("نسخ الرابط")}
              </button>
            </div>
          ) : (
            <button className="nw-btn nw-line w-full" disabled={busy} onClick={make}>
              {t("أعطني رمز النقل")}
            </button>
          )}
        </div>
      )}
      <form onSubmit={use}>
        <label htmlFor="move" className="mb-2 block font-bold">
          {asked ? t("رمز النقل جاهز، اضغط الزر لإكمال النقل إلى هذا الجهاز") : t("عندك رمز من جوالك القديم؟")}
        </label>
        <div className="flex gap-2">
          <input id="move" className="nw-input text-center font-bold tracking-[.15em]" dir="ltr" inputMode="numeric" autoComplete="off" maxLength={9} placeholder="0000 0000" value={code} onChange={(e) => setCode(e.target.value)} />
          <button className={`nw-btn shrink-0 ${asked ? "nw-gold" : "nw-line"}`} disabled={busy || parseCode(code).length !== 8}>
            <Check className="h-5 w-5" aria-hidden /> {t("انقل")}
          </button>
        </div>
      </form>
      <p role="alert" className={err ? "font-bold text-bad" : "sr-only"}>
        {err}
      </p>
      {s.admin && (
        <Link href="/admin" className="block font-bold text-accent underline underline-offset-4">
          {t("لوحة الإدارة")}
        </Link>
      )}
    </section>
  );
}
