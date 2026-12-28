import {
  isTournamentSurface,
  normalizePlayerNumberList,
  type Tournament,
  type TournamentMatch,
  type TournamentMatchShootout,
  type TournamentPlayerMatchStat,
  type TournamentSurface,
} from '@/lib/tournaments-shared'

/** Saisie refusée : renvoyée telle quelle à l'éducateur, sans être journalisée comme une panne. */
export class TournamentInputError extends Error {
  constructor(message: string, readonly status: 400 | 409 = 400) {
    super(message)
    this.name = 'TournamentInputError'
  }
}

export type RequestBody = Record<string, unknown>

/** Convertit une date ISO ou française en AAAA-MM-JJ, ou '' si elle est illisible. */
export function normalizeDate(value: string) {
  const iso = value.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  const french = value.trim().match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/)
  if (french) return `${french[3]}-${french[2].padStart(2, '0')}-${french[1].padStart(2, '0')}`
  return ''
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isUuid(value: string) {
  return /^[0-9a-f-]{36}$/i.test(value)
}

/** Match du calendrier à rattacher : date lisible, équipe et colonne de match du tableur. */
export function isMatchReference(value: unknown): value is Omit<TournamentMatch, 'tournamentId' | 'matchNumber'> {
  if (!isRecord(value)) return false
  return typeof value.date === 'string' && Boolean(normalizeDate(value.date)) &&
    (value.team === 'E1' || value.team === 'E2') &&
    typeof value.slotColumn === 'number' && Number.isSafeInteger(value.slotColumn) &&
    value.slotColumn >= 2 && (value.slotColumn - 2) % 4 === 0
}

export function isValidPeriods(value: unknown): value is 1 | 2 | 3 {
  return value === 1 || value === 2 || value === 3
}

export function isValidMinutesPerPeriod(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 60
}

/** Heure HH:MM, ou vide. */
export function isValidKickoffTime(value: unknown): value is string {
  return typeof value === 'string' && (value.trim() === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim()))
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

function rawString(value: unknown) {
  return typeof value === 'string' ? value : ''
}

export function stringField(body: RequestBody, key: string) {
  return rawString(body[key])
}

export type TournamentDetails = Pick<
  Tournament,
  'name' | 'surface' | 'team' | 'address' | 'city' | 'location' | 'meetingTime' | 'startDate' | 'endDate' | 'periods' | 'minutesPerPeriod' | 'finalRanking'
>

/** Champs communs à la création et à la modification d'un tournoi ; null si l'un d'eux est invalide. */
export function parseTournamentDetails(body: RequestBody): TournamentDetails | null {
  const name = text(body.name)
  const surface = body.surface
  const team = body.team
  const address = text(body.address)
  const city = typeof body.city === 'string' ? body.city.trim() : text(body.location)
  const location = [address, city].filter(Boolean).join(', ')
  const meetingTime = text(body.meetingTime)
  const startDate = rawString(body.startDate)
  const endDate = rawString(body.endDate)
  const periods = body.periods
  const minutesPerPeriod = body.minutesPerPeriod
  const finalRanking = text(body.finalRanking)
  if (
    !name || name.length > 100 || address.length > 140 || city.length > 80 || location.length > 225 || finalRanking.length > 80 ||
    !isValidKickoffTime(meetingTime) ||
    !isTournamentSurface(surface) || (team !== 'E1' && team !== 'E2' && team !== 'both') ||
    !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) ||
    endDate < startDate || !isValidPeriods(periods) || !isValidMinutesPerPeriod(minutesPerPeriod)
  ) return null
  return {
    name,
    surface: surface as TournamentSurface,
    team,
    address,
    city,
    location,
    meetingTime,
    startDate,
    endDate,
    periods,
    minutesPerPeriod,
    finalRanking,
  }
}

/** Joueurs du corps de requête qui font bien partie de l'effectif. */
export function rosterPlayerList(value: unknown, rosterNumbers: Set<number>) {
  return normalizePlayerNumberList(value).filter((number) => rosterNumbers.has(number))
}

/** Liste de convoqués envoyée telle quelle : chaque joueur doit exister, une seule fois. */
export function isValidConvocationList(value: unknown, rosterNumbers: Set<number>): value is number[] {
  return Array.isArray(value) &&
    value.length <= rosterNumbers.size &&
    value.every((item) => typeof item === 'number' && Number.isSafeInteger(item) && rosterNumbers.has(item)) &&
    new Set(value).size === value.length
}

export type TournamentMatchFields = Pick<TournamentMatch, 'date' | 'stage' | 'kickoffTime' | 'opponent' | 'periods' | 'minutesPerPeriod'>

