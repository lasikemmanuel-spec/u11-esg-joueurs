'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ireStatus, type StatsData } from '@/lib/stats-shared'
import { countMatchesByCompetitionAndVenue, countPlayersWhoPlayedByTeam, getPlayerNumbersWhoPlayedBothTeams, getPlayerNumbersWhoPlayedByTeam } from '@/lib/team-dynamics'
import type { TeamMatchResults } from '@/lib/match-results'
import type { Convocation } from '@/lib/convocations'
import type { PublicPlayer } from '@/lib/players'
import type { TrainingAttendanceSession } from '@/lib/training-attendance-shared'
import { getPlayersWithRepeatedTrainingAbsences, isCountedTrainingStatus } from '@/lib/training-attendance-metrics'
import { Activity, AlertTriangle, ArrowUpRight, CalendarCheck2, Download, Goal, Handshake, House, Plane, Timer, Users, X } from 'lucide-react'

const sum = (values: (number | null)[]) => values.reduce<number>((acc, v) => acc + (v ?? 0), 0)

export async function exportTeamStatsPdf(
  stats: StatsData,
  matchResults: TeamMatchResults,
  trainingAttendance: TrainingAttendanceSession[],
  convocations: Convocation[],
  presentCounts: Record<string, number>,
) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const { players } = stats
  const monthlyTraining = new Map<string, { present: number; counted: number; sessions: number }>()
  for (const session of trainingAttendance) {
    if (session.cancellation || !/^\d{4}-\d{2}-\d{2}$/.test(session.date)) continue
    const key = session.date.slice(0, 7)
    const month = monthlyTraining.get(key) ?? { present: 0, counted: 0, sessions: 0 }
    let sessionCounted = 0
    for (const player of players) {
      const status = session.playerStatuses[player.number]?.trim() ?? ''
      if (!isCountedTrainingStatus(status)) continue
      month.counted += 1
      sessionCounted += 1
      if (status === 'P') month.present += 1
    }
    if (sessionCounted > 0) month.sessions += 1
    monthlyTraining.set(key, month)
  }
  const monthlyTrainingRows = [...monthlyTraining.entries()].sort(([a], [b]) => a.localeCompare(b))
  const dateToKey = (value: string) => {
    const isoDate = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
    if (isoDate) return `${isoDate[1]}-${isoDate[2].padStart(2, '0')}-${isoDate[3].padStart(2, '0')}`
    const frenchDate = value.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/)
    if (frenchDate) return `${frenchDate[3]}-${frenchDate[2].padStart(2, '0')}-${frenchDate[1].padStart(2, '0')}`
    return null
  }
  const saturdayMatches = new Map<string, { e1: number; e2: number; present: number }>()
  for (const player of convocations) {
    for (const match of player.matches) {
      const key = dateToKey(match.date)
      if (!key) continue
      const [year, month, day] = key.split('-').map(Number)
      if (new Date(year, month - 1, day, 12).getDay() !== 6) continue
      const counts = saturdayMatches.get(key) ?? { e1: 0, e2: 0, present: 0 }
      if (match.team === 'E1' || match.team === 'E1+E2') counts.e1 += 1
      if (match.team === 'E2' || match.team === 'E1+E2') counts.e2 += 1
      if (match.status === 'present') counts.present += 1
      saturdayMatches.set(key, counts)
    }
  }
  for (const [date, count] of Object.entries(presentCounts)) {
    const key = dateToKey(date)
    const match = key ? saturdayMatches.get(key) : undefined
    if (match) match.present = count
  }
  const saturdayMatchRows = [...saturdayMatches.entries()].sort(([a], [b]) => a.localeCompare(b))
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
    doc.setTextColor(...GOLD_LIGHT)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.text(`ES GENECH · U11  ·  ${pageNumber}/10`, 286, 202, { align: 'right' })
  }

  const addLogo = (x: number, y: number, size: number) => {
    if (logoData) doc.addImage(logoData, 'PNG', x, y, size, size)
  }

  const addHeader = (title: string, subtitle: string, pageNumber: number) => {
    doc.setFillColor(...GOLD)
    doc.rect(0, 0, 104, 210, 'F')
    doc.setFillColor(...BLUE)
    doc.rect(104, 0, 193, 210, 'F')
    addLogo(18, 58, 68)
    doc.setTextColor(...GOLD_LIGHT)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.text('ES GENECH', 52, 145, { align: 'center' })
    doc.setFontSize(9)
    doc.text('ENTENTE SPORTIVE', 52, 153, { align: 'center' })
    doc.setTextColor(255, 255, 255)
    doc.setFontSize(20)
    doc.text(title, 118, 22)
    doc.setTextColor(...GOLD_LIGHT)
    doc.setFontSize(11)
    doc.text(subtitle, 118, 29)
    doc.setTextColor(255, 255, 255)
    addFooter(pageNumber)
  }

  const addCard = (x: number, y: number, w: number, h: number, label: string, value: string, accent: readonly [number, number, number] = GOLD) => {
    doc.setFillColor(255, 255, 255)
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
    doc.setTextColor(...GOLD_LIGHT)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.text(title, 118, y)
    doc.setDrawColor(...GOLD_LIGHT)
    doc.setLineWidth(1)
    doc.line(118, y + 3, 286, y + 3)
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
  addCard(118, 45, 50, 31, 'Présence entraînement', stats.teamTrainingRate !== null ? `${stats.teamTrainingRate}%` : '—', [56, 189, 248])
  addCard(174, 45, 50, 31, 'Taux convocation', avgCallUp !== null ? `${avgCallUp}%` : '—', [139, 92, 246])
  addCard(230, 45, 50, 31, 'Effectif', `${players.length}`, GOLD)
  addCard(118, 82, 50, 31, 'Buts', sum(players.map((player) => player.goals)).toLocaleString('fr-FR'), GOLD)
  addCard(174, 82, 50, 31, 'Passes décisives', sum(players.map((player) => player.assists)).toLocaleString('fr-FR'), [16, 185, 129])
  addCard(230, 82, 50, 31, 'Minutes', sum(players.map((player) => player.minutes)).toLocaleString('fr-FR'), [244, 63, 94])
  addSectionTitle('Joueurs ayant joué', 124)
  addCard(118, 131, 50, 31, 'Équipe 1', `${playersWhoPlayed.E1}`, [56, 189, 248])
  addCard(174, 131, 50, 31, 'Équipe 2', `${playersWhoPlayed.E2}`, [249, 115, 22])
  addCard(230, 131, 50, 31, 'Les 2 équipes', `${bothTeamNumbers.length}`, [139, 92, 246])

  // Page 3 — team results
  doc.addPage()
  addHeader('Résultats des équipes', 'Équipe 1 & Équipe 2', 3)
  const e1 = teamResults('E1')
  const e2 = teamResults('E2')
  addSectionTitle('Équipe 1', 38)
  addCard(118, 45, 38, 30, 'Matchs', `${e1.matches.length}`)
  addCard(162, 45, 38, 30, 'Victoires', `${e1.wins}`, [16, 185, 129])
  addCard(206, 45, 38, 30, 'Buts', `${e1.goalsFor}`, GOLD)
  addCard(250, 45, 38, 30, 'Défaites', `${e1.losses}`, [244, 63, 94])
  addSectionTitle('Équipe 2', 92)
  addCard(118, 99, 38, 30, 'Matchs', `${e2.matches.length}`)
  addCard(162, 99, 38, 30, 'Victoires', `${e2.wins}`, [16, 185, 129])
  addCard(206, 99, 38, 30, 'Buts', `${e2.goalsFor}`, GOLD)
  addCard(250, 99, 38, 30, 'Défaites', `${e2.losses}`, [244, 63, 94])

  // Page 4 — match history
  doc.addPage()
  addHeader('Derniers matchs', 'Résultats enregistrés', 4)
  addSectionTitle('Équipe 1', 38)
  let resultY = 45
  for (const match of [...e1.matches].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)) {
    doc.setFillColor(248, 250, 252)
    doc.roundedRect(118, resultY, 168, 14, 3, 3, 'F')
    doc.setTextColor(...INK)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.text(`${match.date} · ${match.opponent ?? 'Adversaire'}`, 122, resultY + 9)
    doc.text(`${match.goalsFor} - ${match.goalsAgainst}`, 281, resultY + 9, { align: 'right' })
    resultY += 17
  }
  addSectionTitle('Équipe 2', 132)
  resultY = 139
  for (const match of [...e2.matches].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3)) {
    doc.setFillColor(248, 250, 252)
    doc.roundedRect(118, resultY, 168, 14, 3, 3, 'F')
    doc.setTextColor(...INK)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.text(`${match.date} · ${match.opponent ?? 'Adversaire'}`, 122, resultY + 9)
    doc.text(`${match.goalsFor} - ${match.goalsAgainst}`, 281, resultY + 9, { align: 'right' })
    resultY += 17
  }

  // Page 5 — participation anonymisée
  doc.addPage()
  addHeader('Participation', 'Joueurs ayant joué', 5)
  addSectionTitle('Effectif unique', 38)
  const allPlayed = [...new Set([...playerNumbersByTeam.E1, ...playerNumbersByTeam.E2])]
  addCard(118, 48, 76, 34, 'Joueurs distincts utilisés', `${allPlayed.length}`)
  addCard(202, 48, 76, 34, 'Effectif total', `${players.length}`)

  // Page 6 — minutes
  doc.addPage()
  addHeader('Temps de jeu', 'Indicateurs collectifs', 6)
  addSectionTitle('Temps de jeu collectif', 38)
  const minutesValues = players.map((player) => player.minutes ?? 0)
  const avgMinutes = minutesValues.length ? Math.round(sum(minutesValues) / minutesValues.length) : 0
  addCard(118, 48, 76, 34, 'Total équipe', `${sum(players.map((player) => player.minutes)).toLocaleString('fr-FR')} min`)
  addCard(202, 48, 76, 34, 'Moyenne par joueur', `${avgMinutes} min`, [244, 63, 94])

  // Page 7 — convocations
  doc.addPage()
  addHeader('Convocations', 'Équilibre et participation', 7)
  addSectionTitle('Équilibre des convocations', 38)
  balance.forEach((item, index) => {
    const x = 118 + (index % 2) * 82
    const y = 45 + Math.floor(index / 2) * 42
    addCard(x, y, 76, 34, item.label, `${item.count}`)
  })
  addSectionTitle('Indicateurs collectifs', 132)
  addCard(118, 139, 50, 34, 'Taux convocation', avgCallUp !== null ? `${avgCallUp}%` : '—', [139, 92, 246])
  addCard(174, 139, 50, 34, 'Effectif', `${players.length}`, GOLD)
  addCard(230, 139, 50, 34, 'Minutes', `${sum(players.map((player) => player.minutes)).toLocaleString('fr-FR')}`, [244, 63, 94])

  // Page 8 — synthèse anonyme
  doc.addPage()
  addHeader('Participation aux matchs', 'Effectifs anonymisés · Équipes E1 / E2', 8)
  addSectionTitle('Joueurs ayant joué au moins une fois', 38)
  addCard(118, 48, 50, 34, 'Équipe 1', `${playerNumbersByTeam.E1.length}`, [56, 189, 248])
  addCard(174, 48, 50, 34, 'Équipe 2', `${playerNumbersByTeam.E2.length}`, [249, 115, 22])
  addCard(230, 48, 50, 34, 'Deux équipes', `${bothTeamNumbers.length}`, [139, 92, 246])

  // Page 9 — taux de participation mensuel
  doc.addPage()
  addHeader('Présence aux entraînements', 'Taux de participation mensuel · sans noms', 9)
  addSectionTitle('Présences / statuts comptabilisés', 38)
  if (monthlyTrainingRows.length === 0) {
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    doc.text('Aucune présence enregistrée pour cette période.', 118, 55)
  } else {
    const rows = monthlyTrainingRows.slice(-12).map(([monthKey, month]) => ({
      monthKey,
      month,
      rate: Math.round((month.present / month.counted) * 100),
      label: new Date(`${monthKey}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'short' }).replace('.', ''),
    }))
    const chart = { left: 132, right: 282, top: 53, bottom: 157 }
    const chartHeight = chart.bottom - chart.top
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    for (const tick of [0, 25, 50, 75, 100]) {
      const y = chart.bottom - (tick / 100) * chartHeight
      doc.setDrawColor(210, 218, 232)
      doc.setLineWidth(0.3)
      doc.line(chart.left, y, chart.right, y)
      doc.setTextColor(255, 255, 255)
      doc.text(`${tick}%`, chart.left - 4, y + 1, { align: 'right' })
    }
    const slotWidth = (chart.right - chart.left) / rows.length
    const barWidth = Math.min(9, slotWidth * 0.58)
    rows.forEach(({ monthKey, month, rate, label }, index) => {
      const centerX = chart.left + slotWidth * (index + 0.5)
      const barHeight = (rate / 100) * chartHeight
      const barX = centerX - barWidth / 2
      const barY = chart.bottom - barHeight
      doc.setFillColor(56, 189, 248)
      doc.roundedRect(barX, barY, barWidth, Math.max(barHeight, 1), 1.2, 1.2, 'F')
      doc.setTextColor(255, 255, 255)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      doc.text(`${rate}%`, centerX, Math.max(chart.top - 2, barY - 3), { align: 'center' })
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7)
      doc.text(label, centerX, chart.bottom + 7, { align: 'center' })
      doc.setFontSize(6)
      doc.text(`${month.sessions} séance${month.sessions > 1 ? 's' : ''}`, centerX, chart.bottom + 13, { align: 'center' })
      doc.setTextColor(...GOLD_LIGHT)
      doc.setFontSize(5)
      doc.text(monthKey.slice(2, 4), centerX, chart.bottom + 18, { align: 'center' })
    })
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.text('Calcul : présents ÷ statuts comptabilisés (P, AJ, AI). Les séances annulées sont exclues.', 118, 190)
  }

  // Page 10 — convocations et présents les samedis
  doc.addPage()
  addHeader('Matchs du samedi', 'Convoqués par équipe et présents · sans noms', 10)
  addSectionTitle('Effectifs par date', 38)
  if (saturdayMatchRows.length === 0) {
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    doc.text('Aucune convocation du samedi enregistrée.', 118, 55)
  } else {
    const rows = saturdayMatchRows.slice(-12)
    const chart = { left: 132, right: 282, top: 57, bottom: 157 }
    const maxValue = Math.max(1, ...rows.flatMap(([, counts]) => [counts.e1, counts.e2, counts.present]))
    const axisMax = Math.ceil(maxValue / 5) * 5 || 5
    const chartHeight = chart.bottom - chart.top
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    for (let tick = 0; tick <= axisMax; tick += Math.max(1, Math.ceil(axisMax / 4))) {
      const y = chart.bottom - (tick / axisMax) * chartHeight
      doc.setDrawColor(210, 218, 232)
      doc.setLineWidth(0.3)
      doc.line(chart.left, y, chart.right, y)
      doc.setTextColor(255, 255, 255)
      doc.text(`${tick}`, chart.left - 4, y + 1, { align: 'right' })
    }
    const legend: { label: string; color: readonly [number, number, number] }[] = [
      { label: 'Équipe 1 convoqués', color: [56, 189, 248] as const },
      { label: 'Équipe 2 convoqués', color: [249, 115, 22] as const },
      { label: 'Présents', color: [16, 185, 129] as const },
    ]
    legend.forEach((item, index) => {
      const x = 132 + index * 53
      doc.setFillColor(...item.color)
      doc.rect(x, 43, 4, 3, 'F')
      doc.setTextColor(255, 255, 255)
      doc.setFontSize(7)
      doc.text(item.label, x + 6, 46)
    })
    const slotWidth = (chart.right - chart.left) / rows.length
    const barWidth = Math.min(3.2, slotWidth * 0.19)
    rows.forEach(([date, counts], index) => {
      const centerX = chart.left + slotWidth * (index + 0.5)
      const values: { value: number; color: readonly [number, number, number] }[] = [
        { value: counts.e1, color: [56, 189, 248] as const },
        { value: counts.e2, color: [249, 115, 22] as const },
        { value: counts.present, color: [16, 185, 129] as const },
      ]
      values.forEach((item, barIndex) => {
        const x = centerX + (barIndex - 1) * (barWidth + 0.8) - barWidth / 2
        const height = (item.value / axisMax) * chartHeight
        doc.setFillColor(...item.color)
        doc.rect(x, chart.bottom - height, barWidth, Math.max(height, 0.5), 'F')
      })
      const [, month, day] = date.split('-')
      const labelX = centerX
      doc.setTextColor(255, 255, 255)
      doc.setFontSize(6)
      doc.text(`${day}/${month}`, labelX, chart.bottom + 7, { align: 'center' })
    })
    doc.setTextColor(...GOLD_LIGHT)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.text('Comparaison des joueurs affectés à chaque équipe et des présents au match. Affichage des 12 derniers samedis.', 118, 184)
  }

  doc.save('bilan-statistiques-es-genech-u11.pdf')
}

export function TeamStatsSummary({ stats, matchResults, trainingAttendance, convocations, presentCounts, rosterPlayers, onOpenPlayer }: {
  stats: StatsData
  matchResults: TeamMatchResults
  trainingAttendance: TrainingAttendanceSession[]
  convocations: Convocation[]
  presentCounts: Record<string, number>
  rosterPlayers: PublicPlayer[]
  onOpenPlayer: (playerNumber: number) => void
}) {
  const { players } = stats
  const matchCounts = countMatchesByCompetitionAndVenue([...matchResults.E1, ...matchResults.E2])
  const playersWhoPlayed = countPlayersWhoPlayedByTeam(matchResults.entries)
  const playerNumbersByTeam = getPlayerNumbersWhoPlayedByTeam(matchResults.entries)
  const playerNumbersBothTeams = getPlayerNumbersWhoPlayedBothTeams(matchResults.entries)
  const playersWithRepeatedAbsences = getPlayersWithRepeatedTrainingAbsences(trainingAttendance, rosterPlayers)
  const [openTeam, setOpenTeam] = useState<'E1' | 'E2' | 'both' | null>(null)
  const [absenceAlertOpen, setAbsenceAlertOpen] = useState(false)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const openTeamNumbers = openTeam === 'both'
    ? playerNumbersBothTeams
    : openTeam
      ? playerNumbersByTeam[openTeam]
      : []

  useEffect(() => {
    if (!openTeam && !absenceAlertOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenTeam(null)
        setAbsenceAlertOpen(false)
      }
    }
    const frame = window.requestAnimationFrame(() => closeButtonRef.current?.focus())
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('keydown', closeOnEscape)
      document.body.style.overflow = previousOverflow
    }
  }, [openTeam, absenceAlertOpen])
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
          onClick={() => void exportTeamStatsPdf(stats, matchResults, trainingAttendance, convocations, presentCounts)}
          className="mt-3 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-amber-300/50 bg-amber-300 px-3 text-xs font-black text-[#172554] shadow-md transition hover:bg-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Download aria-hidden="true" className="size-4" />
          Télécharger le bilan PDF
        </button>
      </header>

      <div className="flex flex-col gap-4 p-3.5 sm:gap-5 sm:p-5">
        {playersWithRepeatedAbsences.length > 0 && (
          <button
            type="button"
            onClick={() => setAbsenceAlertOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={absenceAlertOpen}
            className="flex w-full items-center gap-3 rounded-2xl border border-rose-300/70 bg-gradient-to-r from-rose-50 to-white px-3 py-2.5 text-left shadow-sm transition hover:border-rose-400 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 dark:border-rose-400/40 dark:from-rose-950/40 dark:to-[#172554]"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-rose-600 text-lg font-black text-white shadow-md ring-4 ring-rose-100 dark:ring-rose-950">
              {playersWithRepeatedAbsences.length}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-black text-rose-950 dark:text-rose-100">Absences répétées</span>
              <span className="mt-0.5 block text-[10px] font-bold text-rose-700 dark:text-rose-200">
                Appuyer pour voir les joueurs
              </span>
            </span>
            <ArrowUpRight aria-hidden="true" className="size-5 shrink-0 text-rose-700 dark:text-rose-200" />
          </button>
        )}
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
      {absenceAlertOpen && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Liste des joueurs avec absences répétées"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setAbsenceAlertOpen(false)
          }}
          className="fixed inset-0 z-[150] flex items-end justify-center bg-[#07102a]/80 p-0 backdrop-blur-sm sm:items-center sm:p-5"
        >
          <section className="flex max-h-[82dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border-x border-t border-rose-300/70 bg-card shadow-2xl sm:max-h-[88dvh] sm:rounded-3xl sm:border">
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-rose-200/70 bg-gradient-to-r from-rose-700 via-rose-600 to-rose-500 px-4 py-3 text-white dark:border-rose-400/30">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15 text-lg font-black ring-2 ring-white/25">
                  {playersWithRepeatedAbsences.length}
                </span>
                <div className="min-w-0">
                  <p className="text-[9px] font-black uppercase tracking-[0.18em] text-rose-100">Alertes entraînement</p>
                  <h3 className="text-base font-black">Absences répétées</h3>
                </div>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => setAbsenceAlertOpen(false)}
                aria-label="Fermer la liste"
                className="grid size-10 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
              <ul className="grid gap-2">
                {playersWithRepeatedAbsences.map(({ player, absenceCount, sessionCount }) => (
                  <li key={player.number}>
                    <button
                      type="button"
                      onClick={() => {
                        setAbsenceAlertOpen(false)
                        onOpenPlayer(player.number)
                      }}
                      className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-rose-200/80 bg-card px-3 py-2.5 text-left shadow-sm transition hover:border-rose-400 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 dark:border-rose-400/30 dark:hover:bg-rose-950/30"
                    >
                      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-rose-600 text-sm font-black text-white ring-4 ring-rose-100 dark:ring-rose-950">
                        {player.number}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-black text-foreground sm:text-base">
                          {player.firstName} <span className="uppercase">{player.lastName}</span>
                        </span>
                        <span className="mt-1 block text-[11px] font-bold text-rose-700 dark:text-rose-200">
                          {absenceCount} absence{absenceCount > 1 ? 's' : ''} sur {sessionCount} séances
                        </span>
                      </span>
                      <ArrowUpRight aria-hidden="true" className="size-5 shrink-0 text-rose-700 dark:text-rose-200" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>,
        document.body,
      )}
    </section>
  )
}
