const COLORS = ['#FF8FA3', '#7BDFF2', '#B2F7A0', '#C9A7FF', '#FFC971', '#8FB8FF', '#FF9E7A', '#9DE6C3'];
export function Avatar({ name, size = 40, muted = false }: { name: string; size?: number; muted?: boolean }) {
  const h = [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full border-2 border-black/60 font-black text-[#111]"
      style={{ width: size, height: size, background: muted ? '#6b6b75' : COLORS[h % COLORS.length], fontSize: size * 0.48, opacity: muted ? 0.7 : 1 }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
