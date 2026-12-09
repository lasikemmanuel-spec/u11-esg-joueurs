'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ireStatus, type StatsData } from '@/lib/stats-shared'
import { countMatchesByCompetitionAndVenue, countPlayersWhoPlayedByTeam, getPlayerNumbersWhoPlayedBothTeams, getPlayerNumbersWhoPlayedByTeam } from '@/lib/team-dynamics'
import type { TeamMatchResults } from '@/lib/match-results'
import { Activity, CalendarCheck2, Download, Goal, Handshake, House, Plane, Timer, Users, X } from 'lucide-react'

const sum = (values: (number | null)[]) => values.reduce<number>((acc, v) => acc + (v ?? 0), 0)

export async function exportTeamStatsPdf(stats: StatsData, matchResults: TeamMatchResults) {
  const { players } = stats
  const matchCounts = countMatchesByCompetitionAndVenue([...matchResults.E1, ...matchResults.E2])
  const playersWhoPlayed = countPlayersWhoPlayedByTeam(matchResults.entries)
  const bothTeamNumbers = getPlayerNumbersWhoPlayedBothTeams(matchResults.entries)
  const called = players.filter((player) => player.callUpRate !== null)
  const avgCallUp = called.length
    ? Math.round(sum(called.map((player) => player.callUpRate)) / called.length)
    : null
  const counts = { fair: 0, under: 0, over: 0, none: 0 }
  for (const player of players) counts[ireStatus(player)]++

  const matchCountItems = [
    { label: 'Championnat · domicile', value: matchCounts.championship.home },
    { label: 'Championnat · extérieur', value: matchCounts.championship.away },
    { label: 'Amical · domicile', value: matchCounts.friendly.home },
    { label: 'Amical · extérieur', value: matchCounts.friendly.away },
  ]
  const balance = [
    { label: 'Équilibré', count: counts.fair },
    { label: 'Moins convoqué', count: counts.under },
    { label: 'Plus convoqué', count: counts.over },
    { label: 'Sans données', count: counts.none },
  ]

  const sortedPlayers = [...players].sort((a, b) =>
    (b.goals ?? 0) - (a.goals ?? 0) ||
    (b.minutes ?? 0) - (a.minutes ?? 0) ||
    a.name.localeCompare(b.name, 'fr-FR'),
  )

  const escapeHtml = (value: string) =>
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const printWindow = window.open('', '_blank', 'noopener,noreferrer')
  if (!printWindow) return

  const playerRows = sortedPlayers.map((player) => `
    <tr>
      <td>${escapeHtml(player.name)}</td>
      <td>${player.matchesCalled ?? '—'}</td>
      <td>${player.minutes ?? '—'}</td>
      <td>${player.goals ?? '—'}</td>
      <td>${player.assists ?? '—'}</td>
    </tr>
  `).join('')

  printWindow.document.write(`
    <!doctype html>
    <html lang="fr">
      <head>
        <meta charset="utf-8" />
        <title>Bilan statistique ES Genech U11</title>
        <style>
          @page { size: A4; margin: 12mm; }
          body { font-family: Arial, sans-serif; color: #172554; margin: 0; }
          header { background: #172554; color: white; margin: -12mm -12mm 8mm; padding: 10mm 12mm 8mm; }
          header p { margin: 0 0 2mm; color: #f4ce48; font-size: 10pt; font-weight: bold; letter-spacing: 1px; }
          h1 { margin: 0; font-size: 22pt; }
          h2 { border-bottom: 2px solid #d4af37; padding-bottom: 2mm; margin: 7mm 0 3mm; font-size: 15pt; }
          .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 3mm; }
          .card { border: 1px solid #cbd5e1; border-radius: 3mm; padding: 3mm; }
          .card strong { display: block; margin-top: 1mm; font-size: 18pt; }
          ul { margin: 0; padding-left: 5mm; }
          li { margin: 1.5mm 0; }
          table { width: 100%; border-collapse: collapse; margin-top: 2mm; font-size: 9pt; }
          th, td { border-bottom: 1px solid #cbd5e1; padding: 2mm 1.5mm; text-align: right; }
          th:first-child, td:first-child { text-align: left; }
          th { background: #eef2ff; }
        </style>
      </head>
      <body>
        <header><p>ES GENECH · U11</p><h1>Bilan statistique collectif</h1></header>
        <h2>Vue d’ensemble</h2>
        <div class="grid">
          <div class="card">Effectif<strong>${players.length}</strong></div>
          <div class="card">Présence entraînement<strong>${stats.teamTrainingRate !== null ? `${stats.teamTrainingRate}%` : '—'}</strong></div>
          <div class="card">Taux de convocation<strong>${avgCallUp !== null ? `${avgCallUp}%` : '—'}</strong></div>
          <div class="card">Buts<strong>${sum(players.map((player) => player.goals)).toLocaleString('fr-FR')}</strong></div>
          <div class="card">Passes décisives<strong>${sum(players.map((player) => player.assists)).toLocaleString('fr-FR')}</strong></div>
          <div class="card">Minutes jouées<strong>${sum(players.map((player) => player.minutes)).toLocaleString('fr-FR')}</strong></div>
        </div>
        <h2>Joueurs ayant joué au moins une fois</h2>
        <ul>
          <li>Équipe 1 : <strong>${playersWhoPlayed.E1}</strong></li>
          <li>Équipe 2 : <strong>${playersWhoPlayed.E2}</strong></li>
          <li>Équipe 1 + Équipe 2 : <strong>${bothTeamNumbers.length}</strong></li>
        </ul>
        <h2>Matchs disputés</h2>
        <ul>${matchCountItems.map((item) => `<li>${escapeHtml(item.label)} : <strong>${item.value}</strong></li>`).join('')}</ul>
        <h2>Équilibre des convocations</h2>
        <ul>${balance.map((item) => `<li>${escapeHtml(item.label)} : <strong>${item.count}</strong></li>`).join('')}</ul>
        <h2>Statistiques individuelles</h2>
        <table>
          <thead><tr><th>Joueur</th><th>Conv.</th><th>Min.</th><th>Buts</th><th>Passes</th></tr></thead>
          <tbody>${playerRows}</tbody>
        </table>
        <script>window.onload = () => window.print();</script>
      </body>
    </html>
  `)
  printWindow.document.close()
}

