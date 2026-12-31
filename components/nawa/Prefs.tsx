"use client";
import { Fragment, useEffect } from "react";
import { useAs } from "@/lib/nawa/i18n";
import { useLang } from "@/lib/nawa/prefs";

/** يضبط اللغة ثم يعيد رسم كل ما بداخله عند تغييرها */
export default function Prefs({ children }: { children: React.ReactNode }) {
  const lang = useLang();
  useAs(lang);
  useEffect(() => {
    delete document.documentElement.dataset.wait;
  }, [lang]);
  return <Fragment key={lang}>{children}</Fragment>;
}
