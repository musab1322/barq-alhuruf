/*
 * محور ألعاب نوى: الغرف الخاصة، والمطابقة مع مجهولين، واللعب ضد الكمبيوتر، لكل الألعاب بنفس النظام.
 * الخادم هو المرجع الوحيد للحالة: يوزع الأوراق ويرمي النرد ويتحقق من كل حركة، ويرسل لكل لاعب ما يحق له رؤيته فقط.
 */
import { randomInt } from "node:crypto";
import { WebSocketServer } from "ws";
import { LOGIC } from "../games/index.mjs";
import { gameById, LEVELS, WAITS } from "../games/meta.mjs";
import { BOT_POINTS, PER_EXTRA_PLAYER, WIN_POINTS } from "../games/points.mjs";
import { GameError } from "../games/util.mjs";
import { cleanText, createChat, unsafe } from "./chat.mjs";
import { cleanName as trimName, validToken } from "./store.mjs";

const cleanName = (n) => trimName(n) || "لاعب";

const TICK = 200;
const MIN = 60e3;
const T = {
  publicDrop: 20e3, // مغادرة صالة عامة بعد انقطاع
  privateDrop: 10 * MIN, // الصالة الخاصة تنتظر من خرج لمشاركة الرابط
  takeover: 20e3, // انقطع أثناء اللعب: يكمل عنه الكمبيوتر
  roomIdle: 60 * MIN, // حذف غرفة بلا متصلين
  lateMin: 10e3, // بعد انتهاء المؤقت: مهلة قصيرة عند توفر الحد الأدنى
};
export const PHRASES = ["السلام عليكم 👋", "بالتوفيق 🍀", "لعبة حلوة 👏", "هاردلك 😅", "أحسنت 🔥", "بسرعة ⏰", "😂", "😮", "😎", "شكراً على اللعب 🌟"];

