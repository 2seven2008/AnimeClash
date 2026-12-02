export function Logo({ size = "lg" }: { size?: "sm" | "lg" }) {
  const lg = size === "lg";
  return (
    <div
      className={`flex -rotate-2 items-baseline whitespace-nowrap font-display uppercase leading-none ${lg ? "gap-3 text-7xl sm:text-8xl short:text-5xl" : "gap-1.5 text-3xl"}`}
      aria-label="Anime Clash">
      <span className="logo-ink">Anime</span>
      <span className="logo-ink logo-red">Clash</span>
    </div>
  );
}
