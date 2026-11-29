import { TripButton } from './TripControls'
import { Check } from 'lucide-react'
import type { ThemeId } from './types'
import { THEMES } from './catalog'
import { themeBlurb, themeLabel, useT } from './i18n'
import { DoodleSvg, THEME_DOODLES } from './themeDoodles'

/** Each theme's own little world: patterned page, doodles drifting in the margins. */
export function ThemeAtmosphere({ theme }: { theme: ThemeId }) {
  return (
    <div className={`theme-atmosphere k-world atmosphere-${theme}`} aria-hidden="true">
      {THEME_DOODLES[theme].map((name, index) => <DoodleSvg key={name} name={name} className={`k-world-doodle k-world-${index + 1}`} />)}
      <div className="k-ground" />
    </div>
  )
}

/** Live miniature of a theme for the pickers: background, header edge, doodles, a tiny card. */
export function ThemeScene({ theme, className = '' }: { theme: ThemeId; className?: string }) {
  const [a, b, c] = THEME_DOODLES[theme]
  return (
    <div className={`theme-scene k-scene theme-${theme} ${className}`} aria-hidden="true">
      <span className="k-scene-header" />
      <span className="k-scene-ground" />
      <DoodleSvg name={a} size={34} className="k-scene-d1" />
      <DoodleSvg name={b} size={30} className="k-scene-d2" />
      <DoodleSvg name={c} size={28} className="k-scene-d3" />
      <span className="k-scene-card"><i className="k-scene-line" /><i className="k-scene-line short" /><span className="k-scene-row"><i className="k-scene-btn" /><i className="k-scene-chip" /></span></span>
    </div>
  )
}

export function ThemeBadge({ theme }: { theme: ThemeId }) {
  return <span className="theme-badge" aria-hidden="true">{THEME_DOODLES[theme].slice(0, 3).map((name) => <DoodleSvg key={name} name={name} size={18} />)}</span>
}

export function ThemePreview({ theme, selected, onSelect }: { theme: ThemeId; selected: boolean; onSelect: () => void }) {
  const { t } = useT()
  return (
    <TripButton type="button" className={`theme-option theme-${theme}`} aria-pressed={selected} onClick={onSelect}>
      <div className="theme-option-scene"><ThemeScene theme={theme} /></div>
      <div className="theme-option-body">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold">{themeLabel(t, theme)}</span>
          <span className="theme-option-check" aria-hidden="true">{selected && <Check size={13} strokeWidth={3} />}</span>
        </div>
        <p className="mt-1 text-xs leading-5" style={{ color: 'var(--muted)' }}>{themeBlurb(t, theme)}</p>
        <div className="mt-3 flex items-center gap-1.5" aria-hidden="true">
          {THEMES[theme].swatches.map((color) => <span key={color} className="theme-swatch" style={{ background: color }} />)}
        </div>
      </div>
    </TripButton>
  )
}