export function TeamStatsSummary({ stats, matchResults }: { stats: StatsData; matchResults: TeamMatchResults }) {
  const { players } = stats
  const matchCounts = countMatchesByCompetitionAndVenue([...matchResults.E1, ...matchResults.E2])
  const playersWhoPlayed = countPlayersWhoPlayedByTeam(matchResults.entries)
  const playerNumbersByTeam = getPlayerNumbersWhoPlayedByTeam(matchResults.entries)
  const playerNumbersBothTeams = getPlayerNumbersWhoPlayedBothTeams(matchResults.entries)
  const [openTeam, setOpenTeam] = useState<'E1' | 'E2' | 'both' | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const openTeamNumbers = openTeam === 'both'
    ? playerNumbersBothTeams
    : openTeam
      ? playerNumbersByTeam[openTeam]
      : []

  useEffect(() => {
    if (!openTeam) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenTeam(null)
    }
    const frame = window.requestAnimationFrame(() => closeButtonRef.current?.focus())
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('keydown', closeOnEscape)
      document.body.style.overflow = previousOverflow
    }
  }, [openTeam])
  const called = players.filter((p) => p.callUpRate !== null)
  const avgCallUp = called.length ? Math.round(sum(called.map((p) => p.callUpRate)) / called.length) : null
  const counts = { fair: 0, under: 0, over: 0, none: 0 }
  for (const p of players) counts[ireStatus(p)]++

  const items = [
    {
      label: 'Présence entraînement',
      value: stats.teamTrainingRate !== null ? `${stats.teamTrainingRate}%` : '—',
      icon: Activity,
      color: 'text-sky-600 dark:text-sky-300',
    },
    {
      label: 'Taux de convocation',
      value: avgCallUp !== null ? `${avgCallUp}%` : '—',
      icon: CalendarCheck2,
      color: 'text-violet-600 dark:text-violet-300',
    },
    {
      label: 'Buts',
      value: sum(players.map((p) => p.goals)).toLocaleString('fr-FR'),
      icon: Goal,
      color: 'text-amber-600 dark:text-amber-300',
    },
    {
      label: 'Passes décisives',
      value: sum(players.map((p) => p.assists)).toLocaleString('fr-FR'),
      icon: Handshake,
      color: 'text-emerald-600 dark:text-emerald-300',
    },
    {
      label: 'Minutes jouées',
      value: sum(players.map((p) => p.minutes)).toLocaleString('fr-FR'),
      icon: Timer,
      color: 'text-rose-600 dark:text-rose-300',
    },
  ]
  const totalWithStatus = counts.fair + counts.under + counts.over + counts.none
  const balance = [
    { key: 'fair', label: 'Équilibré', count: counts.fair, color: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-300' },
    { key: 'under', label: 'Moins convoqué', count: counts.under, color: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-300' },
    { key: 'over', label: 'Plus convoqué', count: counts.over, color: 'bg-rose-500', text: 'text-rose-700 dark:text-rose-300' },
    { key: 'none', label: 'Sans données', count: counts.none, color: 'bg-slate-400', text: 'text-muted-foreground' },
  ]
  const matchCountItems = [
    { key: 'championship-home', label: 'Championnat · domicile', value: matchCounts.championship.home, icon: House },
    { key: 'championship-away', label: 'Championnat · extérieur', value: matchCounts.championship.away, icon: Plane },
    { key: 'friendly-home', label: 'Amical · domicile', value: matchCounts.friendly.home, icon: House },
    { key: 'friendly-away', label: 'Amical · extérieur', value: matchCounts.friendly.away, icon: Plane },
  ]


  return (
    <section
      aria-labelledby="team-stats-title"
      className="overflow-hidden rounded-3xl border-2 border-[#d4af37]/50 bg-card shadow-lg shadow-[#172554]/10"
    >
      <header className="relative isolate overflow-hidden border-b border-[#d4af37]/50 bg-gradient-to-br from-[#101b40] via-[#1d397f] to-[#12224e] px-4 py-4 text-white sm:px-5">
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 -z-10 size-40 rounded-full bg-sky-300/10 blur-2xl" />
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-[#e0bd43]/50 bg-[#e0bd43]/15 text-[#f0cf68]">
              <Activity aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">ES Genech · U11</p>
              <h2 id="team-stats-title" className="truncate text-lg font-black sm:text-xl">Bilan collectif</h2>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white/85">
            <Users aria-hidden="true" className="size-3.5 text-amber-300" />
            {players.length} joueurs
          </span>
        </div>
        <button
          type="button"
          onClick={() => void exportTeamStatsPdf(stats, matchResults)}
          className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-amber-300/50 bg-amber-300 px-4 text-sm font-black text-[#172554] shadow-lg transition hover:bg-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Download aria-hidden="true" className="size-4" />
          Télécharger le bilan PDF
        </button>
      </header>

      <div className="flex flex-col gap-4 p-3.5 sm:gap-5 sm:p-5">
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {items.map(({ label, value, icon: Icon, color }, index) => (
            <div
              key={label}
              className={`flex min-h-[88px] flex-col justify-between rounded-2xl border border-border/70 bg-gradient-to-br from-muted/70 to-muted/30 p-3 ${
                index === items.length - 1 ? 'col-span-2 sm:col-span-1' : ''
              }`}
            >
              <dt className="flex items-center gap-1.5 text-[11px] font-semibold leading-tight text-muted-foreground">
                <Icon aria-hidden="true" className={`size-3.5 shrink-0 ${color}`} />
                {label}
              </dt>
              <dd className="font-mono text-2xl font-black tabular-nums tracking-tight text-foreground">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="rounded-2xl border border-border/70 bg-muted/30 p-3 sm:p-4">
          <h3 className="mb-2.5 text-xs font-extrabold text-foreground">Joueurs ayant joué au moins 1 fois</h3>
          <dl className="grid grid-cols-3 gap-1.5 sm:gap-2">
            <div className="flex min-h-[68px] flex-col justify-between rounded-xl border border-sky-500/20 bg-card p-2 sm:min-h-[72px] sm:p-3">
              <dt className="flex min-h-8 items-start gap-1 text-[9px] font-semibold leading-tight text-muted-foreground sm:min-h-0 sm:items-center sm:text-[11px]">
                <Users aria-hidden="true" className="size-3.5 shrink-0 text-sky-600 dark:text-sky-300" />
                <span>Équipe 1</span>
              </dt>
              <dd>
                <button
                  type="button"
                  onClick={() => setOpenTeam('E1')}
                  aria-label={`Voir les ${playersWhoPlayed.E1} joueurs ayant joué en équipe 1`}
                  className="rounded-lg font-mono text-lg font-black tabular-nums text-foreground underline decoration-transparent underline-offset-4 transition hover:text-sky-700 hover:decoration-sky-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] dark:text-xl dark:hover:text-sky-300"
                >
                  {playersWhoPlayed.E1.toLocaleString('fr-FR')}
                </button>
              </dd>
            </div>
            <div className="flex min-h-[68px] flex-col justify-between rounded-xl border border-amber-500/20 bg-card p-2 sm:min-h-[72px] sm:p-3">
              <dt className="flex min-h-8 items-start gap-1 text-[9px] font-semibold leading-tight text-muted-foreground sm:min-h-0 sm:items-center sm:text-[11px]">
                <Users aria-hidden="true" className="size-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
                <span>Équipe 2</span>
              </dt>
              <dd>
                <button
                  type="button"
                  onClick={() => setOpenTeam('E2')}
                  aria-label={`Voir les ${playersWhoPlayed.E2} joueurs ayant joué en équipe 2`}
                  className="rounded-lg font-mono text-lg font-black tabular-nums text-foreground underline decoration-transparent underline-offset-4 transition hover:text-amber-700 hover:decoration-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] dark:text-xl dark:hover:text-amber-300"
                >
                  {playersWhoPlayed.E2.toLocaleString('fr-FR')}
                </button>
              </dd>
            </div>
            <div className="flex min-h-[68px] flex-col justify-between rounded-xl border border-violet-500/20 bg-card p-2 sm:min-h-[72px] sm:p-3">
              <dt className="flex min-h-8 items-start gap-1 text-[9px] font-semibold leading-tight text-muted-foreground sm:min-h-0 sm:items-center sm:text-[11px]">
                <Users aria-hidden="true" className="size-3.5 shrink-0 text-violet-600 dark:text-violet-300" />
                <span>Les 2 équipes</span>
              </dt>
              <dd>
                <button
                  type="button"
                  onClick={() => setOpenTeam('both')}
                  aria-label={`Voir les ${playerNumbersBothTeams.length} joueurs ayant joué dans les deux équipes`}
                  className="rounded-lg font-mono text-lg font-black tabular-nums text-foreground underline decoration-transparent underline-offset-4 transition hover:text-violet-700 hover:decoration-violet-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] dark:text-xl dark:hover:text-violet-300"
                >
                  {playerNumbersBothTeams.length.toLocaleString('fr-FR')}
                </button>
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-2xl border border-border/70 bg-muted/30 p-3 sm:p-4">
          <h3 className="mb-2.5 text-xs font-extrabold text-foreground">Matchs disputés</h3>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {matchCountItems.map(({ key, label, value, icon: Icon }) => (
              <div key={key} className="flex min-h-[72px] flex-col justify-between rounded-xl border border-border/70 bg-card p-3">
                <dt className="flex items-center gap-1.5 text-[11px] font-semibold leading-tight text-muted-foreground">
                  <Icon aria-hidden="true" className="size-3.5 shrink-0 text-sky-600 dark:text-sky-300" />
                  {label}
                </dt>
                <dd className="font-mono text-xl font-black tabular-nums text-foreground">{value.toLocaleString('fr-FR')}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="rounded-2xl border border-border/70 bg-muted/30 p-3 sm:p-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-foreground">Équilibre des convocations</h3>
            <span className="text-[10px] font-medium text-muted-foreground">IRE · {totalWithStatus} joueurs</span>
          </div>
          <div
            role="img"
            aria-label={balance.map(({ label, count }) => `${count} ${label.toLocaleLowerCase('fr-FR')}`).join(', ')}
            className="flex h-2.5 overflow-hidden rounded-full bg-muted"
          >
            {balance.map(({ key, count, color }) => (
              <span
                key={key}
                className={`${color} transition-[width]`}
                style={{ width: totalWithStatus > 0 ? `${(count / totalWithStatus) * 100}%` : '0%' }}
              />
            ))}
          </div>
          <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
            {balance.map(({ key, label, count, color, text }) => (
              <li key={key} className="flex min-w-0 items-center gap-1.5 text-[11px]">
                <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${color}`} />
                <span className={`truncate font-semibold ${text}`}>{label}</span>
                <span className="ml-auto font-mono font-black text-foreground">{count}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {openTeam && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={openTeam === 'both'
            ? 'Joueurs ayant joué dans les deux équipes'
            : `Joueurs ayant joué en équipe ${openTeam === 'E1' ? '1' : '2'}`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpenTeam(null)
          }}
          className="fixed inset-0 z-[150] flex items-end justify-center bg-[#07102a]/80 p-2 backdrop-blur-sm sm:items-center sm:p-5"
        >
          <section className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border-2 border-[#d4af37]/70 bg-card shadow-2xl">
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#d4af37]/50 bg-gradient-to-r from-[#172554] via-[#1e3a8a] to-[#172554] px-4 py-3 text-white sm:px-5 sm:py-4">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">ES Genech · U11</p>
                <h3 className="mt-1 text-lg font-black">
                  {openTeam === 'both'
                    ? 'Joueurs des 2 équipes'
                    : `Joueurs équipe ${openTeam === 'E1' ? '1' : '2'}`}
                </h3>
                <p className="mt-1 text-xs font-semibold text-white/65">
                  {openTeamNumbers.length} joueur{openTeamNumbers.length === 1 ? '' : 's'}
                </p>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => setOpenTeam(null)}
                aria-label="Fermer la liste"
                className="grid size-11 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
              {openTeamNumbers.length === 0 ? (
                <p className="rounded-xl border border-border bg-muted/40 p-5 text-center text-sm font-semibold text-muted-foreground">
                  Aucun joueur enregistré dans cette équipe.
                </p>
              ) : (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {openTeamNumbers.map((number) => {
                    const player = players.find((item) => item.number === number)
                    return (
                      <li key={number} className="flex min-h-12 items-center gap-2.5 rounded-xl border border-border/70 bg-muted/30 px-3 py-2">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#172554] text-xs font-black tabular-nums text-amber-300">
                          {number}
                        </span>
                        <span className="min-w-0 text-sm font-black leading-tight text-foreground">
                          {player?.name ?? `Joueur n°${number}`}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </section>
        </div>,
        document.body,
      )}
    </section>
  )
}
