// نقاط الفوز (مشترك بين الخادم وصفحة المتصدرين)
export const WIN_POINTS = { xo: 10, connect4: 15, uno: 30, ludo: 30, barq: 30, rummy: 40, jackaroo: 40 };
export const PER_EXTRA_PLAYER = 5; // عن كل لاعب حقيقي بعد الخصم الأول
export const BOT_POINTS = { easy: 1, medium: 3, hard: 5 };
/** حد يومي حتى لا تُجمع النقاط بالتكرار */
export const DAILY_CAP = { bot: 50, private: 300 };
export const PERIODS = ["day", "week", "month", "year", "all"];

const H3 = 3 * 3600e3; // توقيت الرياض ثابت
/** بداية الفترة بتوقيت الرياض، والأسبوع يبدأ الأحد */
export function periodStart(period, now = Date.now()) {
  const d = new Date(now + H3);
  const [y, m, day] = [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()];
  const at = { day: () => Date.UTC(y, m, day), week: () => Date.UTC(y, m, day - d.getUTCDay()), month: () => Date.UTC(y, m, 1), year: () => Date.UTC(y, 0, 1) }[period];
  return at ? at() - H3 : 0;
}
