"use client";
import Link from "next/link";
import { Bot, ChevronDown, Loader2, Shuffle, UserRoundPlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type NawaClient, parseCode, roomPath, type Snapshot, useNawa } from "@/lib/nawa/client";
import { gameMeta, LEVELS, playersText, WAITS, waitText } from "@/lib/nawa/games";
import type { GameId, GameMeta, Level } from "@/lib/nawa/types";
import { sounds } from "@/lib/sound";
import Art, { TINT } from "./Art";
import { OpenCard } from "./Home";
import RoomLobby from "./RoomLobby";
import Shell from "./Shell";
import Table from "./Table";

export default function GamePage({ id }: { id: GameId }) {
  const { c, s } = useNawa();
  const g = gameMeta(id)!;
  const room = s.room?.game === id ? s.room : null;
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
        <div className="grid place-items-center gap-3 py-24 text-white/85">
          <Loader2 className="h-9 w-9 animate-spin" aria-hidden /> جاري الاتصال…
        </div>
      </Shell>
    );
  if (room && room.phase !== "lobby") return <Table c={c} s={s} room={room} />;
  return (
    <Shell s={s}>
      <div className="overflow-hidden rounded-3xl" style={{ background: TINT[id] }}>
        <div className="flex items-center gap-4 p-4 sm:p-5">
          <Art id={id} className="w-32 shrink-0 sm:w-44" />
          <div>
            <h1 className="font-display text-4xl leading-tight sm:text-5xl">{g.name}</h1>
            <p className="mt-1 leading-relaxed text-white/95">
              {g.tagline} · {playersText(g)}
            </p>
          </div>
        </div>
      </div>
      <div className="mt-4">{room ? <RoomLobby c={c} room={room} g={g} /> : <Setup c={c} s={s} g={g} link={link} onDrop={() => setLink(null)} />}</div>
      {g.rules.length > 0 && (
        <details className="nw-panel group mt-4">
          <summary className="flex cursor-pointer list-none items-center justify-between text-xl font-bold">
            طريقة اللعب <ChevronDown className="h-5 w-5 transition group-open:rotate-180" aria-hidden />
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
        <li key={r}>{r}</li>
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
            className={`min-h-11 min-w-11 cursor-pointer rounded-xl border-2 px-4 font-bold transition ${o.id === value ? "border-felt-800 bg-felt-800 text-white" : "border-line bg-white text-ink hover:border-felt-600"}`}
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
      <label htmlFor="name" className="mb-1.5 block font-bold">
        اسمك في اللعب
      </label>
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
      {noName && <p className="mt-1.5 font-bold text-rose-700">اكتب اسمك عشان يعرفك اللاعبون</p>}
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
        <h2 className="text-2xl font-black">دعوة لغرفة {link}</h2>
        {s.joinError ? (
          <p className="rounded-xl bg-rose-50 p-3 font-bold text-rose-800">{s.joinError}</p>
        ) : (
          s.room && <p className="rounded-xl bg-amber-50 p-3 font-bold text-amber-900">عندك لعبة {gameMeta(s.room.game)?.name} مستمرة، والدخول هنا يخرجك منها.</p>
        )}
        {nameField}
        <div className="flex flex-wrap gap-2">
          <button className="nw-btn nw-gold flex-1">{s.joinError ? "حاول مرة ثانية" : "ادخل الغرفة"}</button>
          <button
            type="button"
            className="nw-btn nw-line"
            onClick={() => {
              c.clearJoinError();
              history.replaceState(null, "", `/play/${g.id}`);
              onDrop();
            }}
          >
            العب بدون الدعوة
          </button>
        </div>
      </form>
    );

  const modes: { id: Mode; name: string; hint: string; Icon: typeof Bot }[] = [
    ...(g.bots ? [{ id: "bot" as const, name: "ضد الكمبيوتر", hint: "ابدأ فوراً", Icon: Bot }] : []),
    { id: "private", name: "مع أصدقائي", hint: "رابط ورمز غرفة", Icon: UserRoundPlus },
    { id: "public", name: "مع مجهولين", hint: group ? "لاعبون عشوائيون" : "خصم عشوائي", Icon: Shuffle },
  ];
  const open = (s.lobby?.open ?? []).filter((r) => r.game === g.id);
  const sizeChoice = group && (mode !== "private" || !g.external) && (
    <Choice label={mode === "public" ? "تبدأ اللعبة لما نصير" : "عدد اللاعبين"} value={size} onChange={setSize} options={g.sizes.map((n) => ({ id: n, name: String(n) }))} />
  );
  const teamsChoice = teamable && !(mode === "private" && g.external) && (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 font-bold">
      <input type="checkbox" className="h-6 w-6 accent-felt-700" checked={teams} onChange={(e) => setTeams(e.target.checked)} /> لعب بالشراكة (شريكك المقابل لك)
    </label>
  );
  return (
    <div className="space-y-4">
      {s.room && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-gold p-4 font-bold text-ink">
          <span className="flex-1">عندك لعبة {gameMeta(s.room.game)?.name} مستمرة، وبدء لعبة جديدة يخرجك منها.</span>
          <Link className="underline underline-offset-4" href={roomPath(s.room.game, s.room.code)}>
            ارجع لها
          </Link>
        </div>
      )}
      <div className="nw-panel space-y-5">
        {nameField}
        <div className={`grid gap-2 ${modes.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`} role="group" aria-label="طريقة اللعب">
          {modes.map(({ id, name: label, hint, Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => setMode(id)}
              className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-3.5 text-start transition ${mode === id ? "border-felt-800 bg-felt-800 text-white" : "border-line bg-white hover:border-felt-600"}`}
            >
              <Icon className={`h-7 w-7 shrink-0 ${mode === id ? "text-gold" : "text-felt-700"}`} aria-hidden />
              <span>
                <span className="block text-lg font-bold leading-tight">{label}</span>
                <span className={`block text-sm ${mode === id ? "text-white/90" : "text-soft"}`}>{hint}</span>
              </span>
            </button>
          ))}
        </div>
        {mode === "bot" && <Choice label="المستوى" value={level} onChange={setLevel} options={LEVELS} />}
        {sizeChoice}
        {teamsChoice}
        {mode === "public" && group && (
          <>
            <Choice label="أو بعد انتظار" value={wait} onChange={setWait} options={WAITS.map((w) => ({ id: w, name: waitText(w) }))} />
            <p className="leading-relaxed text-soft">إذا فيه غرفة مفتوحة تدخلها مباشرة. وإذا ما فيه نفتح لك غرفة بهذه الإعدادات، وتقدر تبدأ قبل اكتمال العدد.</p>
          </>
        )}
        {mode === "private" && g.external && <p className="leading-relaxed text-soft">تنتقل لصفحة برق الحروف، وفيها غرف الأصدقاء والغرف الدائمة وشاشة العرض.</p>}
        <button className="nw-btn nw-gold w-full text-xl" onClick={start} disabled={busy}>
          {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
          {mode === "bot" ? "ابدأ اللعب" : mode === "private" ? (g.external ? "افتح غرف الأصدقاء" : "أنشئ الغرفة") : group ? "ابحث عن لاعبين" : "ابحث عن خصم"}
        </button>
      </div>
      {mode === "public" && open.length > 0 && (
        <section>
          <h2 className="mb-2 font-bold">غرف تنتظر لاعبين الآن</h2>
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
