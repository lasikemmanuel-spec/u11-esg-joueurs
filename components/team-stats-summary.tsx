'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ireStatus, type StatsData } from '@/lib/stats-shared'
import { countMatchesByCompetitionAndVenue, countPlayersWhoPlayedByTeam, getPlayerNumbersWhoPlayedBothTeams, getPlayerNumbersWhoPlayedByTeam } from '@/lib/team-dynamics'
import type { TeamMatchResults } from '@/lib/match-results'
import { Activity, CalendarCheck2, Download, Goal, Handshake, House, Plane, Timer, Users, X } from 'lucide-react'

const sum = (values: (number | null)[]) => values.reduce<number>((acc, v) => acc + (v ?? 0), 0)

export async function exportTeamStatsPdf(stats: StatsData, matchResults: TeamMatchResults) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const { players } = stats
  const matchCounts = countMatchesByCompetitionAndVenue([...matchResults.E1, ...matchResults.E2])
  const playersWhoPlayed = countPlayersWhoPlayedByTeam(matchResults.entries)
  const bothTeamNumbers = getPlayerNumbersWhoPlayedBothTeams(matchResults.entries)
  const playerNumbersByTeam = getPlayerNumbersWhoPlayedByTeam(matchResults.entries)
  const called = players.filter((player) => player.callUpRate !== null)
  const avgCallUp = called.length
    ? Math.round(sum(called.map((player) => player.callUpRate)) / called.length)
    : null
  const counts = { fair: 0, under: 0, over: 0, none: 0 }
  for (const player of players) counts[ireStatus(player)]++

  const balance = [
    { label: 'Équilibré', count: counts.fair },
    { label: 'Moins convoqué', count: counts.under },
    { label: 'Plus convoqué', count: counts.over },
    { label: 'Sans données', count: counts.none },
  ]

  const BLUE = [23, 37, 84] as const
  const BLUE_LIGHT = [30, 58, 138] as const
  const GOLD = [212, 175, 55] as const
  const GOLD_LIGHT = [244, 206, 72] as const
  const INK = [23, 37, 84] as const

  let logoData: string | null = null
  try {
    const response = await fetch('/images/logo-esg.png')
    if (response.ok) {
      const blob = await response.blob()
      logoData = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error('Logo unreadable'))
        reader.readAsDataURL(blob)
      })
    }
  } catch {
    logoData = null
  }

  const addFooter = (pageNumber: number) => {
    doc.setFillColor(...GOLD)
    doc.rect(0, 200, 297, 10, 'F')
    doc.setTextColor(...BLUE)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.text('ES GENECH · U11', 38, 206)
    doc.text(`Saison 2026-2027  ·  ${pageNumber}/9`, 286, 206, { align: 'right' })
  }

  const addLogo = (x: number, y: number, size: number) => {
    if (logoData) doc.addImage(logoData, 'PNG', x, y, size, size)
  }

  const addHeader = (title: string, subtitle: string, pageNumber: number) => {
    doc.setFillColor(...GOLD)
    doc.rect(0, 0, 30, 210, 'F')
    doc.setFillColor(...BLUE)
    doc.rect(30, 0, 267, 30, 'F')
    addLogo(4, 7, 22)
    doc.setTextColor(...GOLD_LIGHT)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.text('ES GENECH', 15, 170, { align: 'center', angle: 90 })
    doc.setTextColor(255, 255, 255)
    doc.setFontSize(18)
    doc.text(title, 40, 14)
    doc.setTextColor(...GOLD_LIGHT)
    doc.setFontSize(9)
    doc.text(subtitle, 40, 22)
    doc.setTextColor(...BLUE)
    addFooter(pageNumber)
  }

  const addCard = (x: number, y: number, w: number, h: number, label: string, value: string, accent: readonly [number, number, number] = GOLD) => {
    doc.setFillColor(248, 250, 252)
    doc.setDrawColor(...accent)
    doc.setLineWidth(0.8)
    doc.roundedRect(x, y, w, h, 4, 4, 'FD')
    doc.setTextColor(...BLUE)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.text(doc.splitTextToSize(label, w - 8), x + 4, y + 7)
    doc.setFontSize(22)
    doc.text(value, x + 4, y + h - 5)
  }

  const addSectionTitle = (title: string, y: number) => {
    doc.setTextColor(...BLUE)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.text(title, 38, y)
    doc.setDrawColor(...GOLD)
    doc.setLineWidth(1)
    doc.line(38, y + 3, 286, y + 3)
  }

  const playerName = (number: number) => {
    const player = players.find((item) => item.number === number)
    return player?.name ?? `Joueur n°${number}`
  }

  const teamResults = (team: 'E1' | 'E2') => {
    const results = matchResults.E1 && team === 'E1' ? matchResults.E1 : matchResults.E2
    return {
      wins: results.filter((match) => match.outcome === 'win').length,
      draws: results.filter((match) => match.outcome === 'draw').length,
      losses: results.filter((match) => match.outcome === 'loss').length,
      goalsFor: results.reduce((total, match) => total + match.goalsFor, 0),
      goalsAgainst: results.reduce((total, match) => total + match.goalsAgainst, 0),
      matches: results,
    }
  }

  // Page 1 — cover
  doc.setFillColor(...GOLD)
  doc.rect(0, 0, 148.5, 210, 'F')
  doc.setFillColor(...BLUE)
  doc.rect(148.5, 0, 148.5, 210, 'F')
  addLogo(40, 65, 68)
  doc.setTextColor(...GOLD_LIGHT)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(30)
  doc.text('Bilan', 164, 75)
  doc.text('Statistique', 164, 92)
  doc.text('U11', 164, 109)
  doc.setFontSize(12)
  doc.text('SAISON 2026-2027', 164, 123)

  // Page 2 — overview
  doc.addPage()
  addHeader('Bilan collectif', 'Vue d’ensemble', 2)
  addSectionTitle('Statistiques générales', 38)
  addCard(38, 45, 76, 31, 'Présence entraînement', stats.teamTrainingRate !== null ? `${stats.teamTrainingRate}%` : '—', [56, 189, 248])
  addCard(120, 45, 76, 31, 'Taux convocation', avgCallUp !== null ? `${avgCallUp}%` : '—', [139, 92, 246])
  addCard(202, 45, 76, 31, 'Effectif', `${players.length}`, GOLD)
  addCard(38, 82, 76, 31, 'Buts', sum(players.map((player) => player.goals)).toLocaleString('fr-FR'), GOLD)
  addCard(120, 82, 76, 31, 'Passes décisives', sum(players.map((player) => player.assists)).toLocaleString('fr-FR'), [16, 185, 129])
  addCard(202, 82, 76, 31, 'Minutes', sum(players.map((player) => player.minutes)).toLocaleString('fr-FR'), [244, 63, 94])
  addSectionTitle('Joueurs ayant joué', 124)
  addCard(38, 131, 76, 31, 'Équipe 1', `${playersWhoPlayed.E1}`, [56, 189, 248])
  addCard(120, 131, 76, 31, 'Équipe 2', `${playersWhoPlayed.E2}`, [249, 115, 22])
  addCard(202, 131, 76, 31, 'Les 2 équipes', `${bothTeamNumbers.length}`, [139, 92, 246])

  // Page 3 — team results
  doc.addPage()
  addHeader('Résultats des équipes', 'Équipe 1 & Équipe 2', 3)
  const e1 = teamResults('E1')
  const e2 = teamResults('E2')
  addSectionTitle('Équipe 1', 38)
  addCard(38, 45, 44, 30, 'Matchs', `${e1.matches.length}`)
  addCard(88, 45, 44, 30, 'Victoires', `${e1.wins}`, [16, 185, 129])
  addCard(138, 45, 44, 30, 'Buts', `${e1.goalsFor}`, GOLD)
  addCard(188, 45, 44, 30, 'Défaites', `${e1.losses}`, [244, 63, 94])
  addSectionTitle('Équipe 2', 92)
  addCard(38, 99, 44, 30, 'Matchs', `${e2.matches.length}`)
  addCard(88, 99, 44, 30, 'Victoires', `${e2.wins}`, [16, 185, 129])
  addCard(138, 99, 44, 30, 'Buts', `${e2.goalsFor}`, GOLD)
  addCard(188, 99, 44, 30, 'Défaites', `${e2.losses}`, [244, 63, 94])

  // Page 4 — match history
  doc.addPage()
  addHeader('Derniers matchs', 'Résultats enregistrés', 4)
  addSectionTitle('Équipe 1', 38)
  let resultY = 45
  for (const match of [...e1.matches].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)) {
    doc.setFillColor(248, 250, 252)
    doc.roundedRect(38, resultY, 118, 14, 3, 3, 'F')
    doc.setTextColor(...INK)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.text(`${match.date} · ${match.opponent ?? 'Adversaire'}`, 42, resultY + 9)
    doc.text(`${match.goalsFor} - ${match.goalsAgainst}`, 151, resultY + 9, { align: 'right' })
    resultY += 17
  }
  addSectionTitle('Équipe 2', 132)
  resultY = 139
  for (const match of [...e2.matches].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3)) {
    doc.setFillColor(248, 250, 252)
    doc.roundedRect(38, resultY, 118, 14, 3, 3, 'F')
    doc.setTextColor(...INK)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.text(`${match.date} · ${match.opponent ?? 'Adversaire'}`, 42, resultY + 9)
    doc.text(`${match.goalsFor} - ${match.goalsAgainst}`, 151, resultY + 9, { align: 'right' })
    resultY += 17
  }

  // Page 5 — participation
  doc.addPage()
  addHeader('Participation', 'Joueurs ayant joué', 5)
  addSectionTitle('Effectif unique', 38)
  const allPlayed = [...new Set([...playerNumbersByTeam.E1, ...playerNumbersByTeam.E2])].sort((a, b) => a - b)
  allPlayed.slice(0, 36).forEach((number, index) => {
    const column = index % 4
    const row = Math.floor(index / 4)
    const x = 38 + column * 62
    const y = 45 + row * 10
    doc.setFillColor(248, 250, 252)
    doc.roundedRect(x, y, 56, 8, 2, 2, 'F')
    doc.setTextColor(...INK)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7)
    doc.text(playerName(number), x + 3, y + 5)
  })

  // Page 6 — top goals
  doc.addPage()
  addHeader('Classement offensif', 'Buteurs', 6)
  addSectionTitle('Top buteurs', 38)
  const topScorers = [...players].sort((a, b) => (b.goals ?? 0) - (a.goals ?? 0) || a.name.localeCompare(b.name, 'fr-FR')).slice(0, 14)
  topScorers.forEach((player, index) => {
    const y = 45 + index * 10
    doc.setFillColor(index < 3 ? 255 : 248, index < 3 ? 248 : 250, index < 3 ? 225 : 252)
    doc.roundedRect(38, y, 248, 8, 2, 2, 'F')
    doc.setTextColor(...INK)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.text(`${index + 1}. ${player.name}`, 42, y + 5)
    doc.text(`${player.goals ?? 0} but${(player.goals ?? 0) === 1 ? '' : 's'}`, 282, y + 5, { align: 'right' })
  })

  // Page 7 — minutes
  doc.addPage()
  addHeader('Temps de jeu', 'Classement des minutes', 7)
  addSectionTitle('Joueurs les plus utilisés', 38)
  const topMinutes = [...players].sort((a, b) => (b.minutes ?? 0) - (a.minutes ?? 0) || a.name.localeCompare(b.name, 'fr-FR')).slice(0, 14)
  topMinutes.forEach((player, index) => {
    const y = 45 + index * 10
    doc.setFillColor(248, 250, 252)
    doc.roundedRect(38, y, 248, 8, 2, 2, 'F')
    doc.setTextColor(...INK)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.text(`${index + 1}. ${player.name}`, 42, y + 5)
    doc.setTextColor(...BLUE_LIGHT)
    doc.text(`${player.minutes ?? 0} min`, 282, y + 5, { align: 'right' })
  })

  // Page 8 — convocations
  doc.addPage()
  addHeader('Convocations', 'Équilibre et participation', 8)
  addSectionTitle('Équilibre des convocations', 38)
  balance.forEach((item, index) => {
    const x = 38 + (index % 2) * 124
    const y = 45 + Math.floor(index / 2) * 42
    addCard(x, y, 118, 34, item.label, `${item.count}`)
  })
  addSectionTitle('Indicateurs collectifs', 132)
  addCard(38, 139, 76, 34, 'Taux convocation', avgCallUp !== null ? `${avgCallUp}%` : '—', [139, 92, 246])
  addCard(120, 139, 76, 34, 'Effectif', `${players.length}`, GOLD)
  addCard(202, 139, 76, 34, 'Minutes', `${sum(players.map((player) => player.minutes)).toLocaleString('fr-FR')}`, [244, 63, 94])

  // Page 9 — lists
  doc.addPage()
  addHeader('Listes des joueurs', 'Équipes E1 / E2', 9)
  const lists = [
    { title: 'Équipe 1', numbers: playerNumbersByTeam.E1, x: 38, color: [56, 189, 248] as const },
    { title: 'Équipe 2', numbers: playerNumbersByTeam.E2, x: 120, color: [249, 115, 22] as const },
    { title: 'Les 2 équipes', numbers: bothTeamNumbers, x: 202, color: [139, 92, 246] as const },
  ]
  lists.forEach((list) => {
    doc.setTextColor(...INK)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.text(`${list.title} · ${list.numbers.length}`, list.x, 42)
    doc.setDrawColor(list.color[0], list.color[1], list.color[2])
    doc.setLineWidth(1)
    doc.line(list.x, 45, list.x + 76, 45)
    list.numbers.slice(0, 13).forEach((number, index) => {
      const y = 52 + index * 10
      doc.setFillColor(248, 250, 252)
      doc.roundedRect(list.x, y, 76, 8, 2, 2, 'F')
      doc.setTextColor(...INK)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7)
      doc.text(doc.splitTextToSize(playerName(number), 68)[0] ?? '', list.x + 3, y + 5)
    })
  })

  doc.save('bilan-statistiques-es-genech-u11.pdf')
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
          className="mt-3 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-amber-300/50 bg-amber-300 px-3 text-xs font-black text-[#172554] shadow-md transition hover:bg-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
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
