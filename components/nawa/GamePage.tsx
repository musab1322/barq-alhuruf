"use client";
import Link from "next/link";
import { Bot, ChevronDown, Loader2, Shuffle, UserRoundPlus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { type NawaClient, parseCode, roomPath, type Snapshot, useNawa } from "@/lib/nawa/client";
import { gameMeta, LEVELS, playersText, WAITS, waitText } from "@/lib/nawa/games";
import type { GameId, GameMeta, Level } from "@/lib/nawa/types";
import { sounds } from "@/lib/sound";
import Art, { TINT } from "./Art";
import Avatar from "./Avatar";
import { OpenCard } from "./Home";
import RoomLobby from "./RoomLobby";
import Shell from "./Shell";
import Table from "./Table";
import { t } from "@/lib/nawa/i18n";

export default function GamePage({ id }: { id: GameId }) {
  const { c, s } = useNawa();
  const g = gameMeta(id)!;
  // أسماء لاعبي الكمبيوتر فقط تُترجم
  const room = useMemo(() => (s.room?.game === id ? { ...s.room, seats: s.room.seats.map((x) => (x.bot ? { ...x, name: t(x.name) } : x)) } : null), [s.room, id]);
  const [link, setLink] = useState<string | null>(null);
  const tried = useRef(false);

  useEffect(() => {
    setLink(parseCode(new URLSearchParams(location.search).get("room") || "") || null);
  }, []);
  // رابط دعوة واسمي محفوظ: دخول مباشر
  useEffect(() => {
    if (!c || !link || tried.current || s.status !== "ready") return;
    if (s.room?.code === link) return;
    if (s.name && !s.room) {
      tried.current = true;
      c.join(link);
    }
  }, [c, link, s.status, s.name, s.room]);
  useEffect(() => {
    if (room) {
      history.replaceState(null, "", roomPath(id, room.code));
      tried.current = true;
      setLink(null);
    } else if (tried.current && !s.joinError) history.replaceState(null, "", `/play/${id}`);
  }, [room?.code, id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!c || s.status === "connecting")
    return (
      <Shell s={s}>
        <div className="grid place-items-center gap-3 py-24 text-on/85">
          <Loader2 className="h-9 w-9 animate-spin" aria-hidden />{" "}{t("جاري الاتصال…")}
        </div>
      </Shell>
    );
  if (room && room.phase !== "lobby") return <Table c={c} s={s} room={room} />;
  return (
    <Shell s={s}>
      <div className="overflow-hidden rounded-3xl text-white" style={{ background: TINT[id] }}>
        <div className="flex items-center gap-4 p-4 sm:p-5">
          <Art id={id} className="w-32 shrink-0 sm:w-44" />
          <div>
            <h1 className="font-display text-4xl leading-tight sm:text-5xl">{t(g.name)}</h1>
            <p className="mt-1 leading-relaxed text-white/95">
              {t(g.tagline)} · {playersText(g)}
            </p>
          </div>
        </div>
      </div>
      <div className="mt-4">{room ? <RoomLobby c={c} room={room} g={g} /> : <Setup c={c} s={s} g={g} link={link} onDrop={() => setLink(null)} />}</div>
      {g.rules.length > 0 && (
        <details className="nw-panel group mt-4">
          <summary className="flex cursor-pointer list-none items-center justify-between text-xl font-bold">
            {t("طريقة اللعب")}{" "}<ChevronDown className="h-5 w-5 transition group-open:rotate-180" aria-hidden />
          </summary>
          <Rules g={g} />
        </details>
      )}
    </Shell>
  );
}

export function Rules({ g }: { g: GameMeta }) {
  return (
    <ul className="mt-3 list-disc space-y-2 ps-5 leading-relaxed text-ink/90">
      {g.rules.map((r) => (
        <li key={r}>{t(r)}</li>
      ))}
    </ul>
  );
}

export function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; name: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-bold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={o.id === value}
            onClick={() => onChange(o.id)}
            className={`min-h-11 min-w-11 cursor-pointer rounded-xl border-2 px-4 font-bold transition ${o.id === value ? "border-pick bg-pick text-white" : "border-line bg-field text-ink hover:border-accent"}`}
          >
            {o.name}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

type Mode = "bot" | "private" | "public";

function Setup({ c, s, g, link, onDrop }: { c: NawaClient; s: Snapshot; g: GameMeta; link: string | null; onDrop: () => void }) {
  const [name, setName] = useState(s.name);
  const [mode, setMode] = useState<Mode>(g.bots ? "bot" : "public");
  const [level, setLevel] = useState<Level>("medium");
  const [size, setSize] = useState(g.defaultSize);
  const [wait, setWait] = useState(60);
  const [teams, setTeams] = useState(false);
  const [noName, setNoName] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const group = g.sizes.length > 1;
  const teamable = !!g.options?.some((o) => o.id === "teams" && o.sizes.includes(size));

  useEffect(() => {
    c.lobby(true);
    return () => c.lobby(false);
  }, [c]);
  useEffect(() => {
    if (!busy) return;
    const t = setTimeout(() => setBusy(false), 4000);
    return () => clearTimeout(t);
  }, [busy]);

  const ready = () => {
    sounds.unlock();
    if (!name.trim()) {
      setNoName(true);
      input.current?.focus();
      return false;
    }
    if (name.trim() !== s.name) c.setName(name);
    return true;
  };
  const go = (m: { t: string; [k: string]: unknown }) => {
    if (!ready()) return;
    setBusy(true);
    c.send(m);
  };
  const start = () => {
    const base = { game: g.id, size, level, opts: { teams: teams && teamable } };
    if (mode === "bot") go({ t: "create", kind: "bot", ...base });
    else if (mode === "public") go({ t: "quick", ...base, wait });
    else if (g.external) {
      if (ready()) location.href = "/barq";
    } else go({ t: "create", kind: "private", ...base });
  };

  const nameField = (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label htmlFor="name" className="font-bold">
          {t("اسمك في اللعب")}
        </label>
        {s.me && (
          <Link href="/settings" className="-my-2 flex min-h-11 items-center gap-2 font-bold text-accent">
            {t("غيّر صورتك")} <Avatar av={s.me.avatar} />
          </Link>
        )}
      </div>
      <input
        id="name"
        ref={input}
        className="nw-input"
        maxLength={16}
        autoComplete="nickname"
        value={name}
        aria-invalid={noName}
        onChange={(e) => {
          setName(e.target.value);
          setNoName(false);
        }}
      />
      {noName && <p className="mt-1.5 font-bold text-bad">{t("اكتب اسمك عشان يعرفك اللاعبون")}</p>}
    </div>
  );

  if (link)
    return (
      <form
        className="nw-panel space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready()) c.join(link);
        }}
      >
        <h2 className="text-2xl font-black">{t("دعوة لغرفة {0}", link)}</h2>
        {s.joinError ? (
          <p className="rounded-xl bg-bad/10 p-3 font-bold text-bad">{s.joinError}</p>
        ) : (
          s.room && <p className="rounded-xl bg-warn/10 p-3 font-bold text-warn">{t("عندك لعبة {0} مستمرة، والدخول هنا يخرجك منها.", t(gameMeta(s.room.game)!.name))}</p>
        )}
        {nameField}
        <div className="flex flex-wrap gap-2">
          <button className="nw-btn nw-gold flex-1">{s.joinError ? t("حاول مرة ثانية") : t("ادخل الغرفة")}</button>
          <button
            type="button"
            className="nw-btn nw-line"
            onClick={() => {
              c.clearJoinError();
              history.replaceState(null, "", `/play/${g.id}`);
              onDrop();
            }}
          >
            {t("العب بدون الدعوة")}
          </button>
        </div>
      </form>
    );

  const modes: { id: Mode; name: string; hint: string; Icon: typeof Bot }[] = [
    ...(g.bots ? [{ id: "bot" as const, name: t("ضد الكمبيوتر"), hint: t("ابدأ فوراً"), Icon: Bot }] : []),
    { id: "private", name: t("مع أصدقائي"), hint: t("رابط ورمز غرفة"), Icon: UserRoundPlus },
    { id: "public", name: t("مع مجهولين"), hint: group ? t("لاعبون عشوائيون") : t("خصم عشوائي"), Icon: Shuffle },
  ];
  const open = (s.lobby?.open ?? []).filter((r) => r.game === g.id);
  const sizeChoice = group && (mode !== "private" || !g.external) && (
    <Choice label={mode === "public" ? t("تبدأ اللعبة لما نصير") : t("عدد اللاعبين")} value={size} onChange={setSize} options={g.sizes.map((n) => ({ id: n, name: String(n) }))} />
  );
  const teamsChoice = teamable && !(mode === "private" && g.external) && (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 font-bold">
      <input type="checkbox" className="h-6 w-6 accent-pick" checked={teams} onChange={(e) => setTeams(e.target.checked)} />{" "}{t("لعب بالشراكة (شريكك المقابل لك)")}
    </label>
  );
  return (
    <div className="space-y-4">
      {s.room && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-gold p-4 font-bold text-coal">
          <span className="flex-1">{t("عندك لعبة {0} مستمرة، وبدء لعبة جديدة يخرجك منها.", t(gameMeta(s.room.game)!.name))}</span>
          <Link className="underline underline-offset-4" href={roomPath(s.room.game, s.room.code)}>
            {t("ارجع لها")}
          </Link>
        </div>
      )}
      <div className="nw-panel space-y-5">
        {nameField}
        <div className={`grid gap-2 ${modes.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`} role="group" aria-label={t("طريقة اللعب")}>
          {modes.map(({ id, name: label, hint, Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => setMode(id)}
              className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-3.5 text-start transition ${mode === id ? "border-pick bg-pick text-white" : "border-line bg-field hover:border-accent"}`}
            >
              <Icon className={`h-7 w-7 shrink-0 ${mode === id ? "text-gold" : "text-accent"}`} aria-hidden />
              <span>
                <span className="block text-lg font-bold leading-tight">{label}</span>
                <span className={`block text-sm ${mode === id ? "text-white/90" : "text-soft"}`}>{hint}</span>
              </span>
            </button>
          ))}
        </div>
        {mode === "bot" && <Choice label={t("المستوى")} value={level} onChange={setLevel} options={LEVELS.map((l) => ({ id: l.id, name: t(l.name) }))} />}
        {sizeChoice}
        {teamsChoice}
        {mode === "public" && group && (
          <>
            <Choice label={t("أو بعد انتظار")} value={wait} onChange={setWait} options={WAITS.map((w) => ({ id: w, name: waitText(w) }))} />
            <p className="leading-relaxed text-soft">{t("إذا فيه غرفة مفتوحة تدخلها مباشرة. وإذا ما فيه نفتح لك غرفة بهذه الإعدادات، وتقدر تبدأ قبل اكتمال العدد.")}</p>
          </>
        )}
        {mode === "private" && g.external && <p className="leading-relaxed text-soft">{t("تنتقل لصفحة برق الحروف، وفيها غرف الأصدقاء والغرف الدائمة وشاشة العرض.")}</p>}
        <button className="nw-btn nw-gold w-full text-xl" onClick={start} disabled={busy}>
          {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
          {mode === "bot" ? t("ابدأ اللعب") : mode === "private" ? (g.external ? t("افتح غرف الأصدقاء") : t("أنشئ الغرفة")) : group ? t("ابحث عن لاعبين") : t("ابحث عن خصم")}
        </button>
      </div>
      {mode === "public" && open.length > 0 && (
        <section>
          <h2 className="mb-2 font-bold">{t("غرف تنتظر لاعبين الآن")}</h2>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {open.map((r) => (
              <OpenCard key={r.code} r={r} c={c} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
