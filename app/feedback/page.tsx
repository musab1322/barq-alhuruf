import type { Metadata } from "next";
import Feedback from "@/components/nawa/Feedback";

export const metadata: Metadata = { title: "مشكلة أو اقتراح" };

export default function Page() {
  return <Feedback />;
}
