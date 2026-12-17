'use client'

import { Trophy, WifiOff, X } from 'lucide-react'
import type { MatchSheetEntry } from '@/lib/match-results'
import type { TournamentLiveTarget } from '@/lib/tournaments-shared'

export function LiveMatchHeader({
  match,
  tournamentTarget,
  offlineNotice,
  remoteUpdateNotice,
  saving,
  onClose,
}: {
  match: MatchSheetEntry
  tournamentTarget: TournamentLiveTarget | null
  offlineNotice: boolean
  remoteUpdateNotice: boolean
  saving: boolean
  onClose: () => void
}) {
  return (
    <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-white/10 bg-[#101c41]/95 px-4 py-3 backdrop-blur">
      <div className="flex min-w-0 items-center gap-3">
        <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${match.team === 'E1' ? 'bg-sky-300/15 text-sky-200' : 'bg-amber-300/15 text-amber-200'}`}>
          <Trophy aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 id="live-match-title" className="truncate text-base font-black">
              Direct · Équipe {match.team === 'E1' ? '1' : '2'}
            </h2>
            {offlineNotice ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                <WifiOff className="size-2.5" />
                Hors-ligne
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Synchro
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <p className="truncate text-xs text-white/65">
              {tournamentTarget
                ? `${tournamentTarget.tournamentName}${tournamentTarget.stage ? ` · ${tournamentTarget.stage}` : ''} · ${match.opponent || 'Adversaire à préciser'}`
                : match.opponent || 'Adversaire à préciser'}
            </p>
            {remoteUpdateNotice && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-400/30 px-2 py-0.5 text-[10px] font-bold text-sky-200 animate-in fade-in duration-200">
                ↻ Mis à jour par un autre éducateur
              </span>
            )}
          </div>
        </div>
      </div>
      <button type="button" onClick={onClose} disabled={saving} aria-label="Fermer le direct" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-50">
        <X aria-hidden="true" className="size-5" />
      </button>
    </header>
  )
}
