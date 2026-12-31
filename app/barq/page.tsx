import type { Metadata } from "next";
import Game from "@/components/Game";

export const metadata: Metadata = {
  title: "برق الحروف: إنسان حيوان نبات جماد بلاد",
  description: "العب إنسان حيوان نبات جماد بلاد مع أصحابك لحظياً من أي جهاز",
};

export default function Page() {
  return <Game />;
}
