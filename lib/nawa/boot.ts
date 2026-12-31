/** يُستخدم في الخادم (نص يوضع في أول الصفحة) وفي المتصفح */
export const apply = (d: HTMLElement, theme: string | null, lang: string | null) => {
  const dark = theme === "dark" || (theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  d.dataset.theme = dark ? "dark" : "light";
  d.lang = lang === "en" ? "en" : "ar";
  d.dir = lang === "en" ? "ltr" : "rtl";
};
/** الصفحة تصل من الخادم بالعربي. لمن اختار الإنجليزي نخفيها لحظة حتى تُترجم */
export const BOOT = `(function(){try{var d=document.documentElement,l=localStorage.getItem("nawa_lang");(${apply.toString()})(d,localStorage.getItem("nawa_theme"),l);if(l==="en"){d.dataset.wait="";setTimeout(function(){delete d.dataset.wait},2500)}}catch(e){}})()`;

