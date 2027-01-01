"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { session } from "@/lib/nawa/account";
import { t } from "@/lib/nawa/i18n";
import { setBars, setupNative } from "@/lib/nawa/native";
import { APP_VERSION } from "@/lib/nawa/site";

if (typeof window !== "undefined") setupNative();

/** ربط الصفحات بتطبيق الجوال. لا يرسم شيئاً إلا إذا صارت النسخة قديمة */
export default function Native() {
  const path = usePathname();
  const router = useRouter();
  const [old, setOld] = useState(false);
  useEffect(() => {
    if (path === "/barq") setBars(true);
    if (path !== "/") delete document.documentElement.dataset.go;
  }, [path]);
  useEffect(() => {
    const w = window as unknown as { __go?: string };
    if (w.__go) router.replace(w.__go);
    w.__go = undefined;
    if (APP_VERSION) session().then((s) => setOld(!!s.old));
  }, [router]);
  if (!old) return null;
  return (
    <div className="fixed inset-0 z-[100] grid place-content-center gap-3 bg-felt-900 p-8 text-center text-white" role="alertdialog" aria-label={t("حدّث التطبيق")}>
      <h1 className="font-display text-4xl">{t("حدّث التطبيق")}</h1>
      <p className="text-lg leading-relaxed">{t("نسختك قديمة ولا تعمل مع الألعاب الحالية. حدّثها من متجر جوالك، وحسابك ونقاطك محفوظة.")}</p>
    </div>
  );
}
