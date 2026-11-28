export function Logo({ size = 'lg' }: { size?: 'sm' | 'lg' }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className={`font-display leading-none ${size === 'lg' ? 'text-5xl sm:text-7xl' : 'text-2xl'}`}>Kakuzuke</span>
      <span aria-hidden className={`font-display leading-none text-danger ${size === 'lg' ? 'text-2xl sm:text-3xl' : 'text-sm'}`}>格付け</span>
    </div>
  );
}
