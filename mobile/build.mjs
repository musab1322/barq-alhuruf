// يبني صفحات الموقع ملفات ثابتة ويضعها داخل التطبيق (mobile/dist)، ثم يحدّث مشروعي أندرويد وآيفون
import { execSync } from "node:child_process";
import { cpSync, rmSync } from "node:fs";

// ارفعه مع كل نسخة ترفعها للمتاجر. الخادم يقارنه بـ MIN_APP في server/api.mjs
const APP_VERSION = "1";
const SITE = process.env.NAWA_URL || "https://barq-alhuruf-cvst5j.cranl.net";

const here = import.meta.dirname;
const run = (cmd, cwd, env = {}) => execSync(cmd, { cwd, stdio: "inherit", env: { ...process.env, ...env } });
run("npx next build", `${here}/..`, { NAWA_APP: "1", NEXT_PUBLIC_SITE: SITE, NEXT_PUBLIC_APP_VERSION: APP_VERSION });
rmSync(`${here}/dist`, { recursive: true, force: true });
cpSync(`${here}/../.next-app`, `${here}/dist`, { recursive: true });
// لوحة الإدارة للموقع فقط
for (const x of ["admin", "admin.html", "admin.txt"]) rmSync(`${here}/dist/${x}`, { recursive: true, force: true });
cpSync(`${here}/www`, `${here}/dist`, { recursive: true });
run("npx cap sync", here);
