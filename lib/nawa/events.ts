import { sounds } from "@/lib/sound";
import type { GameEvent, Room } from "./types";

/** يحوّل أحداث اللعبة إلى صوت وتنبيه قصير. التنبيه النصي للأحداث المهمة فقط */
export function playEvent(room: Room, e: GameEvent): string | null {
  const name = (i?: number) => (i === undefined ? "" : i === room.you ? "أنت" : room.seats[i]?.name || "لاعب");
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
      return me(e.seat) ? null : `${name(e.seat)} نزّل ${e.k} من قطعه`;
    case "pass":
      return me(e.seat) ? null : `${name(e.seat)} مرر الدور`;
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
      return `${name(e.seat)} بدّل حجراً بالولد`;
    case "kill":
      sounds.hit();
      return me(e.seat) ? `${name(e.by)} قتل لك حجراً 💥` : me(e.by) ? `قتلت حجر ${name(e.seat)} 💥` : null;
    case "burn":
      sounds.hit();
      if (e.by === undefined) return `ثلاث ستات! فات دور ${me(e.seat) ? "ك" : name(e.seat)}`.replace("دور ك", "دورك");
      return me(e.seat) ? `${name(e.by)} حرق لك ورقة وفات دورك` : `${name(e.by)} حرق ورقة من ${name(e.seat)}`;
    case "hit":
      sounds.hit();
      return me(e.seat) ? `سحبت ${e.k} أوراق وفات دورك`.replace("2 أوراق", "ورقتين") : `${name(e.seat)} سحب ${e.k === 2 ? "ورقتين" : `${e.k} أوراق`}`;
    case "skip":
      return me(e.seat) ? "فات دورك" : null;
    case "uno":
      sounds.uno();
      return me(e.seat) ? "أونو!" : `${name(e.seat)}: أونو!`;
    case "penalty":
      sounds.hit();
      return me(e.seat) ? "نسيت زر أونو! سحبت ورقتين" : `${name(e.seat)} نسي أونو وسحب ورقتين`;
  }
  return null;
}
