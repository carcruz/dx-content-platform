/**
 * The category drawing for a card without an uploaded image (decision D35). Same motifs
 * and colours as the seed images (cms/scripts/seed/generate_files.py), drawn as SVG on
 * the same 160 x 84 grid. Decorative: the card's linked title already names the item.
 */
const COLOURS: Record<string, string> = {
  Reports: '#007b53',
  Research: '#3b6fb6',
  Policy: '#734595',
  Guidance: '#c35400',
  Events: '#0a7e7e',
  News: '#a8213c',
};

export const categoryColour = (category: string): string => COLOURS[category] ?? '#54585a';

function Motif({ category, c }: { category: string; c: string }) {
  const soft = { fill: c, fillOpacity: 0.45 };
  switch (category) {
    case 'Reports':
      return (
        <g fill={c}>
          {[30, 42, 56, 26, 46].map((h, i) => (
            <rect
              key={i}
              x={28 + i * 22}
              y={72 - h}
              width={14}
              height={h}
              {...(i === 3 ? soft : {})}
            />
          ))}
          <rect x={22} y={72} width={116} height={1.5} />
        </g>
      );
    case 'Research':
      return (
        <g fill={c}>
          {[0, 1, 2, 3].map((i) => (
            <g key={i}>
              <rect x={33 + i * 31} y={10} width={2} height={64} {...soft} />
              <rect x={25 + i * 31} y={[20, 44, 30, 58][i]} width={18} height={3.5} />
              <rect x={25 + i * 31} y={[50, 64, 52, 26][i]} width={18} height={3.5} />
            </g>
          ))}
        </g>
      );
    case 'Policy':
      return (
        <g fill={c}>
          <rect x={28} y={14} width={104} height={7} />
          {[96, 80, 92, 64, 86].map((w, i) => (
            <rect key={i} x={28} y={30 + i * 9} width={w} height={3} {...(i % 2 ? soft : {})} />
          ))}
        </g>
      );
    case 'Guidance':
      return (
        <g fill={c}>
          <path d="M22 64 C80 64 80 20 138 20" fill="none" stroke={c} strokeWidth={4} />
          <circle cx={22} cy={64} r={6} />
          <circle cx={138} cy={20} r={6} />
        </g>
      );
    case 'Events':
      return (
        <g fill={c}>
          {Array.from({ length: 21 }, (_, n) => {
            const i = n % 7;
            const j = Math.floor(n / 7);
            const marked = i === 4 && j === 1;
            return (
              <circle
                key={n}
                cx={30 + i * 17}
                cy={24 + j * 17}
                r={marked ? 7 : 3.5}
                {...(marked ? {} : soft)}
              />
            );
          })}
        </g>
      );
    case 'News':
      return (
        <g fill={c}>
          <rect x={24} y={12} width={112} height={9} />
          {[48, 40, 46, 36, 44].map((w, i) => (
            <rect key={i} x={24} y={30 + i * 8} width={w} height={3} {...soft} />
          ))}
          <rect x={84} y={30} width={52} height={36} />
        </g>
      );
    default:
      return null;
  }
}

export function CategoryArt({ category, className }: { category: string; className?: string }) {
  const c = categoryColour(category);
  return (
    <svg
      viewBox="0 0 160 84"
      className={className}
      aria-hidden="true"
      focusable="false"
      data-category={category}
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="160" height="84" fill={c} fillOpacity={0.12} />
      <Motif category={category} c={c} />
    </svg>
  );
}
