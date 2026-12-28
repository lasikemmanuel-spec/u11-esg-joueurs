export type LiveMatchTeam = 'E1' | 'E2'

export type LiveMatchFormat = {
  periods: 1 | 2 | 3
  minutesPerPeriod: number
  playersOnPitch?: 5 | 8
}

export type LiveMatchEvent =
  | {
      id: string
      minute: number
      kind: 'goal'
      side: 'for' | 'against'
      scorerNumber?: number
      assistNumber?: number
    }
  | {
      id: string
      minute: number
      kind: 'substitution'
      /** Chronomètre exact du changement ; absent sur les anciennes saisies, à la minute près. */
      atSecond?: number
      playerOut: number
      playerIn: number
    }

/** Prise de gants, à la seconde du chronomètre. */
export type LiveKeeperChange = { id: string; atSecond: number; number: number }

/** Un tir au but ; le tireur n'est noté que pour l'ESG. */
export type LiveShot = { id: string; side: 'for' | 'against'; scored: boolean; playerNumber?: number }

export type LiveMatchSession = {
  date: string
  team: LiveMatchTeam
  slotColumn: number
  tournamentId?: string
  tournamentMatchId?: string
  startedAt?: string
  historyStartedAt?: string
  /** Heure du dernier geste sur le chronomètre, pour départager deux saisies. */
  clockChangedAt?: string
  phase: 'ready' | 'firstHalf' | 'halftime' | 'secondHalf' | 'secondHalftime' | 'thirdPeriod' | 'finished'
  elapsedSeconds: number
  runningSince: string | null
  periodEndSeconds?: number[]
  format?: LiveMatchFormat
  starters: number[]
  substitutes: number[]
  events: LiveMatchEvent[]
  /** Temps de jeu corrigés à la main avant validation, en secondes, par numéro de joueur. */
  timeCorrections?: Record<string, number>
  keepers?: LiveKeeperChange[]
  shootout?: LiveShot[]
  completed: boolean
}

export type LiveMatchHistoryEntry = {
  id: string
  archivedAt: string
  match: {
    opponent: string
    competition: string
    homeAway: string
    kickoffTime: string
  }
  session: LiveMatchSession
}

export type LivePlayerSummary = {
  number: number
  minutes: number
  /** Temps exact, présent dès qu'un changement du match est saisi à la seconde. */
  seconds?: number
  goals: number
  assists: number
}

export type LiveMatchSummary = {
  goalsFor: number
  goalsAgainst: number
  players: LivePlayerSummary[]
  elapsedSeconds: number
}

export const DEFAULT_LIVE_MATCH_FORMAT: LiveMatchFormat = {
  periods: 2,
  minutesPerPeriod: 25,
}

export function isLiveMatchFormat(value: unknown): value is LiveMatchFormat {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const format = value as Record<string, unknown>
  return (format.periods === 1 || format.periods === 2 || format.periods === 3) &&
    typeof format.minutesPerPeriod === 'number' &&
    Number.isSafeInteger(format.minutesPerPeriod) &&
    format.minutesPerPeriod >= 1 &&
    format.minutesPerPeriod <= 60 &&
    (format.playersOnPitch === undefined || format.playersOnPitch === 5 || format.playersOnPitch === 8)
}

export function getLiveMatchFormat(session: Pick<LiveMatchSession, 'format'>): LiveMatchFormat {
  return session.format ?? DEFAULT_LIVE_MATCH_FORMAT
}

export function canRefreshLiveMatchLineup(
  session: Pick<LiveMatchSession, 'phase' | 'elapsedSeconds' | 'runningSince' | 'events' | 'completed'>,
) {
  return session.phase === 'ready' &&
    session.elapsedSeconds === 0 &&
    session.runningSince === null &&
    session.events.length === 0 &&
    !session.completed
}

export function getLiveMatchMaximumSeconds(format: LiveMatchFormat) {
  return format.periods * format.minutesPerPeriod * 60
}

function periodForPhase(phase: LiveMatchSession['phase'], format: LiveMatchFormat, elapsedSeconds: number) {
  if (phase === 'secondHalf' || phase === 'secondHalftime') return 2
  if (phase === 'thirdPeriod') return 3
  if (phase === 'finished') {
    return Math.min(
      format.periods,
      Math.max(1, Math.ceil(elapsedSeconds / (format.minutesPerPeriod * 60))),
    )
  }
  return 1
}

