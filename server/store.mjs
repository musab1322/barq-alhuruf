// التخزين الدائم: حسابات، نقاط، بلاغات. SQLite مدمجة في Node، وملفات الصور والفيديو بجانبها داخل DATA_DIR.
import { createHash, randomBytes, randomInt } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DAILY_CAP, periodStart } from "../games/points.mjs";

const MIN = 60e3;
const hash = (t) => createHash("sha256").update(t).digest("hex");
export const newId = (n = 9) => randomBytes(n).toString("base64url");
export const validToken = (t) => typeof t === "string" && /^[\w-]{16,64}$/.test(t);
export const cleanName = (n) =>
  String(n || "")
    .replace(/[\p{C}<>]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 16);

export function createStore(dir) {
  mkdirSync(join(dir, "avatars"), { recursive: true });
  mkdirSync(join(dir, "reports"), { recursive: true });
  const db = new DatabaseSync(join(dir, "nawa.db"));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, avatar TEXT NOT NULL DEFAULT 'p:0', at INTEGER NOT NULL, seen INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS devices (token TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS devices_account ON devices(account);
    CREATE TABLE IF NOT EXISTS moves (code TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, until INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS scores (id INTEGER PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, game TEXT NOT NULL, kind TEXT NOT NULL, pts INTEGER NOT NULL, at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS scores_at ON scores(at, account, pts);
    CREATE INDEX IF NOT EXISTS scores_account ON scores(account, at);
    CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY, account TEXT, name TEXT NOT NULL, type TEXT NOT NULL, text TEXT NOT NULL, page TEXT NOT NULL, agent TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', reply TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS reports_account ON reports(account);
    CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, report INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE, mime TEXT NOT NULL, size INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0);
  `);
  const cache = new Map();
  const q = (sql) => {
    let s = cache.get(sql);
    if (!s) cache.set(sql, (s = db.prepare(sql)));
    return s;
  };
  const tx = (f) => {
    db.exec("BEGIN IMMEDIATE");
    try {
      const r = f();
      db.exec("COMMIT");
      return r;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  };
  const avatarPath = (av) => join(dir, "avatars", av.slice(2));
  const dropAvatar = (av) => av?.startsWith("u:") && rmSync(avatarPath(av), { force: true });
  const account = (id) => (id ? q("SELECT id, name, avatar FROM accounts WHERE id = ?").get(id) : undefined);
  const points = (id, since = 0) => q("SELECT COALESCE(SUM(pts), 0) p FROM scores WHERE account = ? AND at >= ?").get(id, since).p;

  return {
    dir,
    db,
    account,
    points,
    byToken: (token) => (validToken(token) ? q("SELECT a.id, a.name, a.avatar FROM devices d JOIN accounts a ON a.id = d.account WHERE d.token = ?").get(hash(token)) : undefined),
    /** ينشئ حساباً لهذا الجهاز إذا لم يكن له حساب */
    ensure(token, name) {
      const a = this.byToken(token);
      if (a) return a;
      const id = newId();
      const now = Date.now();
      tx(() => {
        q("INSERT INTO accounts (id, name, avatar, at, seen) VALUES (?, ?, ?, ?, ?)").run(id, cleanName(name) || "لاعب", `p:${randomInt(12)}`, now, now);
        q("INSERT INTO devices (token, account, at) VALUES (?, ?, ?)").run(hash(token), id, now);
      });
      return account(id);
    },
    seen: (id) => q("UPDATE accounts SET seen = ? WHERE id = ?").run(Date.now(), id),
    setName: (id, name) => cleanName(name) && q("UPDATE accounts SET name = ? WHERE id = ?").run(cleanName(name), id),
    setAvatar(id, avatar) {
      const old = account(id)?.avatar;
      q("UPDATE accounts SET avatar = ? WHERE id = ?").run(avatar, id);
      if (old !== avatar) dropAvatar(old);
    },
    avatarPath,

    // ---------- نقل الحساب ----------
    moveCode(id) {
      q("DELETE FROM moves WHERE account = ? OR until < ?").run(id, Date.now());
      let code;
      do code = String(randomInt(1e7, 1e8));
      while (q("SELECT 1 FROM moves WHERE code = ?").get(code));
      const until = Date.now() + 10 * MIN;
      q("INSERT INTO moves (code, account, until) VALUES (?, ?, ?)").run(code, id, until);
      return { code, until };
    },
    /** يربط هذا الجهاز بالحساب صاحب الرمز. نقاط الحساب السابق للجهاز تنضم إليه */
    useMove(token, code) {
      return tx(() => {
        const m = q("SELECT account FROM moves WHERE code = ? AND until >= ?").get(code, Date.now());
        if (!m) return null;
        q("DELETE FROM moves WHERE code = ?").run(code);
        const t = hash(token);
        const old = q("SELECT account FROM devices WHERE token = ?").get(t)?.account;
        q("INSERT INTO devices (token, account, at) VALUES (?, ?, ?) ON CONFLICT(token) DO UPDATE SET account = excluded.account").run(t, m.account, Date.now());
        if (old && old !== m.account && !q("SELECT 1 FROM devices WHERE account = ?").get(old)) {
          q("UPDATE scores SET account = ? WHERE account = ?").run(m.account, old);
          q("UPDATE reports SET account = ? WHERE account = ?").run(m.account, old);
          dropAvatar(account(old).avatar);
          q("DELETE FROM accounts WHERE id = ?").run(old);
        }
        return { ...account(m.account), old };
      });
    },

    // ---------- النقاط ----------
    /** يرجع النقاط المضافة فعلاً بعد تطبيق الحد اليومي */
    addScore(id, game, kind, pts) {
      if (!account(id)) return 0;
      const cap = DAILY_CAP[kind];
      if (cap) pts = Math.min(pts, cap - q("SELECT COALESCE(SUM(pts), 0) p FROM scores WHERE account = ? AND at >= ? AND kind = ?").get(id, periodStart("day"), kind).p);
      if (pts <= 0) return 0;
      q("INSERT INTO scores (account, game, kind, pts, at) VALUES (?, ?, ?, ?, ?)").run(id, game, kind, pts, Date.now());
      return pts;
    },
    top(period, me) {
      const since = periodStart(period);
      const list = q("SELECT a.id, a.name, a.avatar, SUM(s.pts) pts, COUNT(*) wins FROM scores s JOIN accounts a ON a.id = s.account WHERE s.at >= ? GROUP BY s.account ORDER BY pts DESC, MAX(s.at) LIMIT 50").all(since);
      let mine = null;
      if (me) {
        const pts = points(me, since);
        const rank = pts ? q("SELECT COUNT(*) c FROM (SELECT SUM(pts) p FROM scores WHERE at >= ? GROUP BY account HAVING p > ?)").get(since, pts).c + 1 : null;
        mine = { pts, rank };
      }
      return { list, mine };
    },

    // ---------- البلاغات ----------
    addReport: (r) => Number(q("INSERT INTO reports (account, name, type, text, page, agent, at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(r.account, r.name, r.type, r.text, r.page, r.agent, Date.now()).lastInsertRowid),
    report: (id) => q("SELECT * FROM reports WHERE id = ?").get(id),
    myReports: (acc) => q("SELECT id, type, text, status, reply, at, (SELECT COUNT(*) FROM files f WHERE f.report = r.id AND f.done = 1) files FROM reports r WHERE account = ? ORDER BY id DESC LIMIT 30").all(acc),
    reports(status) {
      const rows = q("SELECT * FROM reports WHERE (? = 'all' OR status = ?) ORDER BY id DESC LIMIT 200").all(status, status);
      return rows.map((r) => ({ ...r, files: q("SELECT id, mime, size FROM files WHERE report = ? AND done = 1").all(r.id) }));
    },
    reportCounts: () => Object.fromEntries(q("SELECT status, COUNT(*) c FROM reports GROUP BY status").all().map((r) => [r.status, r.c])),
    updateReport: (id, status, reply) => q("UPDATE reports SET status = ?, reply = ? WHERE id = ?").run(status, reply, id),
    deleteReport(id) {
      for (const f of q("SELECT id FROM files WHERE report = ?").all(id)) rmSync(join(dir, "reports", f.id), { force: true });
      q("DELETE FROM reports WHERE id = ?").run(id);
    },
    addFile: (id, report, mime, size) => q("INSERT INTO files (id, report, mime, size) VALUES (?, ?, ?, ?)").run(id, report, mime, size),
    file: (id) => q("SELECT * FROM files WHERE id = ?").get(id),
    fileCount: (report) => q("SELECT COUNT(*) c FROM files WHERE report = ?").get(report).c,
    fileDone: (id, mime) => q("UPDATE files SET done = 1, mime = ? WHERE id = ?").run(mime, id),
    dropFile(id) {
      rmSync(join(dir, "reports", id), { force: true });
      q("DELETE FROM files WHERE id = ?").run(id);
    },
    filePath: (id) => join(dir, "reports", id),
    mediaBytes: () => q("SELECT COALESCE(SUM(size), 0) b FROM files").get().b,

    // ---------- إدارة ----------
    players: (find) =>
      q("SELECT a.id, a.name, a.avatar, a.seen, COALESCE((SELECT SUM(pts) FROM scores WHERE account = a.id), 0) pts FROM accounts a WHERE instr(a.name, ?) > 0 OR ? = '' ORDER BY substr(a.avatar, 1, 1) = 'u' DESC, a.seen DESC LIMIT 60").all(find, find),
    /** حذف رفع لم يكتمل، ورموز منتهية */
    sweep() {
      const old = Date.now() - 60 * MIN;
      for (const f of q("SELECT f.id FROM files f JOIN reports r ON r.id = f.report WHERE f.done = 0 AND r.at < ?").all(old)) this.dropFile(f.id);
      q("DELETE FROM moves WHERE until < ?").run(Date.now());
    },
    close: () => db.close(),
  };
}
