import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Footprints, MapPinned, UserRound } from 'lucide-react'
import { cls } from './lib'
import { useT } from './i18n'
import { useApp } from './store'
import { ThemeAtmosphere } from './ThemeDecor'
import boomiIcon from './assets/boomi_icon.png'

export default function Shell() {
  const { t } = useT()
  const { pathname } = useLocation()
  const themePref = useApp((s) => s.profile.themePref)
  const theme = themePref === 'auto' ? 'cream' : themePref
  const links = [
    { to: '/', label: t('nav.trips'), icon: MapPinned, end: true },
    { to: '/explore', label: t('nav.explore'), icon: Footprints },
    { to: '/profile', label: t('nav.me'), icon: UserRound },
  ]

  return (
    <div className={`theme-${theme} app-shell relative isolate min-h-screen overflow-x-clip`}>
      <ThemeAtmosphere theme={theme} />
      <a className="skip-link" href="#main-content">{t('home.skipToContent')}</a>
      <header className="app-header sticky top-0 z-40 border-b" style={{ borderColor: 'var(--line)' }}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <NavLink to="/" className="flex items-center gap-2 no-underline" style={{ color: 'var(--ink)' }} data-guide="brand">
            <Mark />
            <div className="display text-xl leading-none">BoomVoy</div>
          </NavLink>
          <nav className="desktop-navigation hidden items-center gap-1 md:flex" aria-label={t('home.navigation')}>
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  cls('desktop-nav-link text-sm no-underline', isActive ? 'is-active' : '')
                }
                style={{ color: 'var(--ink)' }}
                data-guide={l.to === '/explore' ? 'nav-explore' : l.to === '/' ? 'nav-home' : undefined}
              >
                <l.icon size={16} aria-hidden="true" />{l.label}
              </NavLink>
            ))}
          </nav>
          {/* 首页 Boomi 在问候气泡里；这里仍留同宽占位，导航位置不跳 */}
          {pathname !== '/'
            ? <span className="global-boomi-slot" data-boomi-slot aria-hidden="true" />
            : <span className="global-boomi-slot hidden md:block" aria-hidden="true" />}
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="app-main relative z-10 mx-auto max-w-6xl px-4 pb-24 pt-2">
        <Outlet />
      </main>
      <nav
        className="mobile-navigation fixed bottom-0 left-0 right-0 z-40 grid grid-cols-3 border-t md:hidden"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        aria-label={t('home.navigation')}
      >
        {links.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            end={l.end}
            className={({ isActive }) => cls('mobile-nav-link flex flex-col items-center gap-1 py-3 text-xs no-underline', isActive ? 'is-active font-semibold' : '')}
            style={{ color: 'var(--ink)' }}
            data-guide={l.to === '/explore' ? 'nav-explore' : l.to === '/' ? 'nav-home' : undefined}
          >
            <l.icon size={18} />
            {l.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

export function Mark() {
  return <img src={boomiIcon} alt="" width={36} height={36} className="brand-mark" />
}
