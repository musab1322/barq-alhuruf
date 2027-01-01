import { SITE } from "./site";

/**
 * التطبيق يفتح index.html لأي مسار، فنحفظ المسار المطلوب قبل أن يبدأ Next، ثم ينتقل إليه <Native>.
 * الصفحة مخفية حتى ينتقل (data-go). يوضع في أول الصفحة بعد BOOT
 */
export const APP_BOOT = SITE && `(function(){var l=location,d=document.documentElement;if(l.pathname!=="/"){d.dataset.go="";setTimeout(function(){delete d.dataset.go},4000);window.__go=l.pathname+l.search+l.hash;history.replaceState(null,"","/")}})()`;
