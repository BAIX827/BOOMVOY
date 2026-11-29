import type { ThemeId } from './types'

/**
 * Small ins-style doodles that give each theme its own world (docs/DESIGN_DIRECTION.md):
 * thin dark-brown line work with a pastel fill nudged down-right, like the illustrations.
 * Each doodle is drawn on a 64×64 grid: `fills` are coloured shapes, `lines` the outline.
 */
type Doodle = { fills: [string, string][]; lines: string[] }

const D: Record<string, Doodle> = {
  star: { fills: [['M32 8 L38 24 L55 25 L42 36 L46 53 L32 44 L18 53 L22 36 L9 25 L26 24 Z', '#ffd98a']], lines: ['M32 8 L38 24 L55 25 L42 36 L46 53 L32 44 L18 53 L22 36 L9 25 L26 24 Z'] },
  heart: { fills: [['M32 52 C10 38 8 22 20 16 C27 12 32 18 32 22 C32 18 37 12 44 16 C56 22 54 38 32 52 Z', '#ff9a85']], lines: ['M32 52 C10 38 8 22 20 16 C27 12 32 18 32 22 C32 18 37 12 44 16 C56 22 54 38 32 52 Z'] },
  sparkle: { fills: [['M32 8 Q35 29 56 32 Q35 35 32 56 Q29 35 8 32 Q29 29 32 8 Z', '#ffd4c2']], lines: ['M32 8 Q35 29 56 32 Q35 35 32 56 Q29 35 8 32 Q29 29 32 8 Z'] },
  flower: {
    fills: [['M32 10 a9 9 0 1 1 0.1 0 Z M45 22 a9 9 0 1 1 0.1 0 Z M40 38 a9 9 0 1 1 0.1 0 Z M24 38 a9 9 0 1 1 0.1 0 Z M19 22 a9 9 0 1 1 0.1 0 Z', '#e7dcfb'], ['M32 25 a6 6 0 1 1 0.1 0 Z', '#ffd98a']],
    lines: ['M32 10 a9 9 0 1 1 0.1 0 Z', 'M45 22 a9 9 0 1 1 0.1 0 Z', 'M40 38 a9 9 0 1 1 0.1 0 Z', 'M24 38 a9 9 0 1 1 0.1 0 Z', 'M19 22 a9 9 0 1 1 0.1 0 Z', 'M32 25 a6 6 0 1 1 0.1 0 Z', 'M32 46 V60'],
  },
  plane: { fills: [['M6 30 L58 10 L40 54 L30 36 Z', '#cfe3fa']], lines: ['M6 30 L58 10 L40 54 L30 36 Z', 'M30 36 L58 10'] },
  cup: {
    fills: [['M14 26 H44 V40 Q44 52 29 52 Q14 52 14 40 Z', '#ffe6bd']],
    lines: ['M14 26 H44 V40 Q44 52 29 52 Q14 52 14 40 Z', 'M44 30 Q54 30 54 37 Q54 44 44 44', 'M24 8 q-4 5 0 9 q4 4 0 8', 'M34 8 q-4 5 0 9 q4 4 0 8', 'M10 56 H50'],
  },
  wave: { fills: [['M6 52 Q10 24 34 22 Q52 22 48 38 Q44 48 34 42 Q30 36 38 34 Q42 46 58 44 V52 Z', '#b7d3f2']], lines: ['M6 52 Q10 24 34 22 Q52 22 48 38 Q44 48 34 42 Q30 36 38 34', 'M38 34 Q42 46 58 44', 'M6 52 H58'] },
  shell: { fills: [['M32 54 L10 28 Q32 6 54 28 Z', '#ffd6cc']], lines: ['M32 54 L10 28 Q32 6 54 28 Z', 'M32 54 L22 16', 'M32 54 L32 12', 'M32 54 L42 16'] },
  starfish: { fills: [['M32 8 Q36 22 54 24 Q42 34 46 52 Q32 42 18 52 Q22 34 10 24 Q28 22 32 8 Z', '#ffd98a']], lines: ['M32 8 Q36 22 54 24 Q42 34 46 52 Q32 42 18 52 Q22 34 10 24 Q28 22 32 8 Z'] },
  boat: { fills: [['M10 44 H54 L46 54 H18 Z', '#cfe3fa'], ['M32 8 V40 H12 Z', '#ff9a85']], lines: ['M10 44 H54 L46 54 H18 Z', 'M32 8 V40 H12 Z', 'M32 8 V44', 'M36 16 L50 38 H36'] },
  fish: { fills: [['M10 32 Q28 14 46 32 Q28 50 10 32 Z M46 32 L58 22 V42 Z', '#a9dfe8']], lines: ['M10 32 Q28 14 46 32 Q28 50 10 32 Z', 'M46 32 L58 22 V42 Z', 'M20 30 h0.1', 'M30 26 q4 6 0 12'] },
  sun: { fills: [['M32 20 a12 12 0 1 1 -0.1 0 Z', '#ffd98a']], lines: ['M32 20 a12 12 0 1 1 -0.1 0 Z', 'M32 4 V12', 'M32 52 V60', 'M4 32 H12', 'M52 32 H60', 'M12 12 L18 18', 'M46 46 L52 52', 'M52 12 L46 18', 'M12 52 L18 46'] },
  leaf: { fills: [['M12 52 Q10 14 52 10 Q54 48 12 52 Z', '#bfe6c6']], lines: ['M12 52 Q10 14 52 10 Q54 48 12 52 Z', 'M12 52 Q30 34 46 16'] },
  mushroom: {
    fills: [['M8 34 Q32 4 56 34 Z', '#ff9a85'], ['M24 34 H40 V54 Q32 58 24 54 Z', '#fff3c9']],
    lines: ['M8 34 Q32 4 56 34 Z', 'M24 34 H40 V54 Q32 58 24 54 Z', 'M22 24 h0.1', 'M34 18 h0.1', 'M42 27 h0.1'],
  },
  pine: { fills: [['M32 6 L48 30 H40 L52 46 H12 L24 30 H16 Z', '#a6dd94']], lines: ['M32 6 L48 30 H40 L52 46 H12 L24 30 H16 Z', 'M32 46 V58'] },
  acorn: { fills: [['M18 26 H46 Q46 52 32 56 Q18 52 18 26 Z', '#f3c98b'], ['M14 28 Q32 8 50 28 Z', '#c9a27a']], lines: ['M18 26 H46 Q46 52 32 56 Q18 52 18 26 Z', 'M14 28 Q32 8 50 28 Z', 'M32 16 Q34 8 40 6'] },
  butterfly: {
    fills: [['M32 30 Q14 6 8 22 Q6 34 32 32 Z M32 30 Q50 6 56 22 Q58 34 32 32 Z M32 34 Q16 44 20 54 Q28 56 32 36 Z M32 34 Q48 44 44 54 Q36 56 32 36 Z', '#e7dcfb']],
    lines: ['M32 30 Q14 6 8 22 Q6 34 32 32', 'M32 30 Q50 6 56 22 Q58 34 32 32', 'M32 34 Q16 44 20 54 Q28 56 32 36', 'M32 34 Q48 44 44 54 Q36 56 32 36', 'M32 22 V46', 'M30 22 Q26 14 22 12', 'M34 22 Q38 14 42 12'],
  },
  tent: { fills: [['M8 52 L32 10 L56 52 Z', '#ffd98a']], lines: ['M8 52 L32 10 L56 52 Z', 'M32 10 V52', 'M32 52 L24 36 M32 52 L40 36', 'M4 52 H60'] },
}

export const THEME_DOODLES: Record<ThemeId, string[]> = {
  cream: ['star', 'cup', 'flower', 'plane', 'heart', 'sparkle'],
  ocean: ['wave', 'shell', 'boat', 'starfish', 'fish', 'sun'],
  forest: ['leaf', 'mushroom', 'pine', 'acorn', 'butterfly', 'tent'],
}

export function DoodleSvg({ name, className = '', size = 56 }: { name: string; className?: string; size?: number }) {
  const doodle = D[name]
  if (!doodle) return null
  return <svg className={`k-doodle ${className}`} width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false">
    <g transform="translate(3 3)">{doodle.fills.map(([d, color], i) => <path key={i} d={d} fill={color} fillRule="evenodd" />)}</g>
    <g stroke="#3b2f2a" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">{doodle.lines.map((d, i) => <path key={i} d={d} />)}</g>
  </svg>
}
