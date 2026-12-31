// أدوات مشتركة بين كل الألعاب. ملفات games/ بلا أي اعتماد على المتصفح أو الخادم.

/** خطأ متوقع يظهر نصه للاعب (حركة غير مسموحة مثلاً) */
export class GameError extends Error {
  constructor(msg, args = []) {
    super(msg);
    this.args = args; // قيم {0} و{1} في النص، حتى تُترجم الرسالة في الواجهة
  }
}
export const bad = (msg, args) => {
  throw new GameError(msg, args);
};

export const rint = (n) => Math.floor(Math.random() * n);
export const pick = (a) => a[rint(a.length)];
export const range = (n) => Array.from({ length: n }, (_, i) => i);
export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = rint(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** حدث للواجهة (صوت، تنبيه، سجل). نحتفظ بآخر 12 فقط */
export function emit(s, t, data = {}) {
  s.evId = (s.evId || 0) + 1;
  s.log = [...(s.log || []), { id: s.evId, t, ...data }].slice(-12);
}

/** أعلى عنصر حسب دالة تقييم */
export function best(list, score) {
  let top = null;
  let v = -Infinity;
  for (const x of list) {
    const k = score(x);
    if (k > v) {
      v = k;
      top = x;
    }
  }
  return top;
}
