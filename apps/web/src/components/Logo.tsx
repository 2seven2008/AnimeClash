export function Logo({ size = "lg" }: { size?: "sm" | "lg" }) {
  const lg = size === "lg";
  return (
    <div
      className={`flex items-baseline whitespace-nowrap font-black italic uppercase leading-none tracking-tight ${lg ? "gap-2 text-5xl sm:text-7xl short:text-4xl" : "gap-1.5 text-2xl"}`}
      aria-label="Anime Clash">
      <span className="text-outline">Anime</span>
      <span className="text-outline text-marker">CLASH</span>
    </div>
  );
}
