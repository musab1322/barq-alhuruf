// الانتقال لنطاق جديد دون أن يفقد أحد حسابه. معطّل حتى يوضع NEW_SITE في الاستضافة.
// الحساب محفوظ في متصفح اللاعب على النطاق القديم فقط، فصفحة على القديم ترسله إلى /n/arrive على الجديد.
// يبقى القديم يخدم /n/ و/ws و/hub: الصفحات المفتوحة ونسخ التطبيق القديمة لا تنقطع.
import { validToken } from "./store.mjs";

const OLD = "https://barq-alhuruf-cvst5j.cranl.net";
/** ما يُنقل من التخزين المحلي */
const KEYS = ["nawa_token", "insan_name", "nawa_avatar", "insan_rooms", "nawa_stats", "nawa_lang", "nawa_theme", "nawa_mute"];

const origin = (v) => {
  try {
    return v ? new URL(v).origin : "";
  } catch {
    return "";
  }
};
const js = (v) => JSON.stringify(v).replace(/</g, "\\u003c");
const page = (script) => `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>ألعاب نوى</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;background:#08302e;color:#fff;font:700 20px system-ui,sans-serif;text-align:center}</style></head><body><p>لحظة، ننقلك لعنوان ألعاب نوى الجديد…</p><script>${script}</script></body></html>`;
const send = (res, script) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "origin" });
  res.end(page(script));
};

export function createMove({ to, from = OLD }) {
  const NEW = origin(to);
  const old = origin(from);
  if (!NEW || NEW === old) return { leave: () => false, arrive: null };

  // nawa_here: العنوان الجديد لا يفتح عند هذا اللاعب (شهادة أو DNS)، فيكمل على القديم ونحاول بعد 10 دقائق
  const LEAVE = `(async function(){
var to=${js(NEW)},go=location.pathname+location.search+location.hash;
function stay(){document.cookie="nawa_here=1;path=/;max-age=600;samesite=lax";if(/nawa_here=1/.test(document.cookie))location.reload();else location.replace(to+go)}
if(location.origin===to)return stay();
try{await fetch(to+"/healthz",{mode:"no-cors",cache:"no-store",signal:AbortSignal.timeout(6000)})}catch(e){return stay()}
var d={};
try{${js(KEYS)}.forEach(function(k){var v=localStorage.getItem(k);if(v!==null)d[k]=v})}catch(e){}
if(!d.nawa_token)try{d.nawa_token=(await(await fetch("/n/session",{method:"POST",body:"{}",signal:AbortSignal.timeout(6000)})).json()).token}catch(e){}
var f=document.createElement("form");f.method="POST";f.action=to+"/n/arrive";
[["data",JSON.stringify(d)],["go",go]].forEach(function(x){var i=document.createElement("input");i.type="hidden";i.name=x[0];i.value=x[1];f.append(i)});
document.body.append(f);f.submit()})()`;

  return {
    /** فتح صفحة على العنوان القديم */
    leave(req, res) {
      const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
      if (req.method !== "GET" || host !== new URL(old).host || !/text\/html/.test(req.headers.accept || "") || /nawa_here=1/.test(req.headers.cookie || "") || /^\/(n|_next|api|\.well-known)\/|^\/healthz/.test(req.url)) return false;
      send(res, LEAVE);
      return true;
    },
    /** POST /n/arrive. ترويسة Origin يضعها المتصفح، فلا يقدر رابط من غيرنا أن يُدخل لاعباً في حساب شخص آخر */
    arrive(req, res, body) {
      const q = new URLSearchParams(body);
      let d = {};
      try {
        d = JSON.parse(q.get("data")) || {};
      } catch {}
      const keep = req.headers.origin === old ? Object.fromEntries(KEYS.filter((k) => typeof d[k] === "string").map((k) => [k, d[k]])) : {};
      const token = validToken(keep.nawa_token) ? keep.nawa_token : "";
      delete keep.nawa_token;
      const path = URL.parse(q.get("go") || "/", NEW);
      const go = path?.origin === NEW ? path.pathname + path.search + path.hash : "/";
      // من له حساب على العنوان الجديد يبقى عليه
      send(res, `(async function(){
var d=${js(keep)},t=${js(token)},go=${js(go)};
try{var mine=localStorage.getItem("nawa_token"),s=null;
if(t&&mine&&mine!==t)s=await(await fetch("/n/session",{method:"POST",body:JSON.stringify({token:mine}),signal:AbortSignal.timeout(6000)})).json();
if(t&&!(s&&s.me)){localStorage.setItem("nawa_token",t);["insan_name","nawa_avatar"].forEach(function(k){if(d[k])localStorage.setItem(k,d[k])})}
for(var k in d)if(localStorage.getItem(k)===null)localStorage.setItem(k,d[k])}catch(e){}
location.replace(go)})()`);
    },
  };
}
