import type { CohesionDay } from '@/lib/cohesion'
import type { Convocation, MatchStatus } from '@/lib/convocations'
import { isAttendedMatchStatus } from '@/lib/match-attendance'
import { MATCH_SEASON_END, MATCH_SEASON_START } from '@/lib/match-season'
import type { PublicPlayer } from '@/lib/players'
import { ireStatus, type PlayerStats } from '@/lib/stats-shared'
import type { PlanningEvent } from '@/lib/team-planning-shared'
import { isCountedTrainingStatus } from '@/lib/training-attendance-metrics'
import type { TrainingAttendanceSession } from '@/lib/training-attendance-shared'

// Bilan mi-saison : uniquement des indicateurs collectifs d’assiduité,
// jamais de résultats sportifs ni de noms d’enfants.
export const MID_SEASON_START = MATCH_SEASON_START
export const MID_SEASON_END = '2026-12-31'

const CALLED_MATCH_STATUSES = new Set<MatchStatus>(['called', 'present', 'calledAbsent'])
/** Joueurs convoqués par équipe : 11 en championnat, 12 en amical. */
export const PLAYERS_PER_TEAM: Record<Exclude<MidSeasonCompetition, 'Tournoi'>, number> = {
  Championnat: 11,
  Amical: 12,
}
const HIGH_ATTENDANCE_RATE = 80
const MEDIUM_ATTENDANCE_RATE = 60

export type MidSeasonMonth = { key: string; label: string }

export type MidSeasonTrainingMonth = MidSeasonMonth & {
  sessions: number
  cancelled: number
  present: number
  counted: number
  rate: number | null
  averagePresent: number | null
}

export type MidSeasonMatchTeam = 'E1' | 'E2'
export type MidSeasonCompetition = 'Championnat' | 'Amical' | 'Tournoi'

export type MidSeasonMatchDay = {
  date: string
  teams: MidSeasonMatchTeam[]
  competitions: MidSeasonCompetition[]
  present: number
  absent: number
  /** Joueurs nécessaires : 11 par équipe en championnat, 12 en amical, inconnu en tournoi. */
  needed: number | null
  neededPerTeam: number[]
  missing: number | null
}

export type MidSeasonMatchTypes = Record<MidSeasonMatchTeam, { date: string; type: string }[]>

export type MidSeasonCohesionMoment = {
  date: string
  title: string
  location: string
  presentCount: number | null
  /** Journée à venir : enfants déjà notés présents dans le Sheet, hors moyennes. */
  registeredCount: number | null
  rate: number | null
  upcoming: boolean
}

export type MidSeasonReport = {
  startDate: string
  endDate: string
  dataUntil: string
  rosterSize: number
  months: MidSeasonMonth[]
  training: {
    sessions: number
    cancelled: number
    present: number
    counted: number
    rate: number | null
    averagePresent: number | null
    notifiedAbsenceRate: number | null
    distribution: { high: number; medium: number; low: number; noData: number }
    months: MidSeasonTrainingMonth[]
  }
  matches: {
    matchDays: number
    averagePresent: number | null
    averageAbsent: number | null
    daysWithNeed: number
    completeDays: number
    bestDay: MidSeasonMatchDay | null
    playersWhoPlayed: number
    days: MidSeasonMatchDay[]
  }
  /** Équité des convocations : IRE = taux de convocation ÷ taux de présence aux entraînements. */
  ire: {
    fair: number
    under: number
    over: number
    none: number
    average: number | null
  }
  cohesion: {
    moments: MidSeasonCohesionMoment[]
    held: number
    totalParticipations: number
    averagePresent: number | null
    averageRate: number | null
  }
}

function rate(part: number, total: number) {
  if (total <= 0) return null
  return Math.min(100, Math.round((part / total) * 100))
}

function average(total: number, count: number) {
  if (count <= 0) return null
  return Math.round((total / count) * 10) / 10
}

