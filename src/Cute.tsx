import type { ReactNode } from 'react'
import boomi from './assets/boomi.png'
import DestinationArt from './DestinationArt'
import type { ThemeId } from './types'

/** Boomi with a speech bubble: one useful sentence (countdown, weather, next step). */
export function BoomiSay({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`k-boomi-say ${className}`}>
    <img src={boomi} alt="" width={78} height={96} />
    <p className="k-bubble" role="status">{children}</p>
  </div>
}

/** A city/landmark illustration shown whole on a pastel tile (never cropped into a circle). */
export function ArtTile({ city, theme, tone = 'bg-tile', className = '', eager, sizes = '240px' }: { city: string; theme?: ThemeId; tone?: string; className?: string; eager?: boolean; sizes?: string }) {
  return <span className={`k-tile ${tone} ${className}`}><DestinationArt city={city} theme={theme} eager={eager} sizes={sizes} /></span>
}

export const TONES = ['bg-peach', 'bg-sky', 'bg-mint', 'bg-lav', 'bg-butter'] as const
