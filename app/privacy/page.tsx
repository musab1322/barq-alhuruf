import type { Metadata } from "next";
import Privacy from "@/components/nawa/Privacy";

export const metadata: Metadata = { title: "الخصوصية والشروط" };

export default function Page() {
  return <Privacy />;
}
