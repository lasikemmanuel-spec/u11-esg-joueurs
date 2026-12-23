'use client'

import { useEffect, useState } from 'react'
import { BarChart3, CalendarDays, CalendarRange, Ellipsis, MessageCircle, Shirt, Trophy, UsersRound, type LucideIcon } from 'lucide-react'
import { buildMoreMenuTabs, type DashboardTab, type TabKey } from '@/lib/dashboard-navigation'

const TAB_ICONS: Record<TabKey, LucideIcon> = {
  matches: CalendarDays,
  planning: CalendarRange,
  roster: Shirt,
  stats: BarChart3,
  educator: UsersRound,
  whatsapp: MessageCircle,
  tournaments: Trophy,
}

const MOBILE_BAR: Array<{ key: TabKey | 'more'; label: string }> = [
  { key: 'matches', label: 'Matchs' },
  { key: 'planning', label: 'Planning' },
  { key: 'roster', label: 'Fiches joueurs' },
  { key: 'more', label: 'Plus' },
]

const ACTIVE_TAB_CLASS = 'bg-gradient-to-r from-[#172554] via-[#1e3a8a] to-[#172554] text-amber-300 font-extrabold shadow-md border border-amber-400/40'

/** Menu latéral des onglets sur grand écran. */
export function DashboardSideNav({
  tabs,
  activeTab,
  onSelect,
}: {
  tabs: DashboardTab[]
  activeTab: TabKey
  onSelect: (tab: TabKey) => void
}) {
  return (
    <nav aria-label="Navigation principale" className="hidden border-b border-border bg-card p-2 xl:block xl:border-r xl:border-b-0 xl:p-3">
      <div className="mx-auto flex max-w-3xl gap-2 rounded-full bg-muted p-1 xl:flex-col xl:rounded-xl">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelect(tab.key)}
              className={[
                'flex-1 rounded-full px-4 py-2.5 text-sm transition-all duration-200 xl:flex-none xl:text-left',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                isActive ? ACTIVE_TAB_CLASS : 'text-muted-foreground font-semibold hover:bg-background hover:text-foreground',
              ].join(' ')}
            >
              {tab.label}
            </button>
          )
        })}
      </div>
    </nav>
  )
}

/** Barre du bas sur mobile : trois onglets principaux et un menu « Plus » pour les autres. */
export function DashboardMobileNav({
  tabs,
  activeTab,
  onSelect,
}: {
  tabs: DashboardTab[]
  activeTab: TabKey
  onSelect: (tab: TabKey) => void
}) {
  const [moreMenuOpen, setMoreMenuOpen] = useState(false)
  const moreMenuTabs = buildMoreMenuTabs(tabs)

  useEffect(() => {
    if (!moreMenuOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMoreMenuOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [moreMenuOpen])

  const select = (tab: TabKey) => {
    setMoreMenuOpen(false)
    onSelect(tab)
  }

  return (
    <>
      {moreMenuOpen && (
        <button
          type="button"
          aria-label="Fermer le menu Plus"
          onClick={() => setMoreMenuOpen(false)}
          className="fixed inset-0 z-40 bg-[#07102a]/20 xl:hidden"
        />
      )}
      <nav
        aria-label="Navigation principale"
        className="ios-viewport-bottom fixed inset-x-0 bottom-0 z-50 overflow-visible border-t border-accent/60 bg-card/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-8px_28px_rgba(23,37,84,0.16)] backdrop-blur-xl xl:hidden"
      >
        {moreMenuOpen && moreMenuTabs.length > 0 && (
          <div
            id="mobile-more-menu"
            className="absolute right-3 bottom-[calc(100%+0.75rem)] z-10 w-56 rounded-2xl border border-[#d4af37]/40 bg-card/95 p-2 shadow-2xl backdrop-blur-xl"
          >
            {moreMenuTabs.map((tab) => {
              const Icon = TAB_ICONS[tab.key]
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => select(tab.key)}
                  className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-bold text-foreground transition hover:bg-gradient-to-r hover:from-[#172554]/10 hover:via-[#1e3a8a]/10 hover:to-[#172554]/10 hover:text-[#172554] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
                >
                  <Icon aria-hidden="true" className="size-5 text-[#d4af37]" />
                  {tab.label}
                </button>
              )
            })}
          </div>
        )}
        <div className="mx-auto grid w-full max-w-lg grid-cols-[1fr_1fr_1.35fr_1fr] gap-1 rounded-2xl bg-muted/90 p-1">
          {MOBILE_BAR.map((tab) => {
            const isMore = tab.key === 'more'
            const Icon = tab.key === 'more' ? Ellipsis : TAB_ICONS[tab.key]
            const isActive = isMore
              ? moreMenuOpen || moreMenuTabs.some((menuTab) => menuTab.key === activeTab)
              : activeTab === tab.key

            return (
              <button
                key={tab.key}
                type="button"
                aria-pressed={isActive}
                aria-label={tab.label}
                title={tab.label}
                aria-controls={isMore ? 'mobile-more-menu' : undefined}
                aria-expanded={isMore ? moreMenuOpen : undefined}
                onClick={() => {
                  if (tab.key === 'more') {
                    setMoreMenuOpen((open) => !open)
                    return
                  }
                  select(tab.key)
                }}
                className={[
                  'flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[9px] leading-tight transition-all sm:text-[11px]',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                  isActive
                    ? 'border border-amber-400/45 bg-gradient-to-br from-[#172554] via-[#1e3a8a] to-[#172554] font-extrabold text-amber-300 shadow-md'
                    : 'font-semibold text-muted-foreground hover:bg-background hover:text-foreground',
                ].join(' ')}
              >
                <Icon aria-hidden="true" className="size-5 shrink-0" />
                <span className="max-w-full whitespace-nowrap">{tab.label}</span>
              </button>
            )
          })}
        </div>
      </nav>
    </>
  )
}