/** Date, phase, heure, adversaire et durée d'un match ; null si l'un d'eux est invalide. */
export function parseMatchFields(body: RequestBody, defaultStage: string): TournamentMatchFields | null {
  const date = typeof body.date === 'string' ? normalizeDate(body.date) : ''
  const stage = typeof body.stage === 'string' ? body.stage.trim() : defaultStage
  const kickoffTime = text(body.kickoffTime)
  const opponent = text(body.opponent)
  const periods = body.periods
  const minutesPerPeriod = body.minutesPerPeriod
  if (
    !date || !opponent || opponent.length > 100 || stage.length > 60 ||
    !isValidKickoffTime(kickoffTime) || !isValidPeriods(periods) || !isValidMinutesPerPeriod(minutesPerPeriod)
  ) return null
  return { date, stage, kickoffTime, opponent, periods, minutesPerPeriod }
}

function optionalScore(value: unknown) {
  return value === null || value === undefined || value === '' ? null : Number(value)
}

/** Score du match : les deux valeurs ou aucune, en entiers de 0 à 99. */
export function parseScore(body: RequestBody) {
  const goalsFor = optionalScore(body.goalsFor)
  const goalsAgainst = optionalScore(body.goalsAgainst)
  if ((goalsFor === null) !== (goalsAgainst === null)) {
    throw new TournamentInputError('Saisis les deux scores ou laisse les deux vides.')
  }
  if (
    goalsFor !== null &&
    (!Number.isSafeInteger(goalsFor) || goalsFor < 0 || goalsFor > 99 ||
      !Number.isSafeInteger(goalsAgainst) || goalsAgainst === null || goalsAgainst < 0 || goalsAgainst > 99)
  ) {
    throw new TournamentInputError('Le score doit contenir des nombres entiers positifs.')
  }
  return { goalsFor, goalsAgainst }
}

export function parseShootout(value: unknown): TournamentMatchShootout | null {
  if (value === null || value === undefined) return null
  if (!isRecord(value)) throw new TournamentInputError('Le score des tirs au but est invalide.')
  const goalsFor = Number(value.goalsFor)
  const goalsAgainst = Number(value.goalsAgainst)
  if (
    !Number.isSafeInteger(goalsFor) || goalsFor < 0 || goalsFor > 30 ||
    !Number.isSafeInteger(goalsAgainst) || goalsAgainst < 0 || goalsAgainst > 30
  ) {
    throw new TournamentInputError('Le score des tirs au but doit contenir des entiers positifs.')
  }
  return { goalsFor, goalsAgainst }
}

/** Minutes, buts et passes par joueur ; les lignes sans aucune donnée sont ignorées. */
export function parsePlayerMatchStats(value: unknown, rosterNumbers: Set<number>): TournamentPlayerMatchStat[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw new TournamentInputError('Les statistiques joueurs du match sont invalides.')
  const seen = new Set<number>()
  const parsed: TournamentPlayerMatchStat[] = []
  for (const item of value) {
    if (!isRecord(item)) throw new TournamentInputError('Statistique joueur invalide.')
    const number = Number(item.number)
    const seconds = item.seconds === undefined ? undefined : Number(item.seconds)
    const minutes = seconds !== undefined ? Math.round(seconds / 60) : item.minutes === undefined ? 0 : Number(item.minutes)
    const goals = item.goals === undefined ? 0 : Number(item.goals)
    const assists = item.assists === undefined ? 0 : Number(item.assists)
    if (
      !Number.isSafeInteger(number) || !rosterNumbers.has(number) || seen.has(number) ||
      !Number.isSafeInteger(minutes) || minutes < 0 || minutes > 180 ||
      (seconds !== undefined && (!Number.isSafeInteger(seconds) || seconds < 0)) ||
      !Number.isSafeInteger(goals) || goals < 0 || goals > 50 ||
      !Number.isSafeInteger(assists) || assists < 0 || assists > 50
    ) {
      throw new TournamentInputError('Vérifie les buts, passes et minutes des joueurs.')
    }
    seen.add(number)
    if (minutes > 0 || (seconds ?? 0) > 0 || goals > 0 || assists > 0) {
      parsed.push({ number, minutes, ...(seconds === undefined ? {} : { seconds }), goals, assists })
    }
  }
  return parsed
}

export type TournamentMatchUpdate = TournamentMatchFields & {
  goalsFor: number | null
  goalsAgainst: number | null
  shootout: TournamentMatchShootout | null
  players: TournamentPlayerMatchStat[]
  playedPlayers: number[]
  /** Composition envoyée ; absente des anciens envois, elle reste alors inchangée. */
  lineup: { starters: number[]; substitutes: number[] } | null
  /** Correction manuelle d'un match enregistré en direct. */
  editStats: boolean
}

