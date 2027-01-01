import { sounds } from "@/lib/sound";
import type { GameEvent, Room } from "./types";
import { t } from "./i18n";

/** يحوّل أحداث اللعبة إلى صوت وتنبيه قصير. التنبيه النصي للأحداث المهمة فقط */
export function playEvent(room: Room, e: GameEvent): string | null {
  const name = (i?: number) => (i === undefined ? "" : i === room.you ? t("أنت") : room.seats[i]?.name || t("لاعب"));
  const me = (i?: number) => i === room.you;
  switch (e.t) {
    case "put":
      sounds.place();
      return null;
    case "drop":
      sounds.drop();
      return null;
    case "play":
    case "draw":
    case "discard":
    case "deal":
      sounds.card();
      return null;
    case "meld":
      sounds.home();
      return me(e.seat) ? null : t("{0} نزّل {1} من قطعه", name(e.seat), e.k);
    case "pass":
      return me(e.seat) ? null : t("{0} مرر الدور", name(e.seat));
    case "roll":
      sounds.dice();
      return null;
    case "exit":
    case "move":
      sounds.place();
      return null;
    case "home":
      sounds.home();
      return null;
    case "swap":
      sounds.card();
      return t("{0} بدّل حجراً بالولد", name(e.seat));
    case "kill":
      sounds.hit();
      return me(e.seat) ? t("{0} قتل لك حجراً 💥", name(e.by)) : me(e.by) ? t("قتلت حجر {0} 💥", name(e.seat)) : null;
    case "burn":
      sounds.hit();
      if (e.by === undefined) return me(e.seat) ? t("ثلاث ستات! فات دورك") : t("ثلاث ستات! فات دور {0}", name(e.seat));
      return me(e.seat) ? t("{0} حرق لك ورقة وفات دورك", name(e.by)) : t("{0} حرق ورقة من {1}", name(e.by), name(e.seat));
    case "hit":
      sounds.hit();
      if (e.k === 2) return me(e.seat) ? t("سحبت ورقتين وفات دورك") : t("{0} سحب ورقتين", name(e.seat));
      return me(e.seat) ? t("سحبت {0} أوراق وفات دورك", e.k) : t("{0} سحب {1} أوراق", name(e.seat), e.k);
    case "skip":
      return me(e.seat) ? t("فات دورك") : null;
    case "uno":
      sounds.uno();
      return me(e.seat) ? t("آخر ورقة!") : t("{0}: آخر ورقة!", name(e.seat));
    case "penalty":
      sounds.hit();
      return me(e.seat) ? t("نسيت زر «آخر ورقة»! سحبت ورقتين") : t("{0} نسي زر «آخر ورقة» وسحب ورقتين", name(e.seat));
  }
  return null;
}