const BOT_NAMES = ["نوى", "برق", "سهم", "نجم", "ريم", "صقر", "موج", "ورد"];
export function createHub({ relayHas = () => false, saved = null, speed = 1, store = null } = {}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
  /** token -> { token, device, acc, name, av, code, socks:Set, offAt }. token للمقعد (كل تبويب)، وdevice للحساب */
  const people = new Map();
  /** code -> room */
  const rooms = new Map();
  let lobbyDirty = true;
  let changed = false;

  // ---------- أدوات ----------
  const send = (ws, m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
  const tell = (p, m) => {
    if (p) for (const ws of p.socks) send(ws, m);
  };
  const say = (p, text, kind = "error", args = []) => tell(p, { t: "toast", text, kind, args });
  /** يحدّث الاسم والصورة من الحساب ويرسلها لصاحبها */
  const pull = (p) => {
    const a = store && (store.account(p.acc) || store.byToken(p.device));
    p.acc = a?.id ?? null;
    if (a) Object.assign(p, { name: a.name, av: a.avatar });
    tell(p, { t: "me", me: a ? { ...a, points: store.points(a.id) } : null });
  };
  const online = (seat) => !seat.bot && (people.get(seat.token)?.socks.size || 0) > 0;
  const humans = (r) => r.seats.filter((x) => !x.bot);
  const seatOf = (r, p) => r.seats.findIndex((x) => !x.bot && x.token === p.token);
  const roomOf = (p) => (p.code ? rooms.get(p.code) : null);
  const chat = createChat({ store, people, wss, send, tell, say, roomOf });
  const digits = (n) => String(randomInt(10 ** (n - 1), 10 ** n));

  function newCode() {
    let c;
    do c = digits(6);
    while (rooms.has(c));
    return c;
  }

  // ---------- الإرسال ----------
  function roomView(r, i) {
    const g = LOGIC[r.game];
    const m = {
      t: "room",
      now: Date.now(),
      room: {
        code: r.code,
        game: r.game,
        kind: r.kind,
        level: r.level,
        size: r.size,
        opts: r.opts,
        phase: r.phase,
        host: r.host,
        waitUntil: r.waitUntil,
        expired: r.expired,
        round: r.round,
        you: i,
        seats: r.seats.map((x) => ({ name: x.name, av: x.av, acc: x.bot ? undefined : x.acc, bot: !!x.bot, on: !!x.bot || online(x), auto: !!x.auto, wins: x.wins, gone: !!x.gone })),
        again: r.again,
        chat: r.chat.map(({ tok, ...x }) => ({ ...x, mine: !!tok && tok === r.seats[i].token })),
        over: r.over,
        draws: r.draws,
      },
    };
    if (r.state) {
      m.room.turn = r.phase === "playing" ? g.turn(r.state) : null;
      m.room.turnEndsAt = r.turnEndsAt;
      m.room.turnMs = r.turnMs;
      m.room.view = g.view(r.state, i);
    }
    return m;
  }
  function sync(r) {
    changed = true;
    r.seats.forEach((x, i) => {
      if (!x.bot) {
        const p = people.get(x.token);
        if (p?.socks.size) tell(p, roomView(r, i));
      }
    });
    if (r.kind === "public") lobbyDirty = true;
  }
  function lobbyMsg() {
    const open = [];
    const playing = {};
    for (const r of rooms.values()) {
      if (r.phase === "playing") playing[r.game] = (playing[r.game] || 0) + humans(r).filter(online).length;
      if (r.kind === "public" && r.phase === "lobby" && r.seats.length < r.size)
        open.push({ code: r.code, game: r.game, host: r.seats[r.host]?.name, count: r.seats.length, size: r.size, waitUntil: r.waitUntil });
    }
    let on = 0;
    for (const p of people.values()) if (p.socks.size) on++;
    return { t: "lobby", now: Date.now(), online: on, open: open.slice(0, 40), playing };
  }

  // ---------- دورة حياة الغرفة ----------
  function openRoom(p, { game, kind, size, wait, level, opts }) {
    const meta = gameById(game);
    const r = {
      code: newCode(),
      game,
      kind,
      level: LEVELS.some((x) => x.id === level) ? level : "medium",
      size: meta.sizes.includes(size) ? size : meta.defaultSize,
      opts: { teams: !!opts?.teams },
      seats: [],
      host: 0,
      phase: "lobby",
      waitUntil: null,
      expired: false,
      round: 0,
      draws: 0,
      again: [],
      chat: [],
      over: null,
      state: null,
      turnEndsAt: null,
      turnMs: meta.turnMs,
      at: Date.now(),
    };
    if (kind === "public") r.waitUntil = Date.now() + (WAITS.includes(wait) ? wait : 60) * 1000 * speed;
    rooms.set(r.code, r);
    sit(r, p);
    return r;
  }
  function sit(r, p) {
    let name = p.name;
    for (let k = 2; r.seats.some((x) => x.name === name); k++) name = `${p.name} ${k}`;
    r.seats.push({ token: p.token, acc: p.acc, av: p.av, name, wins: 0, afk: 0 });
    p.code = r.code;
    r.at = Date.now();
  }
  function addBots(r, upTo) {
    while (r.seats.length < upTo) {
      const name = BOT_NAMES.find((n) => !r.seats.some((x) => x.name === n)) || "كمبيوتر";
      r.seats.push({ bot: true, name, wins: 0 });
    }
  }
  function join(p, code) {
    const r = rooms.get(code);
    if (!r) return tell(p, { t: "nojoin", code, text: "ما لقينا غرفة بهذا الرمز. تأكد منه أو اطلب رابطاً جديداً." });
    if (seatOf(r, p) >= 0) {
      p.code = code;
      return sync(r);
    }
    if (r.kind === "bot") return tell(p, { t: "nojoin", code, text: "هذه غرفة لعب فردي." });
    if (r.phase !== "lobby") return tell(p, { t: "nojoin", code, text: "اللعبة بدأت في هذه الغرفة. انتظر جولة جديدة أو أنشئ غرفة." });
    if (r.seats.length >= r.size) return tell(p, { t: "nojoin", code, text: "الغرفة ممتلئة." });
    leave(p);
    sit(r, p);
    if (r.kind === "public") {
      if (r.seats.length >= r.size) return start(r);
      if (r.expired && r.seats.length >= gameById(r.game).min) {
        r.expired = false;
        r.waitUntil = Date.now() + T.lateMin * speed;
      }
    }
    sync(r);
  }
  /** المطابقة: أقرب غرفة عامة للاكتمال، وإلا غرفة جديدة بإعداداتي */
  function quick(p, m) {
    leave(p);
    const open = [...rooms.values()]
      .filter((r) => r.kind === "public" && r.game === m.game && r.phase === "lobby" && r.seats.length < r.size && r.seats.some(online))
      .sort((a, b) => a.size - a.seats.length - (b.size - b.seats.length) || a.at - b.at);
    if (open.length) return join(p, open[0].code);
    sync(openRoom(p, { ...m, kind: "public" }));
  }

  function leave(p) {
    const r = roomOf(p);
    p.code = null;
    if (!r) return;
    const i = seatOf(r, p);
    if (i < 0) return;
    if (r.phase === "playing") {
      const seat = r.seats[i];
      Object.assign(seat, { bot: true, gone: true, token: null });
      if (!humans(r).length) return drop(r);
      if (r.host === i) r.host = r.seats.findIndex((x) => !x.bot);
      const text = r.seats.length > 2 ? "{0} غادر اللعبة، والكمبيوتر يكمل عنه" : "{0} غادر اللعبة";
      r.seats.forEach((x) => !x.bot && say(people.get(x.token), text, "info", [seat.name]));
      if (r.seats.length === 2) return finish(r, { winners: [1 - i], reason: "left" });
      return sync(r);
    }
    removeSeat(r, i);
    if (!humans(r).length) return drop(r);
    if (r.phase === "over") checkAgain(r);
    if (rooms.has(r.code)) sync(r);
  }
  function removeSeat(r, i) {
    const wasHost = r.host === i;
    r.seats.splice(i, 1);
    r.again = r.again.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x));
    if (wasHost) r.host = Math.max(0, r.seats.findIndex((x) => !x.bot));
    else if (r.host > i) r.host--;
    if (r.phase === "over") {
      // أرقام المقاعد تغيرت، فلا نعرض لوحة الجولة السابقة
      r.state = null;
      r.over = { ...r.over, winners: null };
    }
  }
  function drop(r) {
    rooms.delete(r.code);
    changed = true;
    lobbyDirty = true;
  }

  function start(r) {
    const meta = gameById(r.game);
    r.waitUntil = null;
    r.expired = false;
    if (meta.external) return handoff(r);
    r.seats = r.seats.filter((x) => !x.gone);
    r.host = Math.max(0, r.host < r.seats.length && !r.seats[r.host].bot ? r.host : r.seats.findIndex((x) => !x.bot));
    r.phase = "playing";
    r.over = null;
    r.again = [];
    r.state = LOGIC[r.game].create({ n: r.seats.length, first: r.round % r.seats.length, opts: r.opts });
    r.round++;
    r.moves = 0;
    for (const x of r.seats) Object.assign(x, { afk: 0, auto: false });
    nextTurn(r);
    sync(r);
    lobbyDirty = true;
  }
  /** برق الحروف لها محركها الخاص: نعطي الجميع رمز غرفة واحداً، والمنشئ يبدأ تلقائياً */
  function handoff(r) {
    let code;
    do code = digits(5);
    while (relayHas(code));
    r.seats.forEach((x, i) => {
      const p = people.get(x.token);
      if (!p) return;
      p.code = null;
      tell(p, { t: "handoff", code, host: i === r.host, count: r.seats.length });
    });
    drop(r);
  }
  function nextTurn(r) {
    const now = Date.now();
    r.turnAt = now;
    r.turnEndsAt = r.kind === "bot" ? null : now + r.turnMs * speed;
    r.botAt = now + (650 + Math.random() * 700) * speed;
  }
  function finish(r, over) {
    r.phase = "over";
    r.over = { ...over, at: Date.now() };
    r.turnEndsAt = null;
    for (const i of over.winners) r.seats[i].wins++;
    r.over.points = award(r, over);
    if (!over.winners.length) r.draws++;
    r.again = [];
    // من غادر أثناء اللعب يختفي من الجولة القادمة (في start)
    sync(r);
    lobbyDirty = true;
  }

  /** نقاط الفوز لكل مقعد. الفوز على حساب آخر يحسب كاملاً، وضد الكمبيوتر حسب المستوى */
  function award(r, over) {
    if (!store || !over.winners.length || (over.reason && r.moves < 6)) return {};
    const out = {};
    for (const i of over.winners) {
      const x = r.seats[i];
      if (x.bot || !x.acc) continue;
      const rivals = new Set(r.seats.filter((y, k) => !over.winners.includes(k) && y.acc && y.acc !== x.acc).map((y) => y.acc)).size;
      const pts = rivals ? WIN_POINTS[r.game] + PER_EXTRA_PLAYER * (rivals - 1) : r.seats.some((y, k) => !over.winners.includes(k) && y.acc) ? 0 : BOT_POINTS[r.level];
      const got = pts && store.addScore(x.acc, r.game, rivals ? r.kind : "bot", pts);
      if (got) {
        out[i] = got;
        const p = people.get(x.token);
        if (p) pull(p);
      }
    }
    return out;
  }

  function act(r, i, a) {
    const g = LOGIC[r.game];
    const free = g.free?.(a);
    if (!free && g.turn(r.state) !== i) throw new GameError("مو دورك الحين");
    const s = structuredClone(r.state); // إذا فشلت الحركة تبقى الحالة سليمة
    g.act(s, i, a);
    r.state = s;
    r.at = Date.now();
    r.moves++;
    if (!free) nextTurn(r);
    const over = g.over(s);
    if (over) finish(r, over);
    else sync(r);
  }
  function autoAct(r, i, timeout) {
    const g = LOGIC[r.game];
    const seat = r.seats[i];
    const level = seat.bot && !seat.gone ? r.level : "medium";
    try {
      act(r, i, timeout && g.timeout ? g.timeout(r.state, i) : g.bot(r.state, i, level));
    } catch (e) {
      console.error("bot", r.game, e);
      nextTurn(r); // نحاول من جديد في الدور التالي بدل ما تعلق الغرفة
      r.botFail = (r.botFail || 0) + 1;
      if (r.botFail > 5) finish(r, { winners: [], reason: "error" });
    }
  }

  function checkAgain(r) {
    const min = gameById(r.game).min;
    const live = r.seats.filter((x) => !x.gone);
    if (live.length < min) return;
    const need = r.seats.map((x, i) => (online(x) ? i : -1)).filter((i) => i >= 0);
    if (!need.length || !need.every((i) => r.again.includes(i))) return;
    // من انقطع ولم يرد لا يعطل البقية
    for (let i = r.seats.length - 1; i >= 0; i--) {
      const x = r.seats[i];
      if (x.bot || online(x) || live.length <= min) continue;
      const p = people.get(x.token);
      if (p) p.code = null;
      removeSeat(r, i);
    }
    if (r.seats.filter((x) => !x.gone).length >= min) start(r);
  }

  // ---------- الحلقة ----------
  function tick() {
    const now = Date.now();
    for (const r of [...rooms.values()]) {
      const anyone = humans(r).some(online);
      if (anyone) r.at = Math.max(r.at, now - 1000);
      else if (now - r.at > T.roomIdle) {
        for (const x of humans(r)) if (people.get(x.token)) people.get(x.token).code = null;
        drop(r);
        continue;
      }
      if (r.phase === "lobby") {
        let gone = false;
        for (let i = r.seats.length - 1; i >= 0; i--) {
          const x = r.seats[i];
          const p = people.get(x.token);
          if (x.bot || online(x) || now - (p?.offAt || r.at) < (r.kind === "public" ? T.publicDrop : T.privateDrop) * speed) continue;
          if (p) p.code = null;
          removeSeat(r, i);
          gone = true;
        }
        if (!humans(r).length) {
          drop(r);
          continue;
        }
        if (gone) sync(r);
        if (r.waitUntil && now >= r.waitUntil) {
          if (r.seats.length >= gameById(r.game).min) start(r);
          else {
            r.waitUntil = null;
            r.expired = true;
            sync(r);
          }
        }
        continue;
      }
      if (r.phase !== "playing" || !anyone) continue;
      const g = LOGIC[r.game];
      if (g.tick) {
        const s = structuredClone(r.state);
        if (g.tick(s, now)) {
          r.state = s;
          sync(r);
        }
      }
      const i = g.turn(r.state);
      const seat = r.seats[i];
      if (seat.bot || seat.auto) {
        if (now >= r.botAt) autoAct(r, i, false);
        continue;
      }
      const p = people.get(seat.token);
      if (r.kind !== "bot" && !online(seat) && now - Math.max(p?.offAt || 0, r.turnAt) > T.takeover * speed) {
        seat.auto = true;
        sync(r);
      } else if (r.turnEndsAt && now >= r.turnEndsAt + 700) {
        seat.afk++;
        if (seat.afk >= 2) seat.auto = true;
        autoAct(r, i, true);
      }
    }
    for (const [k, p] of people) if (!p.socks.size && !p.code && now - p.offAt > 10 * MIN) people.delete(k);
  }

  /** الاسم والصورة الجديدان يظهران في الصالة فوراً، وأثناء اللعب الصورة فقط */
  function reseat(p) {
    const r = roomOf(p);
    const x = r?.seats[seatOf(r, p)];
    if (!x) return;
    x.av = p.av;
    x.acc = p.acc;
    if (r.phase === "lobby") {
      x.name = p.name;
      for (let k = 2; r.seats.some((y) => y !== x && y.name === x.name); k++) x.name = `${p.name} ${k}`;
    }
    sync(r);
  }
  function refresh(acc) {
    for (const p of people.values())
      if (p.acc === acc) {
        pull(p);
        reseat(p);
      }
  }

  // ---------- الرسائل ----------
  const isHost = (r, i) => r.host === i;
  const handlers = {
    name(p, m) {
      const name = cleanName(m.name);
      if (!store) p.name = name;
      else if (p.acc) store.setName(p.acc, name);
      else p.acc = store.ensure(p.device, name).id;
      if (store) return refresh(p.acc);
      reseat(p);
    },
    lobby(p, m, ws) {
      ws.lobby = !!m.on;
      if (ws.lobby) send(ws, lobbyMsg());
    },
    create(p, m) {
      const meta = gameById(m.game);
      if (!meta || !["bot", "private"].includes(m.kind) || (m.kind === "bot" && !meta.bots) || meta.external) return;
      leave(p);
      const r = openRoom(p, m);
      if (m.kind === "bot") {
        addBots(r, r.size);
        start(r);
      } else sync(r);
    },
    quick(p, m) {
      if (gameById(m.game)) quick(p, m);
    },
    open(p, m) {
      if (!gameById(m.game)) return;
      leave(p);
      sync(openRoom(p, { ...m, kind: "public" }));
    },
    join: (p, m) => join(p, String(m.code || "")),
    leave(p) {
      leave(p);
      tell(p, { t: "left" });
    },
    settings(p, m) {
      const r = roomOf(p);
      if (!r || r.phase !== "lobby" || r.kind !== "private" || !isHost(r, seatOf(r, p))) return;
      const meta = gameById(r.game);
      if (meta.sizes.includes(m.size) && m.size >= r.seats.length) r.size = m.size;
      if (typeof m.teams === "boolean") r.opts.teams = m.teams;
      if (LEVELS.some((x) => x.id === m.level)) r.level = m.level;
      sync(r);
    },
    /** بدء مبكر من المنشئ. fill = يكمل المقاعد الناقصة بالكمبيوتر */
    start(p, m) {
      const r = roomOf(p);
      if (!r || r.phase !== "lobby" || !isHost(r, seatOf(r, p))) return;
      const meta = gameById(r.game);
      if (m.fill && meta.bots) addBots(r, r.size);
      if (r.seats.length < meta.min) return say(p, "تحتاج {0} لاعبين على الأقل", "error", [meta.min]);
      start(r);
    },
    /** انتهى المؤقت قبل اكتمال الحد الأدنى: انتظار من جديد */
    wait(p) {
      const r = roomOf(p);
      if (!r || r.phase !== "lobby" || r.kind !== "public" || !isHost(r, seatOf(r, p))) return;
      r.expired = false;
      r.waitUntil = Date.now() + 60e3 * speed;
      sync(r);
    },
    kick(p, m) {
      const r = roomOf(p);
      const i = r ? seatOf(r, p) : -1;
      if (!r || r.phase !== "lobby" || r.kind !== "private" || !isHost(r, i) || !r.seats[m.seat] || m.seat === i) return;
      const q = people.get(r.seats[m.seat].token);
      removeSeat(r, m.seat);
      if (q) {
        q.code = null;
        tell(q, { t: "left" });
        say(q, "أخرجك منشئ الغرفة", "info");
      }
      sync(r);
    },
    act(p, m) {
      const r = roomOf(p);
      if (!r || r.phase !== "playing" || !m.a || typeof m.a !== "object") return;
      const i = seatOf(r, p);
      if (i < 0) return;
      const seat = r.seats[i];
      seat.afk = 0;
      seat.auto = false;
      act(r, i, m.a);
    },
    /** رجعت بعد ما كان الكمبيوتر يلعب عني */
    back(p) {
      const r = roomOf(p);
      const x = r?.seats[seatOf(r, p)];
      if (!x?.auto) return;
      x.auto = false;
      x.afk = 0;
      if (LOGIC[r.game].turn(r.state) === seatOf(r, p)) nextTurn(r);
      sync(r);
    },
    again(p) {
      const r = roomOf(p);
      if (!r || r.phase !== "over") return;
      const i = seatOf(r, p);
      if (!r.again.includes(i)) r.again.push(i);
      checkAgain(r);
      if (r.phase === "over") sync(r);
    },
    /** غرفة خاصة: رجوع للصالة لدعوة لاعبين جدد */
    tolobby(p) {
      const r = roomOf(p);
      if (!r || r.phase !== "over" || r.kind !== "private" || !isHost(r, seatOf(r, p))) return;
      r.seats = r.seats.filter((x) => !x.bot);
      r.host = Math.max(0, seatOf(r, p));
      Object.assign(r, { phase: "lobby", state: null, over: null, again: [] });
      sync(r);
    },
    chat(p, m) {
      const r = roomOf(p);
      if (!r) return;
      const i = seatOf(r, p);
      const text = cleanText(m.text);
      if (!text || i < 0) return;
      if (r.kind === "public" && unsafe(text)) return say(p, "الروابط وأرقام الجوال ممنوعة في الشات");
      if (!chat.allow(p)) return;
      r.chatId = (r.chatId || 0) + 1;
      r.chat = [...r.chat, { id: r.chatId, tok: p.token, acc: p.acc ?? undefined, name: r.seats[i].name, text }].slice(-40);
      sync(r);
    },
    ...chat.handlers,
  };

  wss.on("connection", (ws) => {
    let p = null;
    let budget = 40;
    let last = Date.now();
    ws.on("message", (raw) => {
      const now = Date.now();
      budget = Math.min(40, budget + ((now - last) / 1000) * 15);
      last = now;
      if (--budget < 0) return;
      let m;
      try {
        m = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (!m || typeof m !== "object") return;
      if (m.t === "hello") {
        if (p || !/^[\w-]{16,64}$/.test(String(m.token))) return;
        p = people.get(m.token);
        if (!p) people.set(m.token, (p = { token: m.token, name: "لاعب", code: null, socks: new Set(), offAt: 0 }));
        p.socks.add(ws);
        if (store) {
          p.device = validToken(m.device) ? m.device : m.token;
          if (m.name) store.ensure(p.device, m.name);
          p.acc = null;
          pull(p);
          if (p.acc) store.seen(p.acc);
        } else if (m.name) p.name = cleanName(m.name);
        lobbyDirty = true;
        const r = roomOf(p);
        if (r) sync(r);
        else p.code = null;
        send(ws, { t: "ready", room: r ? { code: r.code, game: r.game } : null, phrases: PHRASES });
        chat.hello(p);
        return;
      }
      if (!p || !Object.hasOwn(handlers, m.t)) return;
      try {
        handlers[m.t](p, m, ws);
      } catch (e) {
        if (e instanceof GameError) {
          say(p, e.message, "error", e.args);
          const r = roomOf(p);
          if (r) sync(r);
        } else console.error("hub", m.t, e);
      }
    });
    const bye = () => {
      if (!p || !p.socks.delete(ws)) return;
      if (!p.socks.size) p.offAt = Date.now();
      lobbyDirty = true;
      const r = roomOf(p);
      if (!r) return;
      if (r.phase === "over") checkAgain(r);
      sync(r);
    };
    ws.on("close", bye);
    ws.on("error", bye);
  });

  // ---------- الحفظ ----------
  if (saved) {
    const now = Date.now();
    for (const [token, name, code, acc, av] of saved.people || []) people.set(token, { token, device: token, name, code, acc, av, socks: new Set(), offAt: now });
    for (const r of saved.rooms || []) {
      if (!LOGIC[r.game] && !gameById(r.game)?.external) continue;
      // نعطي الجميع وقتاً للرجوع بعد إعادة تشغيل الخادم
      r.at = r.turnAt = now;
      if (r.turnEndsAt) r.turnEndsAt = now + r.turnMs;
      if (r.waitUntil) r.waitUntil = Math.max(r.waitUntil, now + 15e3);
      rooms.set(r.code, r);
    }
  }
  const timers = [
    setInterval(tick, TICK * Math.min(1, speed)),
    setInterval(() => {
      if (!lobbyDirty) return;
      lobbyDirty = false;
      const data = JSON.stringify(lobbyMsg());
      for (const ws of wss.clients) if (ws.lobby && ws.readyState === 1) ws.send(data);
      chat.broadcast();
    }, 800),
  ];

  return {
    wss,
    rooms,
    refresh,
    reloadChat: chat.reload,
    /** حُذف الحساب: يغادر غرفته وتختفي رسائله عند الباقين */
    forget(acc) {
      for (const p of [...people.values()])
        if (p.acc === acc) {
          leave(p);
          Object.assign(p, { acc: null, name: "", av: undefined });
          pull(p);
        }
      chat.reload();
    },
    /** هذا الجهاز انتقل لحساب آخر */
    relink(device, acc, old) {
      for (const p of people.values())
        if (p.device === device || (old && p.acc === old && !store.account(old))) {
          p.acc = acc;
          pull(p);
          reseat(p);
        }
    },
    snapshot() {
      if (!changed) return null;
      changed = false;
      return { rooms: [...rooms.values()], people: [...people.values()].filter((p) => p.code).map((p) => [p.token, p.name, p.code, p.acc, p.av]) };
    },
    close() {
      timers.forEach(clearInterval);
      wss.close();
    },
  };
}
