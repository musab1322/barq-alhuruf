import type { Metadata } from "next";
import { notFound } from "next/navigation";
import GamePage from "@/components/nawa/GamePage";
import { GAMES, gameMeta } from "@/lib/nawa/games";

export const generateStaticParams = () => GAMES.map((g) => ({ game: g.id }));

export async function generateMetadata({ params }: PageProps<"/play/[game]">): Promise<Metadata> {
  const g = gameMeta((await params).game);
  return g ? { title: `${g.name} (${g.en})`, description: g.tagline } : {};
}

export default async function Page({ params }: PageProps<"/play/[game]">) {
  const g = gameMeta((await params).game);
  if (!g) notFound();
  return <GamePage key={g.id} id={g.id} />;
}
