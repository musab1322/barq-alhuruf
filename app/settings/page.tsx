import type { Metadata } from "next";
import Settings from "@/components/nawa/Settings";

export const metadata: Metadata = { title: "الإعدادات" };

export default function Page() {
  return <Settings />;
}
