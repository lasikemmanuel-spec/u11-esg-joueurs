'use client'

import { useState } from 'react'
import { X } from 'lucide-react'
import { LiveMatchTimeField } from '@/components/live-match-time-field'
import { TournamentDialogOverlay, useCloseOnEscape } from '@/components/tournament-dialog-parts'
import { formatMinutes, hasPlayingTime, sortByPlayingTime } from '@/lib/tournament-day'
import type { TournamentItem } from '@/lib/tournament-display'
import type { TournamentMatchProgress } from '@/lib/tournaments-shared'

type SaveTime = (match: TournamentMatchProgress, number: number, seconds: number) => Promise<void>

function playedSeconds(match: TournamentMatchProgress, number: number) {
  const stat = match.players.find((player) => player.number === number)
  return stat ? stat.seconds ?? stat.minutes * 60 : 0
}

/** Temps d'un joueur sur un match, modifiable si le match est terminé et saisi dans le tournoi. */
function MatchTime({ match, number, name, teamLabel, saving, onSaveTime }: {
  match: TournamentMatchProgress
  number: number
  name: string
  teamLabel: string
  saving: boolean
  onSaveTime: SaveTime
}) {
  const recorded = playedSeconds(match, number)
  const [draft, setDraft] = useState<number | null>(null)
  const [error, setError] = useState('')
  const seconds = draft ?? recorded
  const fullTime = match.periods * match.minutesPerPeriod * 60
  const lockedReason = match.isLiveInProgress || match.isLiveAwaitingValidation
    ? 'Direct en cours : se modifie depuis le direct.'
    : match.slotColumn !== 0 ? 'Match du calendrier : se modifie sur sa feuille de match.' : ''

  const save = async () => {
    if (match.mode === 'live' && !window.confirm('Ce match a été suivi en direct. La correction remplace l’enregistrement du direct (le déroulé du match ne sera plus consultable). Continuer ?')) return
    setError('')
    try {
      await onSaveTime(match, number, seconds)
      setDraft(null)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Impossible d’enregistrer le temps de jeu.')
    }
  }

  return (
    <li className="space-y-1.5 rounded-xl bg-[#0b1434] p-2.5">
      <p className="truncate text-[13px] font-bold">{match.matchNumber} · {teamLabel}{match.opponent || 'Adversaire'}</p>
      {lockedReason ? (
        <p className="text-xs font-semibold text-indigo-300"><span className="tabular-nums text-white">{formatMinutes(recorded / 60)}</span> · {lockedReason}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <LiveMatchTimeField label={`Temps joué par ${name} contre ${match.opponent || 'l’adversaire'}`} value={seconds} disabled={saving} onChange={setDraft} />
          <button type="button" disabled={saving} onClick={() => setDraft(fullTime)} className="min-h-11 rounded-lg border border-[#4b5fa8] px-2 text-[11px] font-black">
            Match complet
          </button>
          {seconds !== recorded && (
            <button type="button" disabled={saving} onClick={() => void save()} className="min-h-11 rounded-lg bg-amber-300 px-3 text-xs font-black text-[#1c1400] disabled:opacity-60">
              Enregistrer
            </button>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-xs font-bold text-red-300">{error}</p>}
    </li>
  )
}

/** Fenêtre d'un joueur : son temps sur chaque match, à consulter ou à rectifier. */
function PlayerTimeDialog({ tournament, number, name, total, saving, onSaveTime, onClose }: {
  tournament: TournamentItem
  number: number
  name: string
  /** Temps cumulé sur le tournoi, en minutes. */
  total: number
  saving: boolean
  onSaveTime: SaveTime
  onClose: () => void
}) {
  useCloseOnEscape(onClose, saving)
  const matches = tournament.matches
    .filter((match) => match.goalsFor !== null || match.players.length > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.matchNumber - b.matchNumber)

  return (
    <TournamentDialogOverlay labelledBy="tournament-player-time-title" saving={saving} onClose={onClose}>
      <section className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[#3b5bb5] bg-[#121d45] text-white shadow-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#26356b] px-4 py-3">
          <div className="min-w-0">
            <h3 id="tournament-player-time-title" className="font-condensed truncate text-2xl font-extrabold uppercase">{name}</h3>
            <p className="text-xs font-bold text-indigo-300">Temps de jeu sur le tournoi : <span className="tabular-nums text-amber-300">{formatMinutes(total)}</span></p>
          </div>
          <button type="button" disabled={saving} onClick={onClose} aria-label="Fermer" className="grid size-11 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 disabled:opacity-50">
            <X aria-hidden="true" className="size-4" />
          </button>
        </header>
        <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3">
          {matches.map((match) => (
            <MatchTime
              key={match.id}
              match={match}
              number={number}
              name={name}
              teamLabel={tournament.team === 'both' ? `${match.team} · ` : ''}
              saving={saving}
              onSaveTime={onSaveTime}
            />
          ))}
        </ul>
      </section>
    </TournamentDialogOverlay>
  )
}

/** Temps de jeu des convoqués ; toucher un joueur ouvre la fenêtre de ses matchs. */
export function TournamentPlayingTime({ tournament, playerName, saving, onSaveTime }: {
  tournament: TournamentItem
  playerName: (number: number) => string
  saving: boolean
  onSaveTime: SaveTime
}) {
  const [openNumber, setOpenNumber] = useState<number | null>(null)
  const totals = sortByPlayingTime(tournament)
  if (!hasPlayingTime(tournament)) return null
  const max = Math.max(...totals.map((total) => total.minutes))
  const selected = totals.find((total) => total.number === openNumber)

  return (
    <div className="space-y-2.5 rounded-2xl bg-[#121d45] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <h4 className="font-condensed text-xl font-extrabold uppercase">Temps de jeu</h4>
        <span className="text-xs font-bold text-indigo-300">touche un joueur pour voir ses matchs</span>
      </div>
      <ul className="space-y-1">
        {totals.map((total) => {
          const share = max > 0 ? total.minutes / max : 0
          const name = playerName(total.number)
          return (
            <li key={total.number}>
              <button type="button" aria-haspopup="dialog" onClick={() => setOpenNumber(total.number)} className="flex min-h-11 w-full items-center gap-2.5 text-left text-sm font-bold">
                <span className="w-24 shrink-0 truncate">
                  {name}
                  {(total.goals > 0 || total.assists > 0) && (
                    <small className="flex gap-1.5 text-[11px] leading-tight">
                      {total.goals > 0 && <span className="text-emerald-300">⚽ {total.goals}<span className="sr-only"> buts</span></span>}
                      {total.assists > 0 && <span className="text-sky-300">🅰️ {total.assists}<span className="sr-only"> passes</span></span>}
                    </small>
                  )}
                </span>
                <span aria-hidden="true" className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#26356b]">
                  <span
                    className={`tournament-bar block h-full rounded-full ${share < 0.6 ? 'bg-amber-500' : 'bg-emerald-300'}`}
                    style={{ width: `${Math.round(share * 100)}%` }}
                  />
                </span>
                <span className="w-12 shrink-0 text-right tabular-nums">{formatMinutes(total.minutes)}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {selected && (
        <PlayerTimeDialog
          key={selected.number}
          tournament={tournament}
          number={selected.number}
          name={playerName(selected.number)}
          total={selected.minutes}
          saving={saving}
          onSaveTime={onSaveTime}
          onClose={() => setOpenNumber(null)}
        />
      )}
    </div>
  )
}