/** Première étape de la saisie d'un match : informations, score et tirs au but. */
export function parseMatchResult(body: RequestBody) {
  const fields = parseMatchFields(body, '')
  if (!fields) throw new TournamentInputError('Vérifie les informations du match.')
  const { goalsFor, goalsAgainst } = parseScore(body)
  const shootout = parseShootout(body.shootout)
  if (shootout && (goalsFor === null || goalsAgainst === null || goalsFor !== goalsAgainst)) {
    throw new TournamentInputError('Les tirs au but ne s’appliquent qu’en cas de match nul.')
  }
  return { ...fields, goalsFor, goalsAgainst, shootout }
}

/** Seconde étape, une fois l'effectif connu : joueurs, composition et cohérence des buts. */
export function parseMatchUpdate(
  body: RequestBody,
  result: ReturnType<typeof parseMatchResult>,
  rosterNumbers: Set<number>,
): TournamentMatchUpdate {
  const players = parsePlayerMatchStats(body.players, rosterNumbers)
  const playedPlayers = rosterPlayerList(body.playedPlayers, rosterNumbers)
  const hasLineup = Array.isArray(body.starters) && Array.isArray(body.substitutes)
  const starters = rosterPlayerList(body.starters, rosterNumbers)
  const substitutes = rosterPlayerList(body.substitutes, rosterNumbers)
  if (starters.some((number) => substitutes.includes(number))) {
    throw new TournamentInputError('Un joueur ne peut pas être à la fois titulaire et remplaçant.')
  }
  if (starters.length === 0 && substitutes.length > 0) {
    throw new TournamentInputError('Choisis les titulaires avant les remplaçants.')
  }

  if (result.goalsFor !== null) {
    const attributedGoals = players.reduce((sum, player) => sum + player.goals, 0)
    if (attributedGoals > result.goalsFor) {
      throw new TournamentInputError(`La somme des buts par joueur (${attributedGoals}) dépasse le score ESG (${result.goalsFor}).`)
    }
  }

  return {
    ...result,
    players,
    playedPlayers,
    lineup: hasLineup ? { starters, substitutes } : null,
    editStats: body.editStats === true,
  }
}

/**
 * Applique une saisie à un match enregistré, selon son état en direct :
 * - direct lancé : la composition se modifie depuis le direct, pas ici ;
 * - direct terminé : les statistiques du direct sont gardées, sauf correction manuelle ;
 * - direct préparé mais pas lancé : il suit la composition saisie.
 */
export function applyTournamentMatchUpdate(
  current: TournamentMatch,
  tournament: Pick<Tournament, 'startDate' | 'endDate' | 'playersOnPitch'>,
  update: TournamentMatchUpdate,
): TournamentMatch {
  if (update.date < tournament.startDate || update.date > tournament.endDate) {
    throw new TournamentInputError('La date du match doit être comprise dans les dates du tournoi.')
  }
  const isCompletedLive = Boolean(current.liveSession?.completed)
  const isLiveRunning = Boolean(current.liveSession && !current.liveSession.completed && current.liveSession.phase !== 'ready')
  if (update.lineup && isLiveRunning) {
    throw new TournamentInputError('Le direct de ce match est lancé : modifie la composition depuis le direct.', 409)
  }
  // La composition n'est enregistrée que hors direct lancé, ou lors d'une correction manuelle d'un direct terminé.
  const lineup = update.lineup && (isCompletedLive ? update.editStats : !isLiveRunning) ? update.lineup : null
  if (lineup && lineup.starters.length > tournament.playersOnPitch) {
    throw new TournamentInputError(`Ce tournoi autorise au maximum ${tournament.playersOnPitch} titulaires sur le terrain.`)
  }

  const base = {
    ...current,
    date: update.date,
    stage: update.stage || 'Poule',
    kickoffTime: update.kickoffTime,
    opponent: update.opponent,
    periods: update.periods,
    minutesPerPeriod: update.minutesPerPeriod,
    goalsFor: update.goalsFor,
    goalsAgainst: update.goalsAgainst,
    shootout: update.shootout,
  }
  const scoredMode = update.goalsFor !== null ? 'manual' : 'pending'
  // Match sans chrono mais avec des temps saisis : la durée prévue sert au calcul du temps équitable.
  const elapsedSeconds = current.elapsedSeconds === 0 && update.players.some((player) => player.minutes > 0 || (player.seconds ?? 0) > 0)
    ? update.periods * update.minutesPerPeriod * 60
    : current.elapsedSeconds

  if (isCompletedLive) {
    if (!update.editStats) return base
    return {
      ...base,
      players: update.players,
      elapsedSeconds,
      playedPlayers: update.playedPlayers,
      ...(lineup ?? {}),
      liveSession: null,
      mode: scoredMode,
    }
  }

  return {
    ...base,
    playedPlayers: update.playedPlayers,
    players: update.players,
    elapsedSeconds,
    ...(lineup ?? {}),
    ...(lineup && current.liveSession ? { liveSession: { ...current.liveSession, ...lineup } } : {}),
    mode: scoredMode,
  }
}