export function getLiveElapsedSeconds(session: LiveMatchSession, now = Date.now()) {
  const runningSince = session.runningSince ? Date.parse(session.runningSince) : NaN
  const addedSeconds = Number.isFinite(runningSince)
    ? Math.max(0, Math.floor((now - runningSince) / 1000))
    : 0
  return session.elapsedSeconds + addedSeconds
}

export function getLivePeriodTargetSeconds(
  session: Pick<LiveMatchSession, 'phase' | 'format' | 'periodEndSeconds'>,
): number | null {
  const format = getLiveMatchFormat(session)
  const periodDuration = format.minutesPerPeriod * 60
  if (session.phase === 'firstHalf') return periodDuration
  if (session.phase === 'secondHalf') {
    const firstPeriodEnd = session.periodEndSeconds?.[0] ?? periodDuration
    return firstPeriodEnd + periodDuration
  }
  if (session.phase === 'thirdPeriod') {
    const secondPeriodEnd = session.periodEndSeconds?.[1] ?? periodDuration * 2
    return secondPeriodEnd + periodDuration
  }
  return null
}

export function getLiveMinute(session: LiveMatchSession, now = Date.now()) {
  const format = getLiveMatchFormat(session)
  const elapsedSeconds = getLiveElapsedSeconds(session, now)
  const period = periodForPhase(session.phase, format, elapsedSeconds)
  if (period === 1) {
    if (session.phase === 'halftime') {
      return Math.max(format.minutesPerPeriod, Math.ceil(elapsedSeconds / 60))
    }
    return Math.max(1, Math.ceil(elapsedSeconds / 60))
  }

  const periodStartSeconds = session.periodEndSeconds?.[period - 2] ?? (period - 1) * format.minutesPerPeriod * 60
  const periodStartMinutes = Math.max(
    (period - 1) * format.minutesPerPeriod,
    Math.ceil(periodStartSeconds / 60),
  )
  if (session.phase === 'secondHalftime') {
    return Math.max(
      periodStartMinutes + format.minutesPerPeriod,
      Math.ceil(elapsedSeconds / 60),
    )
  }
  if (session.phase === 'finished') {
    return Math.max(1, Math.ceil(elapsedSeconds / 60))
  }
  const periodMinute = Math.max(1, Math.floor(Math.max(0, elapsedSeconds - periodStartSeconds) / 60) + 1)
  return periodStartMinutes + periodMinute
}

export function formatLiveMinute(minute: number, _format: LiveMatchFormat = DEFAULT_LIVE_MATCH_FORMAT) {
  return `${minute}′`
}

