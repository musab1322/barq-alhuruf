import type { Metadata } from "next";
import Admin from "@/components/nawa/Admin";

export const metadata: Metadata = { title: "لوحة الإدارة", robots: { index: false } };

export default function Page() {
  return <Admin />;
}
