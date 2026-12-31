// سجل قواعد الألعاب التي يديرها الخادم. كل لعبة تصدّر:
//   create({ n, first, opts })  حالة جديدة قابلة للحفظ كـ JSON
//   turn(s)                     رقم المقعد صاحب الدور
//   view(s, seat)               ما يراه هذا المقعد فقط (تُخفى أوراق غيره)
//   act(s, seat, action)        ينفذ الحركة أو يرمي GameError برسالة للاعب
//   bot(s, seat, level)         حركة الكمبيوتر: easy | medium | hard
//   over(s)                     null أو { winners: [seat], scores? }، و winners فارغة = تعادل
//   free(action)?               حركة مسموحة خارج الدور
//   timeout(s, seat)?           الحركة عند انتهاء الوقت (الافتراضي: حركة الكمبيوتر المتوسط)
//   tick(s, now)?               مؤقتات داخل اللعبة، ترجع true إذا تغيرت الحالة
import connect4 from "./connect4.mjs";
import jackaroo from "./jackaroo.mjs";
import ludo from "./ludo.mjs";
import rummy from "./rummy.mjs";
import uno from "./uno.mjs";
import xo from "./xo.mjs";

export const LOGIC = { xo, connect4, uno, jackaroo, rummy, ludo };
