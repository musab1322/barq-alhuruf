// حفظ الغرف على القرص حتى تصمد عند إعادة تشغيل الخادم. DATA_DIR يُضبط على مجلد دائم في الاستضافة إن وجد.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.env.DATA_DIR || join(process.cwd(), ".data");
const file = join(dir, "rooms.json");

export function load() {
  try {
    const d = JSON.parse(readFileSync(file, "utf8"));
    return Date.now() - d.at < 30 * 60e3 ? d : null;
  } catch {
    return null;
  }
}
export function autosave(hub) {
  let warned = false;
  const save = () => {
    try {
      const d = hub.snapshot();
      if (!d) return;
      mkdirSync(dir, { recursive: true });
      writeFileSync(file + ".tmp", JSON.stringify({ at: Date.now(), ...d }), { mode: 0o600 });
      renameSync(file + ".tmp", file);
    } catch (e) {
      if (!warned) console.error("تعذر حفظ الغرف:", e.message);
      warned = true;
    }
  };
  setInterval(save, 5000).unref();
  for (const sig of ["SIGTERM", "SIGINT"])
    process.once(sig, () => {
      save();
      process.exit(0);
    });
}
