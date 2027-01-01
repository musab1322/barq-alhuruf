// عنوان الخادم. الموقع يستخدم عنوانه نفسه، أما التطبيق فصفحاته داخل الجوال ويُثبَّت فيه العنوان وقت البناء (mobile/build.mjs)
export const SITE = process.env.NEXT_PUBLIC_SITE || "";
/** رقم يرتفع مع كل نسخة متجر. الخادم يطلب التحديث من النسخ التي لم تعد تفهمه (MIN_APP في server/api.mjs) */
export const APP_VERSION = Number(process.env.NEXT_PUBLIC_APP_VERSION) || undefined;
/** للروابط التي يرسلها اللاعب لغيره */
export const site = () => SITE || location.origin;
export const wsSite = () => site().replace(/^http/, "ws");
/** روابط الدعوات القديمة تبقى تفتح التطبيق بعد الانتقال للنطاق الجديد */
export const OLD_HOST = "barq-alhuruf-cvst5j.cranl.net";
