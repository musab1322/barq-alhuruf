// شات الموقع: عام للجميع، وخاص بين لاعبين. الرسائل في قاعدة البيانات حتى تصل لمن رجع لاحقاً.
const PEOPLE_MAX = 100;

export const cleanText = (v) =>
  String(v || "")
    .replace(/[\p{Cc}<>]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);

const LINK = /https?:|www\.|[\w-]+\.(com|net|org|me|io|sa|ly|gg|co|app|link|info|site|xyz)(?![a-z])/i;
/** رابط أو رقم جوال: ممنوع مع من لا تعرفه، لأن فيه أطفالاً يلعبون */
export function unsafe(text) {
  const latin = text.replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
  return LINK.test(latin) || /\d{7,}/.test(latin.replace(/(?<=\d)[\s._\-()/]+(?=\d)/g, ""));
}

export function createChat({ store, people, wss, send, tell, say, roomOf }) {
  const of = (acc) => [...people.values()].filter((p) => p.acc === acc && p.socks.size);
  const social = (m) => {
    const data = JSON.stringify(m);
    for (const ws of wss.clients) if (ws.social && ws.readyState === 1) ws.send(data);
  };
  const all = () => ({ t: "all", list: store.chatAll() });
  const dms = (acc) => ({ t: "dms", list: store.threads(acc).map((x) => ({ ...x, on: of(x.id).length > 0 })), blocked: store.blocked(acc) });
  const sendDms = (acc) => of(acc).forEach((p) => tell(p, dms(acc)));

  /** المتصلون الآن، كل حساب مرة واحدة */
  function online() {
    const seen = new Map();
    for (const p of people.values()) {
      if (!p.acc || !p.socks.size) continue;
      const r = roomOf(p);
      if (!seen.get(p.acc)?.game) seen.set(p.acc, { id: p.acc, name: p.name, av: p.av, game: r?.phase === "playing" ? r.game : undefined });
    }
    return { t: "people", list: [...seen.values()].slice(0, PEOPLE_MAX) };
  }
  /** حد مشترك لكل أنواع الشات. يرجع false إذا مُنعت الرسالة */
  function allow(p) {
    if (store && p.acc && store.muted(p.acc)) return say(p, "أوقفت الإدارة الشات عن حسابك"), false;
    const now = Date.now();
    p.chats = (p.chats || []).filter((x) => now - x < 10000);
    if (p.chats.length >= 5) return say(p, "شوي شوي على الشات 🙂"), false;
    p.chats.push(now);
    return true;
  }

  const handlers = {
    /** فتح نافذة الشات أو إغلاقها */
    social(p, m, ws) {
      ws.social = !!m.on;
      if (!ws.social) return;
      send(ws, all());
      send(ws, online());
      if (p.acc) send(ws, dms(p.acc));
    },
    /** رسالة عامة، أو خاصة إذا فيها to */
    msg(p, m) {
      const text = cleanText(m.text);
      if (!text) return;
      if (!p.acc) return say(p, "اكتب اسمك أولاً");
      const to = m.to ? store.account(String(m.to)) : null;
      if (m.to && (!to || to.id === p.acc)) return;
      if (unsafe(text)) return say(p, "الروابط وأرقام الجوال ممنوعة في الشات");
      if (to && (store.isBlocked(to.id, p.acc) || store.isBlocked(p.acc, to.id))) return say(p, "ما تقدر تراسل هذا اللاعب");
      if (!allow(p)) return;
      const x = store.addChat(p.acc, to?.id ?? null, text);
      if (!to) return social({ t: "msg", m: x });
      store.readThread(p.acc, to.id);
      for (const acc of [p.acc, to.id]) {
        of(acc).forEach((q) => tell(q, { t: "msg", m: x }));
        sendDms(acc);
      }
    },
    thread(p, m) {
      const a = p.acc && store.account(String(m.with));
      if (!a || a.id === p.acc) return;
      store.readThread(p.acc, a.id);
      tell(p, { t: "thread", id: a.id, name: a.name, av: a.avatar, list: store.thread(p.acc, a.id) });
      sendDms(p.acc);
    },
    read(p, m) {
      if (!p.acc || !m.with) return;
      store.readThread(p.acc, String(m.with));
      sendDms(p.acc);
    },
    block(p, m) {
      const a = p.acc && store.account(String(m.id));
      if (!a || a.id === p.acc) return;
      store.block(p.acc, a.id, !!m.on);
      sendDms(p.acc);
    },
    /** تبليغ عن رسالة: تصل لوحة الإدارة مع صاحبها */
    flag(p, m) {
      if (!p.acc) return;
      let x;
      if (m.room) {
        const y = roomOf(p)?.chat.find((k) => k.id === m.id);
        if (y?.acc) x = { from: y.acc, name: y.name, text: y.text };
      } else x = store.chatFor(p.acc, Number(m.id) || 0);
      if (!x || x.from === p.acc) return;
      const now = Date.now();
      p.flags = (p.flags || []).filter((f) => now - f < 3600e3);
      if (p.flags.length >= 6) return say(p, "وصلتنا بلاغاتك، نراجعها قريباً", "info");
      p.flags.push(now);
      store.addReport({ account: p.acc, name: p.name, type: "bug", text: `بلاغ شات عن «${x.name}»:\n${x.text}`, page: `chat:${x.from}`, agent: "" });
      say(p, "وصل بلاغك، شكراً لك", "success");
    },
  };
  return {
    handlers: store ? handlers : {},
    allow,
    broadcast: () => social(online()),
    /** بعد الدخول */
    hello: (p) => store && p.acc && tell(p, dms(p.acc)),
    /** بعد منع لاعب من الشات تختفي رسائله العامة */
    reload: () => social(all()),
  };
}