export function formatPlayingTime(seconds: number) {
  const total = Math.max(0, Math.round(seconds))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

export function formatLiveEventTime(event: LiveMatchEvent, format?: LiveMatchFormat) {
  return event.kind === 'substitution' && event.atSecond !== undefined
    ? formatPlayingTime(event.atSecond)
    : formatLiveMinute(event.minute, format)
}

/** Minute de match correspondant à une seconde du chronomètre (même règle que getLiveMinute). */
export function getLiveMinuteAtSecond(session: LiveMatchSession, second: number) {
  const { minutesPerPeriod } = getLiveMatchFormat(session)
  const ends = session.periodEndSeconds ?? []
  const period = ends.filter((end) => second > end).length
  if (period === 0) return Math.max(1, Math.ceil(second / 60))
  const start = ends[period - 1]
  return Math.max(period * minutesPerPeriod, Math.ceil(start / 60)) + Math.floor((second - start) / 60) + 1
}

export function getLivePlayersOnPitch(session: LiveMatchSession) {
  const onPitch = new Set(session.starters)
  for (const event of session.events) {
    if (event.kind !== 'substitution') continue
    onPitch.delete(event.playerOut)
    onPitch.add(event.playerIn)
  }
  return onPitch
}

export function getLivePlayersAtMinute(session: LiveMatchSession, minute: number) {
  const onPitch = new Set(session.starters)
  for (const event of session.events) {
    if (event.minute > minute) break
    if (event.kind !== 'substitution') continue
    onPitch.delete(event.playerOut)
    onPitch.add(event.playerIn)
  }
  return onPitch
}

/** Par minute, puis à la seconde près entre deux changements horodatés. */
export function compareLiveEvents(left: LiveMatchEvent, right: LiveMatchEvent) {
  if (left.minute !== right.minute) return left.minute - right.minute
  return left.kind === 'substitution' && right.kind === 'substitution' &&
    left.atSecond !== undefined && right.atSecond !== undefined
    ? left.atSecond - right.atSecond
    : 0
}

export function insertLiveMatchEvent(
  session: LiveMatchSession,
  event: LiveMatchEvent,
): LiveMatchSession {
  const events = [...session.events, event]
    .map((item, index) => ({ item, index }))
    .sort((left, right) => compareLiveEvents(left.item, right.item) || left.index - right.index)
    .map(({ item }) => item)
  return { ...session, events }
}

export function getLivePlayersAtEvent(
  session: Pick<LiveMatchSession, 'starters' | 'events'>,
  eventId: string,
) {
  const onPitch = new Set(session.starters)
  for (const event of session.events) {
    if (event.id === eventId) return onPitch
    if (event.kind !== 'substitution') continue
    onPitch.delete(event.playerOut)
    onPitch.add(event.playerIn)
  }
  throw new Error('Action introuvable dans le match.')
}

function remapCorrections(corrections: Record<string, number>, remap: (number: number) => number) {
  return Object.fromEntries(Object.entries(corrections).map(([number, seconds]) => [remap(Number(number)), seconds]))
}

/** Reporte un changement de numéro sur les temps corrigés, les gardiens et les tireurs. */
function remapExtras(session: LiveMatchSession, remap: (number: number) => number) {
  return {
    ...(session.timeCorrections ? { timeCorrections: remapCorrections(session.timeCorrections, remap) } : {}),
    ...(session.keepers ? { keepers: session.keepers.map((keeper) => ({ ...keeper, number: remap(keeper.number) })) } : {}),
    ...(session.shootout ? {
      shootout: session.shootout.map((shot) => shot.playerNumber === undefined ? shot : { ...shot, playerNumber: remap(shot.playerNumber) }),
    } : {}),
  }
}

/**
 * Gardien actuel et temps passé dans les buts. Si le gardien sort, son remplaçant prend les gants.
 */
export function getLiveKeeping(session: LiveMatchSession, now = Date.now()) {
  const elapsed = getLiveElapsedSeconds(session, now)
  const seconds = new Map<number, number>()
  let keeper: number | null = null
  let since = 0
  const hand = (next: number, at: number) => {
    if (keeper !== null) seconds.set(keeper, (seconds.get(keeper) ?? 0) + Math.max(0, at - since))
    keeper = next
    since = at
  }
  const changes = [
    ...session.events.flatMap((event) => event.kind === 'substitution'
      ? [{ at: event.atSecond ?? event.minute * 60, order: 0, out: event.playerOut as number | null, number: event.playerIn }]
      : []),
    ...(session.keepers ?? []).map((item) => ({ at: item.atSecond, order: 1, out: null, number: item.number })),
  ].sort((left, right) => left.at - right.at || left.order - right.order)
  for (const change of changes) {
    if (change.out === null || change.out === keeper) hand(change.number, Math.min(change.at, elapsed))
  }
  if (keeper !== null) seconds.set(keeper, (seconds.get(keeper) ?? 0) + Math.max(0, elapsed - since))
  return { keeper: keeper as number | null, seconds }
}

export function getLiveShootoutScore(session: Pick<LiveMatchSession, 'shootout'>) {
  const count = (side: LiveShot['side']) => (session.shootout ?? []).filter((shot) => shot.side === side && shot.scored).length
  return { goalsFor: count('for'), goalsAgainst: count('against') }
}

/** Force le temps de jeu d'un joueur ; null revient au temps calculé. */
export function correctLivePlayingTime(session: LiveMatchSession, number: number, seconds: number | null): LiveMatchSession {
  const corrections = { ...session.timeCorrections }
  if (seconds === null) delete corrections[number]
  else corrections[number] = seconds
  return { ...session, timeCorrections: Object.keys(corrections).length > 0 ? corrections : undefined }
}

export function swapLiveMatchStarterAndSubstitute(
  session: LiveMatchSession,
  starterNumber: number,
  substituteNumber: number,
): LiveMatchSession {
  if (
    starterNumber === substituteNumber ||
    !session.starters.includes(starterNumber) ||
    !session.substitutes.includes(substituteNumber)
  ) {
    throw new Error('Sélectionne un titulaire et un remplaçant différents.')
  }
  const swap = (number: number) =>
    number === starterNumber ? substituteNumber :
      number === substituteNumber ? starterNumber : number
  const swapOptional = (number: number | undefined) =>
    number === undefined ? undefined : swap(number)

  return {
    ...session,
    starters: session.starters.map(swap),
    substitutes: session.substitutes.map(swap),
    ...remapExtras(session, swap),
    events: session.events.map((event) => event.kind === 'goal'
      ? {
          ...event,
          scorerNumber: swapOptional(event.scorerNumber),
          assistNumber: swapOptional(event.assistNumber),
        }
      : {
          ...event,
          playerOut: swap(event.playerOut),
          playerIn: swap(event.playerIn),
        }),
  }
}

export function reassignLiveMatchPlayer(
  session: LiveMatchSession,
  absentPlayerNumber: number,
  officialPlayerNumber: number,
  officialStarters: number[],
  officialSubstitutes: number[],
): LiveMatchSession {
  const sessionPlayers = [...session.starters, ...session.substitutes]
  const officialPlayers = [...officialStarters, ...officialSubstitutes]
  if (
    absentPlayerNumber === officialPlayerNumber ||
    !sessionPlayers.includes(absentPlayerNumber) ||
    !officialPlayers.includes(officialPlayerNumber) ||
    !officialStarters.length ||
    officialStarters.length > 8 ||
    new Set(officialPlayers).size !== officialPlayers.length
  ) {
    throw new Error('Choisis un joueur du direct à remplacer et un joueur de la feuille officielle.')
  }

  const remap = (number: number) => number === absentPlayerNumber ? officialPlayerNumber : number
  return {
    ...session,
    starters: [...officialStarters],
    substitutes: [...officialSubstitutes],
    ...remapExtras(session, remap),
    events: session.events.map((event) => event.kind === 'goal'
      ? {
          ...event,
          scorerNumber: event.scorerNumber === undefined ? undefined : remap(event.scorerNumber),
          assistNumber: event.assistNumber === undefined ? undefined : remap(event.assistNumber),
        }
      : {
          ...event,
          playerOut: remap(event.playerOut),
          playerIn: remap(event.playerIn),
        }),
  }
}

function elapsedSecondsAtMinute(minute: number, format: LiveMatchFormat) {
  if (minute <= 0) return 0
  const period = Math.min(format.periods - 1, Math.floor((minute - 1) / format.minutesPerPeriod))
  const periodMinute = minute - period * format.minutesPerPeriod
  const elapsedMinutes = period === 0
    ? periodMinute
    : period * format.minutesPerPeriod + periodMinute - 1
  return elapsedMinutes * 60
}

export function createLiveMatchSession(input: {
  date: string
  team: LiveMatchTeam
  slotColumn: number
  tournamentId?: string
  tournamentMatchId?: string
  starters: number[]
  substitutes: number[]
  format?: LiveMatchFormat
}): LiveMatchSession {
  return {
    ...input,
    format: input.format ?? DEFAULT_LIVE_MATCH_FORMAT,
    phase: 'ready',
    elapsedSeconds: 0,
    runningSince: null,
    events: [],
    completed: false,
  }
}

export function calculateLiveMatchSummary(session: LiveMatchSession, now = Date.now()): LiveMatchSummary {
  const allPlayers = [...session.starters, ...session.substitutes]
  if (
    session.starters.length === 0 ||
    session.starters.length > 8 ||
    allPlayers.some((number) => !Number.isSafeInteger(number) || number <= 0) ||
    new Set(allPlayers).size !== allPlayers.length
  ) {
    throw new Error('La composition de départ est invalide.')
  }

  const availablePlayers = new Set(allPlayers)
  const onPitch = new Set(session.starters)
  /** Seconde d'entrée sur le terrain de chaque joueur présent. */
  const enteredAt = new Map<number, number>(session.starters.map((number) => [number, 0]))
  const secondsPlayed = new Map<number, number>(allPlayers.map((number) => [number, 0]))
  const goals = new Map<number, number>()
  const assists = new Map<number, number>()
  const format = getLiveMatchFormat(session)
  const currentMinute = getLiveMinute(session, now)
  const elapsedSeconds = getLiveElapsedSeconds(session, now)
  const corrections = session.timeCorrections ?? {}
  const isTimed = Object.keys(corrections).length > 0 || session.events.some((event) => event.kind === 'substitution' && event.atSecond !== undefined)
  let goalsFor = 0
  let goalsAgainst = 0

  for (const event of session.events) {
    if (!Number.isSafeInteger(event.minute) || event.minute < 1 || event.minute > currentMinute) {
      throw new Error('Une action contient une minute invalide.')
    }

    if (event.kind === 'goal') {
      if (event.side === 'against') {
        goalsAgainst += 1
        continue
      }
      goalsFor += 1
      if (event.scorerNumber !== undefined) {
        if (!availablePlayers.has(event.scorerNumber) || !onPitch.has(event.scorerNumber)) {
          throw new Error('Le buteur doit être un joueur présent sur le terrain à cette minute.')
        }
        goals.set(event.scorerNumber, (goals.get(event.scorerNumber) ?? 0) + 1)
      }
      if (event.assistNumber !== undefined) {
        if (!availablePlayers.has(event.assistNumber) || !onPitch.has(event.assistNumber)) {
          throw new Error('Le passeur doit être un joueur présent sur le terrain à cette minute.')
        }
        assists.set(event.assistNumber, (assists.get(event.assistNumber) ?? 0) + 1)
      }
      continue
    }

    const { playerOut, playerIn } = event
    if (
      !availablePlayers.has(playerOut) ||
      !availablePlayers.has(playerIn) ||
      playerOut === playerIn ||
      !onPitch.has(playerOut) ||
      onPitch.has(playerIn)
    ) {
      throw new Error('Remplacement invalide : vérifie les joueurs présents sur le terrain et sur le banc.')
    }
    const enteredSecond = enteredAt.get(playerOut)
    if (enteredSecond === undefined) throw new Error('Impossible de calculer le temps de jeu du joueur remplacé.')
    const changeSecond = event.atSecond === undefined
      ? elapsedSecondsAtMinute(event.minute, format)
      : Math.min(event.atSecond, elapsedSeconds)
    secondsPlayed.set(playerOut, (secondsPlayed.get(playerOut) ?? 0) + Math.max(0, changeSecond - enteredSecond))
    enteredAt.delete(playerOut)
    onPitch.delete(playerOut)
    onPitch.add(playerIn)
    enteredAt.set(playerIn, changeSecond)
  }

  for (const number of onPitch) {
    const enteredSecond = enteredAt.get(number)
    if (enteredSecond !== undefined) {
      secondsPlayed.set(number, (secondsPlayed.get(number) ?? 0) + Math.max(0, elapsedSeconds - enteredSecond))
    }
  }

  return {
    goalsFor,
    goalsAgainst,
    elapsedSeconds,
    players: allPlayers.map((number) => {
      const seconds = corrections[number] ?? secondsPlayed.get(number) ?? 0
      return {
        number,
        minutes: Math.round(seconds / 60),
        ...(isTimed ? { seconds } : {}),
        goals: goals.get(number) ?? 0,
        assists: assists.get(number) ?? 0,
      }
    }),
  }
}

export function areLiveSessionsEqual(
  left: LiveMatchSession | null,
  right: LiveMatchSession | null,
): boolean {
  if (left === right) return true
  if (!left || !right) return false

  if (
    left.date !== right.date ||
    left.team !== right.team ||
    left.slotColumn !== right.slotColumn ||
    left.tournamentId !== right.tournamentId ||
    left.tournamentMatchId !== right.tournamentMatchId ||
    left.phase !== right.phase ||
    left.startedAt !== right.startedAt ||
    left.historyStartedAt !== right.historyStartedAt ||
    getLiveMatchFormat(left).periods !== getLiveMatchFormat(right).periods ||
    getLiveMatchFormat(left).minutesPerPeriod !== getLiveMatchFormat(right).minutesPerPeriod ||
    left.completed !== right.completed ||
    JSON.stringify(left.keepers ?? []) !== JSON.stringify(right.keepers ?? []) ||
    JSON.stringify(left.shootout ?? []) !== JSON.stringify(right.shootout ?? []) ||
    JSON.stringify(left.timeCorrections ?? {}) !== JSON.stringify(right.timeCorrections ?? {}) ||
    left.runningSince !== right.runningSince ||
    left.elapsedSeconds !== right.elapsedSeconds ||
    JSON.stringify(left.periodEndSeconds ?? []) !== JSON.stringify(right.periodEndSeconds ?? []) ||
    JSON.stringify(left.starters) !== JSON.stringify(right.starters) ||
    JSON.stringify(left.substitutes) !== JSON.stringify(right.substitutes) ||
    left.events.length !== right.events.length
  ) {
    return false
  }

  for (let i = 0; i < left.events.length; i += 1) {
    const a = left.events[i]
    const b = right.events[i]
    if (a.id !== b.id || a.minute !== b.minute || a.kind !== b.kind) return false
    if (a.kind === 'goal' && b.kind === 'goal') {
      if (a.side !== b.side || a.scorerNumber !== b.scorerNumber || a.assistNumber !== b.assistNumber) {
        return false
      }
    } else if (a.kind === 'substitution' && b.kind === 'substitution') {
      if (a.playerOut !== b.playerOut || a.playerIn !== b.playerIn || a.atSecond !== b.atSecond) return false
    }
  }

  return true
}
