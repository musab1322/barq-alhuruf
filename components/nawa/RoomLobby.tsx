"use client";
import { Bot, Copy, Crown, Hourglass, LogOut, MessageCircle, Play, Share2, X } from "lucide-react";
import { type NawaClient, roomPath, useCountdown } from "@/lib/nawa/client";
import { countText } from "@/lib/nawa/games";
import type { GameMeta, Room } from "@/lib/nawa/types";
import Avatar from "./Avatar";
import { Choice } from "./GamePage";
import { t } from "@/lib/nawa/i18n";
import { site } from "@/lib/nawa/site";

/** صالة الانتظار الموحدة: غرفة خاصة أو مطابقة مع مجهولين */
export default function RoomLobby({ c, room, g }: { c: NawaClient; room: Room; g: GameMeta }) {
  const host = room.host === room.you;
  const pub = room.kind === "public";
  const left = useCountdown(c, room.waitUntil);
  const n = room.seats.length;
  const url = typeof window === "undefined" ? "" : site() + roomPath(room.game, room.code);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      c.toast(t("تم نسخ الرابط"), "success");
    } catch {
      c.toast(t("انسخ الرمز: {0}", room.code));
    }
  };
  const canStart = n >= g.min;
  return (
    <div className="nw-panel space-y-5">
      {pub ? (
        <div className="text-center" aria-live="polite">
          <h2 className="text-2xl font-black">{room.expired ? t("ما وصل عدد كافٍ للحين") : room.size === 2 ? t("نبحث لك عن خصم…") : t("{0} من {1} وصلوا", n, room.size)}</h2>
          {left !== null && (
            <>
              <p className="mt-1 text-soft">{canStart ? t("تبدأ اللعبة خلال") : t("ننتظر")}</p>
              <p className="font-display text-6xl leading-none tabular-nums text-accent" dir="ltr">
                {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
              </p>
            </>
          )}
          {room.expired && <p className="mt-1 text-soft">{t("غرفتك مفتوحة، وأول ما يدخل أحد تبدأ اللعبة.")}</p>}
        </div>
      ) : (
        <div className="text-center">
          <h2 className="font-bold text-soft">{t("رمز الغرفة")}</h2>
          <p className="font-display text-6xl leading-none tracking-wider text-accent" dir="ltr">
            {room.code}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="nw-btn nw-line flex-1" onClick={copy}>
              <Copy className="h-5 w-5" aria-hidden />{" "}{t("نسخ الرابط")}
            </button>
            {typeof navigator !== "undefined" && "share" in navigator && (
              <button className="nw-btn nw-line flex-1" onClick={() => navigator.share({ title: t("{0} | ألعاب نوى", t(g.name)), text: t("تعال العب معي {0}! رمز الغرفة {1}", t(g.name), room.code), url }).catch(() => {})}>
                <Share2 className="h-5 w-5" aria-hidden />{" "}{t("مشاركة")}
              </button>
            )}
          </div>
        </div>
      )}

      <ul className="grid gap-2 sm:grid-cols-2" aria-label={t("اللاعبون")}>
        {Array.from({ length: room.size }, (_, i) => {
          const x = room.seats[i];
          return x ? (
            <li key={i} className="flex min-h-13 items-center gap-2 rounded-xl bg-field px-4 font-bold ring-2 ring-line">
              <span className={`h-2.5 w-2.5 rounded-full ${x.on ? "bg-emerald-600" : "bg-slate-300"}`} />
              {x.av && <Avatar av={x.av} />}
              <span className="truncate">{x.name}</span>
              {i === room.you && <span className="text-sm font-medium text-soft">{t("أنت")}</span>}
              {i === room.host && <Crown className="h-4 w-4 text-gold-deep" aria-label={t("منشئ الغرفة")} />}
              {!x.on && <span className="text-sm font-medium text-soft">{t("غير متصل")}</span>}
              {x.acc && i !== room.you && (
                <button className="ms-auto grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-lg text-accent hover:bg-line" aria-label={t("تحدث مع {0}", x.name)} onClick={() => c.openThread(x.acc!)}>
                  <MessageCircle className="h-5 w-5" aria-hidden />
                </button>
              )}
              {host && !pub && i !== room.you && (
                <button className="grid h-11 w-11 cursor-pointer place-items-center rounded-lg text-soft hover:bg-bad/10 hover:text-bad" aria-label={t("إخراج {0}", x.name)} onClick={() => c.send({ t: "kick", seat: i })}>
                  <X className="h-5 w-5" aria-hidden />
                </button>
              )}
            </li>
          ) : (
            <li key={i} className="flex min-h-13 items-center gap-2 rounded-xl border-2 border-dashed border-line px-4 text-soft">
              <Hourglass className="h-4 w-4" aria-hidden />{" "}{t("مقعد فارغ")}
            </li>
          );
        })}
      </ul>

      {host && !pub && g.sizes.length > 1 && (
        <Choice label={t("عدد اللاعبين")} value={room.size} onChange={(size) => c.send({ t: "settings", size })} options={g.sizes.filter((x) => x >= n).map((x) => ({ id: x, name: String(x) }))} />
      )}
      {!pub && !!g.options?.length && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-bold">
          <input type="checkbox" className="h-6 w-6 accent-pick" disabled={!host} checked={room.opts.teams} onChange={(e) => c.send({ t: "settings", teams: e.target.checked })} />
          {t("لعب بالشراكة إذا صرنا 4 أو 6")}
        </label>
      )}

      {host ? (
        <div className="space-y-2">
          {(canStart || !pub) && (
            <button className="nw-btn nw-gold w-full text-xl" disabled={!canStart} onClick={() => c.send({ t: "start" })}>
              <Play className="h-5 w-5 rtl:-scale-x-100" aria-hidden /> {pub ? t("ابدأ الآن") : canStart ? t("ابدأ اللعبة ({0})", countText(n)) : t("ننتظر دخول صاحبك")}
            </button>
          )}
          {room.expired && (
            <button className="nw-btn nw-gold w-full" onClick={() => c.send({ t: "wait" })}>
              {t("انتظر دقيقة ثانية")}
            </button>
          )}
          {g.bots && n < room.size && (
            <button className="nw-btn nw-line w-full" onClick={() => c.send({ t: "start", fill: true })}>
              <Bot className="h-5 w-5" aria-hidden /> {n === 1 ? t("العب ضد الكمبيوتر بدل الانتظار") : t("كمّل المقاعد بالكمبيوتر وابدأ")}
            </button>
          )}
        </div>
      ) : (
        <p className="text-center text-soft">{pub ? t("تبدأ تلقائياً عند اكتمال العدد أو انتهاء الوقت.") : t("ننتظر {0} يبدأ اللعبة…", room.seats[room.host]?.name)}</p>
      )}
      <button className="nw-btn w-full text-bad hover:bg-bad/10" onClick={() => c.leave()}>
        <LogOut className="h-5 w-5" aria-hidden /> {pub ? t("إلغاء البحث") : t("مغادرة الغرفة")}
      </button>
    </div>
  );
}
