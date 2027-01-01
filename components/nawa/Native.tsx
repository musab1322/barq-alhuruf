"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { setBars, setupNative } from "@/lib/nawa/native";

if (typeof window !== "undefined") setupNative();

/** ربط الموقع بتطبيق الجوال. لا يرسم شيئاً */
export default function Native() {
  const path = usePathname();
  useEffect(() => {
    if (path === "/barq") setBars(true);
  }, [path]);
  return null;
}