function isValidIsoDate(value: string) {
  const date = new Date(`${value}T12:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

/** Convertit une date de la feuille (« 12/10/2026 », « 12/10 », « 2026-10-12 ») en AAAA-MM-JJ. */
export function toSeasonIsoDate(value: string): string | null {
  const text = value.trim()
  const yearFirst = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  const dayFirst = text.match(/^(\d{1,2})[/. -](\d{1,2})(?:[/. -](\d{2}|\d{4}))?$/)
  let year: number
  let month: number
  let day: number

  if (yearFirst) {
    ;[year, month, day] = yearFirst.slice(1).map(Number)
  } else if (dayFirst) {
    day = Number(dayFirst[1])
    month = Number(dayFirst[2])
    const enteredYear = dayFirst[3]
    year = enteredYear
      ? Number(enteredYear.length === 2 ? `20${enteredYear}` : enteredYear)
      : Number((month >= 9 ? MATCH_SEASON_START : MATCH_SEASON_END).slice(0, 4))
  } else {
    return null
  }

  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  return isValidIsoDate(iso) ? iso : null
}

export function getMidSeasonMonths(startDate = MID_SEASON_START, endDate = MID_SEASON_END): MidSeasonMonth[] {
  const months: MidSeasonMonth[] = []
  const cursor = new Date(`${startDate.slice(0, 7)}-01T12:00:00Z`)
  const lastKey = endDate.slice(0, 7)
  while (cursor.toISOString().slice(0, 7) <= lastKey) {
    const label = cursor.toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' })
    months.push({
      key: cursor.toISOString().slice(0, 7),
      label: label.charAt(0).toLocaleUpperCase('fr-FR') + label.slice(1),
    })
    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  }
  return months
}

function buildTraining(
  sessions: TrainingAttendanceSession[],
  playerNumbers: number[],
  months: MidSeasonMonth[],
  isInPeriod: (date: string) => boolean,
): MidSeasonReport['training'] {
  const byMonth = new Map(months.map((month) => [month.key, {
    ...month,
    sessions: 0,
    cancelled: 0,
    present: 0,
    counted: 0,
  }]))
  const perPlayer = new Map(playerNumbers.map((number) => [number, { present: 0, counted: 0 }]))
  let notified = 0
  let unnotified = 0

  for (const session of sessions) {
    if (!isInPeriod(session.date)) continue
    const month = byMonth.get(session.date.slice(0, 7))
    if (!month) continue
    if (session.cancellation) {
      month.cancelled += 1
      continue
    }

    let present = 0
    let counted = 0
    for (const number of playerNumbers) {
      const status = session.playerStatuses[number]?.trim() ?? ''
      if (!isCountedTrainingStatus(status)) continue
      counted += 1
      const player = perPlayer.get(number)!
      player.counted += 1
      if (status === 'P') {
        present += 1
        player.present += 1
      } else if (status === 'AJ') {
        notified += 1
      } else {
        unnotified += 1
      }
    }
    if (counted === 0) continue

    month.sessions += 1
    month.present += present
    month.counted += counted
  }

  const distribution = { high: 0, medium: 0, low: 0, noData: 0 }
  for (const { present, counted } of perPlayer.values()) {
    const playerRate = rate(present, counted)
    if (playerRate === null) distribution.noData += 1
    else if (playerRate >= HIGH_ATTENDANCE_RATE) distribution.high += 1
    else if (playerRate >= MEDIUM_ATTENDANCE_RATE) distribution.medium += 1
    else distribution.low += 1
  }

  const monthRows = [...byMonth.values()].map((month) => ({
    ...month,
    rate: rate(month.present, month.counted),
    averagePresent: average(month.present, month.sessions),
  }))
  const totals = monthRows.reduce(
    (sum, month) => ({
      sessions: sum.sessions + month.sessions,
      cancelled: sum.cancelled + month.cancelled,
      present: sum.present + month.present,
      counted: sum.counted + month.counted,
    }),
    { sessions: 0, cancelled: 0, present: 0, counted: 0 },
  )

  return {
    ...totals,
    rate: rate(totals.present, totals.counted),
    averagePresent: average(totals.present, totals.sessions),
    notifiedAbsenceRate: rate(notified, notified + unnotified),
    distribution,
    months: monthRows,
  }
}

function buildIre(playerStats: PlayerStats[]): MidSeasonReport['ire'] {
  const counts = { fair: 0, under: 0, over: 0, none: 0 }
  let total = 0
  let measured = 0
  for (const player of playerStats) {
    const status = ireStatus(player)
    counts[status] += 1
    if (status !== 'none' && player.ire !== null) {
      total += player.ire
      measured += 1
    }
  }
  return { ...counts, average: measured > 0 ? Math.round((total / measured) * 100) / 100 : null }
}

export function getMidSeasonCompetition(type: string): MidSeasonCompetition | null {
  const normalized = type.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr-FR')
  if (/tournoi|plateau|festival/.test(normalized)) return 'Tournoi'
  if (/championnat|district/.test(normalized)) return 'Championnat'
  if (/amical/.test(normalized)) return 'Amical'
  return null
}

function buildMatches(
  convocations: Convocation[],
  matchTypes: MidSeasonMatchTypes,
  rosterSize: number,
  isInPeriod: (date: string) => boolean,
): MidSeasonReport['matches'] {
  const byDate = new Map<string, { called: number; present: number; teams: Set<MidSeasonMatchTeam> }>()
  const playersWhoPlayed = new Set<number>()

  for (const player of convocations) {
    for (const match of player.matches) {
      const date = toSeasonIsoDate(match.date)
      if (!date || !isInPeriod(date)) continue
      const day = byDate.get(date) ?? { called: 0, present: 0, teams: new Set() }
      if (CALLED_MATCH_STATUSES.has(match.status)) {
        day.called += 1
        if (match.team === 'E1' || match.team === 'E1+E2') day.teams.add('E1')
        if (match.team === 'E2' || match.team === 'E1+E2') day.teams.add('E2')
      }
      if (isAttendedMatchStatus(match.status)) {
        day.present += 1
        playersWhoPlayed.add(player.number)
      }
      byDate.set(date, day)
    }
  }

  const competitionsByDate = new Map<string, Map<MidSeasonMatchTeam, MidSeasonCompetition | null>>()
  for (const team of ['E1', 'E2'] as const) {
    for (const match of matchTypes[team]) {
      const date = toSeasonIsoDate(match.date)
      if (!date) continue
      const teams = competitionsByDate.get(date) ?? new Map()
      teams.set(team, getMidSeasonCompetition(match.type))
      competitionsByDate.set(date, teams)
    }
  }

  const days: MidSeasonMatchDay[] = []
  for (const [date, day] of [...byDate].sort(([a], [b]) => a.localeCompare(b))) {
    if (day.called === 0) continue
    const competitionByTeam = competitionsByDate.get(date) ?? new Map<MidSeasonMatchTeam, MidSeasonCompetition | null>()
    const teams = (['E1', 'E2'] as const).filter((team) => day.teams.has(team) || competitionByTeam.has(team))
    const competitions = [...new Set(teams.map((team) => competitionByTeam.get(team)).filter((value): value is MidSeasonCompetition => Boolean(value)))]
    // Un tournoi n’a pas d’effectif fixe : on ne calcule pas de besoin ce jour-là.
    // Sans type de match renseigné, on retient le format championnat.
    const neededPerTeam = teams.map((team) => {
      const competition = competitionByTeam.get(team) ?? 'Championnat'
      return competition === 'Tournoi' ? null : PLAYERS_PER_TEAM[competition]
    })
    const needed = teams.length > 0 && neededPerTeam.every((value) => value !== null)
      ? neededPerTeam.reduce<number>((sum, value) => sum + (value ?? 0), 0)
      : null
    const present = Math.min(rosterSize, day.present)
    days.push({
      date,
      teams,
      competitions,
      present,
      absent: Math.max(0, rosterSize - present),
      needed,
      neededPerTeam: needed === null ? [] : neededPerTeam as number[],
      missing: needed === null ? null : Math.max(0, needed - present),
    })
  }

  const totalPresent = days.reduce((sum, day) => sum + day.present, 0)
  const totalAbsent = days.reduce((sum, day) => sum + day.absent, 0)
  const daysWithNeed = days.filter((day) => day.needed !== null)

  return {
    matchDays: days.length,
    averagePresent: average(totalPresent, days.length),
    averageAbsent: average(totalAbsent, days.length),
    daysWithNeed: daysWithNeed.length,
    completeDays: daysWithNeed.filter((day) => day.missing === 0).length,
    bestDay: days.reduce<MidSeasonMatchDay | null>((best, day) => (best === null || day.present > best.present ? day : best), null),
    playersWhoPlayed: playersWhoPlayed.size,
    days,
  }
}

function buildCohesion(
  cohesionDays: CohesionDay[],
  planningEvents: PlanningEvent[],
  rosterSize: number,
  startDate: string,
  endDate: string,
  today: string,
): MidSeasonReport['cohesion'] {
  const moments = new Map<string, MidSeasonCohesionMoment>()
  const inRange = (date: string) => date >= startDate && date <= endDate

  for (const event of planningEvents) {
    if (event.type !== 'cohesion' || event.status === 'cancelled' || event.team === 'educators') continue
    if (!inRange(event.date) || moments.has(event.date)) continue
    moments.set(event.date, {
      date: event.date,
      title: event.title,
      location: event.location,
      presentCount: null,
      registeredCount: null,
      rate: null,
      upcoming: event.date > today,
    })
  }

  for (const day of cohesionDays) {
    const date = toSeasonIsoDate(day.date)
    if (!date || !inRange(date)) continue
    // Une colonne préparée mais pas encore remplie compte 0 présent : ce n’est pas un moment vécu.
    const presentCount = date <= today && day.presentCount > 0 ? day.presentCount : null
    const registeredCount = date > today && day.presentCount > 0 ? day.presentCount : null
    const existing = moments.get(date)
    if (existing) {
      if (presentCount !== null) existing.presentCount = presentCount
      if (registeredCount !== null) existing.registeredCount = registeredCount
      if (!existing.title && day.title) existing.title = day.title
      continue
    }
    if (presentCount === null && date <= today) continue
    moments.set(date, {
      date,
      title: day.title || 'Journée de cohésion',
      location: '',
      presentCount,
      registeredCount,
      rate: null,
      upcoming: date > today,
    })
  }

  const sorted = [...moments.values()]
    .map((moment) => ({
      ...moment,
      rate: moment.presentCount === null ? null : rate(moment.presentCount, rosterSize),
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
  const counted = sorted.filter((moment) => moment.presentCount !== null)
  const totalParticipations = counted.reduce((sum, moment) => sum + (moment.presentCount ?? 0), 0)

  return {
    moments: sorted,
    held: sorted.filter((moment) => !moment.upcoming).length,
    totalParticipations,
    averagePresent: average(totalParticipations, counted.length),
    averageRate: rate(totalParticipations, counted.length * rosterSize),
  }
}

// Formats compatibles avec la police standard du PDF (pas d’espace fine insécable).
export function formatReportPercent(value: number | null) {
  return value === null ? '—' : `${value} %`
}

export function formatReportDecimal(value: number | null) {
  return value === null ? '—' : String(value).replace('.', ',')
}

export function formatReportDate(isoDate: string, withWeekday = false) {
  return new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('fr-FR', {
    ...(withWeekday ? { weekday: 'long' as const } : {}),
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function formatReportIre(value: number | null) {
  return value === null ? '—' : value.toFixed(2).replace('.', ',')
}

/** « 12/12 » : date courte pour les axes de graphique. */
export function formatReportDayMonth(isoDate: string) {
  return `${Number(isoDate.slice(8, 10))}/${isoDate.slice(5, 7)}`
}

export function formatReportShortDate(isoDate: string) {
  const label = new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
  return label.charAt(0).toLocaleUpperCase('fr-FR') + label.slice(1)
}

export function describeMatchDayTeams(day: MidSeasonMatchDay) {
  return [day.competitions.join(' / '), day.teams.join(' + ')].filter(Boolean).join(' · ')
}

export function describeMatchDayNeed(day: MidSeasonMatchDay) {
  if (day.needed === null) return day.competitions.includes('Tournoi') ? 'Tournoi : pas d’effectif fixe' : ''
  const [first] = day.neededPerTeam
  const detail = day.neededPerTeam.every((value) => value === first)
    ? `${day.neededPerTeam.length} équipe${day.neededPerTeam.length > 1 ? 's' : ''} × ${first}`
    : day.neededPerTeam.join(' + ')
  return `Besoin : ${day.needed} joueurs (${detail})`
}

export function describeMatchDayCoverage(day: MidSeasonMatchDay) {
  if (day.missing === null) return ''
  if (day.missing === 0) return 'Effectif complet'
  return `Il manquait ${day.missing} joueur${day.missing > 1 ? 's' : ''}`
}

export function buildMidSeasonReport({
  rosterPlayers,
  trainingAttendance,
  convocations,
  cohesionDays,
  cohesionEvents,
  playerStats = [],
  matchTypes = { E1: [], E2: [] },
  today,
  startDate = MID_SEASON_START,
  endDate = MID_SEASON_END,
}: {
  rosterPlayers: PublicPlayer[]
  trainingAttendance: TrainingAttendanceSession[]
  convocations: Convocation[]
  cohesionDays: CohesionDay[]
  cohesionEvents: PlanningEvent[]
  playerStats?: PlayerStats[]
  matchTypes?: MidSeasonMatchTypes
  today: string
  startDate?: string
  endDate?: string
}): MidSeasonReport {
  const dataUntil = today < endDate ? today : endDate
  const isInPeriod = (date: string) => date >= startDate && date <= dataUntil
  const months = getMidSeasonMonths(startDate, endDate)
  const rosterSize = rosterPlayers.length

  return {
    startDate,
    endDate,
    dataUntil,
    rosterSize,
    months,
    training: buildTraining(trainingAttendance, rosterPlayers.map((player) => player.number), months, isInPeriod),
    matches: buildMatches(convocations, matchTypes, rosterSize, isInPeriod),
    ire: buildIre(playerStats),
    cohesion: buildCohesion(cohesionDays, cohesionEvents, rosterSize, startDate, endDate, today),
  }
}
