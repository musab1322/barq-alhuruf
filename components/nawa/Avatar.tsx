import { Bird, Cat, Crown, Fish, Flame, Ghost, MoonStar, Rabbit, Rocket, Squirrel, TreePalm, Turtle } from "lucide-react";
import { avatarUrl } from "@/lib/nawa/account";

export const PRESETS = [
  { Icon: Cat, bg: "#c2410c", name: "قطة" },
  { Icon: Bird, bg: "#1d6fb8", name: "طائر" },
  { Icon: Fish, bg: "#0e7490", name: "سمكة" },
  { Icon: Rabbit, bg: "#a21caf", name: "أرنب" },
  { Icon: Turtle, bg: "#15803d", name: "سلحفاة" },
  { Icon: Squirrel, bg: "#92400e", name: "سنجاب" },
  { Icon: Rocket, bg: "#be123c", name: "صاروخ" },
  { Icon: Crown, bg: "#a16207", name: "تاج" },
  { Icon: Ghost, bg: "#6d28d9", name: "شبح" },
  { Icon: TreePalm, bg: "#0f766e", name: "نخلة" },
  { Icon: MoonStar, bg: "#3730a3", name: "هلال" },
  { Icon: Flame, bg: "#b91c1c", name: "شعلة" },
];

/** صورة اللاعب: رسمة جاهزة p:رقم، أو صورة مرفوعة u:ملف */
export default function Avatar({ av, className = "h-8 w-8" }: { av?: string | null; className?: string }) {
  if (av && /^u:[\w-]+\.\w+$/.test(av))
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={avatarUrl(av)} alt="" loading="lazy" className={`shrink-0 rounded-full bg-line object-cover ${className}`} />;
  const p = PRESETS[Number(av?.slice(2)) || 0] || PRESETS[0];
  return (
    <span className={`grid shrink-0 place-items-center rounded-full text-white ${className}`} style={{ background: p.bg }} aria-hidden>
      <p.Icon className="h-3/5 w-3/5" />
    </span>
  );
}
