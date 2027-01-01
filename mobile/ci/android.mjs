// يشغّل التطبيق في محاكي أندرويد ويتحقق من ربطه بالموقع. يتصل بالصفحة عبر أدوات المطور (نسخة debug فقط)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const APP = "com.nawagames.app";
const adb = (...a) => execFileSync("adb", a, { encoding: "buffer", maxBuffer: 64e6 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync("shots", { recursive: true });
const shot = (n) => writeFileSync(`shots/android-${n}.png`, adb("exec-out", "screencap", "-p"));
async function until(what, f, tries = 40) {
  for (let i = 0; i < tries; i++) {
    const v = await Promise.resolve().then(f).catch(() => null);
    if (v) return v;
    await sleep(1000);
  }
  shot("failed");
  throw new Error(`لم يحدث: ${what}`);
}
let id = 0;
/** ينفذ نصاً داخل صفحة التطبيق */
async function js(expression) {
  const pid = adb("shell", "pidof", APP).toString().trim();
  adb("forward", "tcp:9333", `localabstract:webview_devtools_remote_${pid}`);
  const page = (await (await fetch("http://127.0.0.1:9333/json")).json()).find((x) => x.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, no) => ((ws.onopen = ok), (ws.onerror = no)));
  const out = new Promise((ok) => (ws.onmessage = (e) => ok(JSON.parse(e.data))));
  ws.send(JSON.stringify({ id: ++id, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } }));
  const r = await Promise.race([out, sleep(8000)]);
  ws.close();
  if (r?.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description);
  return r?.result?.result?.value;
}
const click = (text) => js(`(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.offsetParent && x.innerText.trim().startsWith(${JSON.stringify(text)})); b?.click(); return !!b; })()`);
const back = () => adb("shell", "input", "keyevent", "4");
const front = () => adb("shell", "dumpsys", "activity", "activities").toString().split("\n").some((l) => /topResumedActivity|mResumedActivity/.test(l) && l.includes(APP));

adb("install", "-r", process.argv[2]);
adb("shell", "am", "start", "-n", `${APP}/.MainActivity`);
await until("فتح الرئيسية", () => js(`document.documentElement.dataset.native === "" && document.body.innerText.includes("اختر لعبتك")`), 90);
await sleep(2000);
shot("home");
console.log("webview", await js("navigator.userAgent"));
assert.equal(await js("typeof navigator.share"), "function", "المشاركة");
assert.ok(await js(`location.hostname === "localhost"`), "الصفحات من داخل التطبيق");
console.log("insets", await js(`getComputedStyle(document.querySelector(".nw")).padding`));

await js(`location.href = "/play/xo"`);
await until("صفحة إكس أو", () => js(`!!document.querySelector("#name, input[autocomplete=nickname]")`));
await js(`(() => { const i = document.querySelector("#name, input[autocomplete=nickname]"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, "تجربة"); i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
await until("بدء اللعب", () => click("ابدأ اللعب"));
await until("الطاولة", () => js(`!!document.querySelector(".nw-table")`));
await sleep(1500);
shot("game");
back();
await until("زر الرجوع يسأل أثناء اللعب", () => js(`!!document.querySelector("dialog[open]")`), 10);
await sleep(1000);
shot("back");
back();
await until("زر الرجوع يغلق السؤال", () => js(`!document.querySelector("dialog[open]")`), 10);
await js(`location.href = "/"`);
await until("الرئيسية", () => js(`location.pathname === "/" && document.body.innerText.includes("اختر لعبتك")`));
await sleep(1500);
back();
await until("زر الرجوع من الرئيسية يصغّر التطبيق", () => !front(), 10);

// بدون إنترنت: الصفحات داخل التطبيق فتفتح، وتخبر اللاعب بالانقطاع
adb("shell", "am", "force-stop", APP);
adb("shell", "svc", "wifi", "disable");
adb("shell", "svc", "data", "disable");
process.kill(Number(process.env.SERVER_PID));
await sleep(3000);
adb("shell", "am", "start", "-n", `${APP}/.MainActivity`);
await until("الرئيسية بدون إنترنت", () => js(`document.body.innerText.includes("اختر لعبتك") && document.body.innerText.includes("انقطع الاتصال")`));
assert.ok(await js(`document.fonts.check("20px Lalezar", "ن")`), "الخط محفوظ داخل التطبيق");
shot("offline");
console.log("نجحت كل الخطوات");
