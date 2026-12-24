'use client'

import { useState } from 'react'
import { getTeamResults, type Outcome, type TeamKey, type TeamResult } from '@/lib/season-stats'
import type { MatchSheetEntry } from '@/lib/match-results'

const WORDS: Record<Outcome, { letter: string; word: string; badge: string }> = {
  win: { letter: 'V', word: 'Victoire', badge: 'bg-[#f2c744] text-[#14214f]' },
  draw: { letter: 'N', word: 'Nul', badge: 'bg-muted text-foreground' },
  loss: { letter: 'D', word: 'Défaite', badge: 'bg-[#14214f] text-white' },
}

const shortDate = (date: string) => {
  const iso = date.match(/^\d{4}-(\d{1,2})-(\d{1,2})$/)
  return iso ? `${iso[2].padStart(2, '0')}/${iso[1].padStart(2, '0')}` : date.slice(0, 5)
}

export function TeamSwitch({ team, onChange, onNavy = false }: { team: TeamKey; onChange: (team: TeamKey) => void; onNavy?: boolean }) {
  const idle = onNavy ? 'border-[#7785bd] text-white' : 'border-border bg-card text-foreground'
  return (
    <div role="group" aria-label="Équipe" className="flex gap-1.5">
      {(['E1', 'E2'] as const).map((key) => (
        <button
          key={key}
          type="button"
          aria-pressed={team === key}
          onClick={() => onChange(key)}
          className={`min-h-11 flex-1 rounded-full border text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] ${
            team === key ? 'border-[#f2c744] bg-[#f2c744] text-[#14214f]' : idle
          }`}
        >
          Équipe {key === 'E1' ? '1' : '2'}
        </button>
      ))}
    </div>
  )
}

/** Tableau de score d'une équipe, avec l'écart de buts match après match. */
export function SeasonScoreboard({ entries, team, onTeamChange }: {
  entries: MatchSheetEntry[]
  team: TeamKey
  onTeamChange: (team: TeamKey) => void
}) {
  const results = getTeamResults(entries, team)
  const [selected, setSelected] = useState<number | null>(null)
  const index = selected !== null && selected < results.length ? selected : results.length - 1
  const match: TeamResult | undefined = results[index]
  const count = (outcome: Outcome) => results.filter((result) => result.outcome === outcome).length
  const goalsFor = results.reduce((sum, result) => sum + result.goalsFor, 0)
  const goalsAgainst = results.reduce((sum, result) => sum + result.goalsAgainst, 0)
  const maxGap = Math.max(1, ...results.map((result) => Math.abs(result.goalsFor - result.goalsAgainst)))

  return (
    <section aria-label="Résultats de la saison" className="rounded-2xl bg-[#14214f] p-4 text-white">
      <TeamSwitch onNavy team={team} onChange={(next) => { setSelected(null); onTeamChange(next) }} />
      {!match ? (
        <p className="mt-4 text-sm text-[#c3cbea]">Aucun score saisi pour cette équipe.</p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
            <p className="text-sm">
              <span className="block text-6xl font-black leading-none tabular-nums text-[#f2c744]">{count('win')}</span>
              victoire{count('win') > 1 ? 's' : ''} en {results.length} match{results.length > 1 ? 's' : ''}
            </p>
            <p className="text-right text-sm text-[#c3cbea]">
              {count('draw')} nul{count('draw') > 1 ? 's' : ''}, {count('loss')} défaite{count('loss') > 1 ? 's' : ''}<br />
              {goalsFor} buts marqués, {goalsAgainst} encaissés
            </p>
          </div>
          <h3 className="mb-1.5 mt-5 text-sm font-semibold text-[#c3cbea]">Écart de buts, match après match</h3>
          <div className="flex gap-1 overflow-x-auto">
            {results.map((result, position) => {
              const gap = result.goalsFor - result.goalsAgainst
              const height = `${(Math.abs(gap) / maxGap) * 100}%`
              return (
                <button
                  key={`${result.date}-${position}`}
                  type="button"
                  aria-pressed={position === index}
                  aria-label={`${result.date}, ${result.opponent}, ${result.goalsFor} à ${result.goalsAgainst}`}
                  onClick={() => setSelected(position)}
                  className={`min-w-7 flex-1 rounded-md py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f2c744] ${position === index ? 'bg-[#2b3a78]' : ''}`}
                >
                  <span className="flex h-12 items-end justify-center">
                    <span className="w-3.5 rounded-t bg-[#f2c744]" style={{ height: gap > 0 ? height : 0 }} />
                  </span>
                  <span className="block h-0.5 bg-[#6f7db5]" />
                  <span className="flex h-12 items-start justify-center">
                    <span className="w-3.5 rounded-b bg-[#8ea2ee]" style={{ height: gap < 0 ? height : 0 }} />
                  </span>
                  <span className="block text-xs font-bold">{WORDS[result.outcome].letter}</span>
                </button>
              )
            })}
          </div>
          <p aria-live="polite" className="mt-3 text-sm">
            {match.date} contre {match.opponent} : {match.goalsFor} à {match.goalsAgainst}.
          </p>
        </>
      )}
    </section>
  )
}

/** Liste des résultats d'une équipe, le plus récent en premier. */
export function TeamResultList({ entries, team }: { entries: MatchSheetEntry[]; team: TeamKey }) {
  const results = getTeamResults(entries, team).reverse()
  if (results.length === 0) return <p className="rounded-xl border border-border p-4 text-sm text-muted-foreground">Aucun score saisi pour cette équipe.</p>

  return (
    <ul className="flex flex-col gap-2">
      {results.map((result, position) => (
        <li key={`${result.date}-${position}`} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
          <span className={`w-14 shrink-0 rounded-lg py-1.5 text-center text-xl font-black tabular-nums ${WORDS[result.outcome].badge}`}>
            {result.goalsFor}-{result.goalsAgainst}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block break-words font-bold">{result.opponent}</span>
            <span className="block text-xs text-muted-foreground">
              {shortDate(result.date)}{result.homeAway ? `, ${result.homeAway.toLocaleLowerCase('fr-FR')}` : ''}
            </span>
          </span>
          <span className="shrink-0 text-right text-xs text-muted-foreground">
            <span className="block text-sm font-bold text-foreground">{WORDS[result.outcome].word}</span>
            {result.playerCount > 0 && `${result.playerCount} joueurs`}
          </span>
        </li>
      ))}
    </ul>
  )
}
