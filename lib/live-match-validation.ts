import {
  calculateLiveMatchSummary,
  canRefreshLiveMatchLineup,
  DEFAULT_LIVE_MATCH_FORMAT,
  getLiveMinute,
  isLiveMatchFormat,
  type LiveMatchEvent,
  type LiveMatchHistoryEntry,
  type LiveMatchSession,
} from '@/lib/live-match-shared'
import { MATCH_SEASON_END, MATCH_SEASON_START } from '@/lib/match-season'

const LIVE_PHASES = ['ready', 'firstHalf', 'halftime', 'secondHalf', 'secondHalftime', 'thirdPeriod', 'finished']

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isPlayerNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

function isOptionalDate(value: unknown) {
  return value === undefined || (typeof value === 'string' && Number.isFinite(Date.parse(value)))
}

function isOptionalList(value: unknown, isValid: (item: Record<string, unknown>) => boolean) {
  return value === undefined || (Array.isArray(value) && value.length <= 100 &&
    value.every((item) => isRecord(item) && typeof item.id === 'string' && item.id.length <= 80 && isValid(item)))
}

function isTimeCorrections(value: unknown) {
  return value === undefined || (isRecord(value) &&
    Object.values(value).every((seconds) => Number.isSafeInteger(seconds) && (seconds as number) >= 0 && (seconds as number) <= 3 * 60 * 60))
}

/** But (de l'ESG avec buteur et passeur facultatifs, ou de l'adversaire) ou remplacement. */
export function isLiveEvent(value: unknown): value is LiveMatchEvent {
  if (!isRecord(value) || typeof value.id !== 'string' || value.id.length > 80) return false
  if (!Number.isSafeInteger(value.minute) || (value.minute as number) < 1) return false
  if (value.kind === 'goal') {
    return (value.side === 'for' || value.side === 'against') &&
      (value.scorerNumber === undefined || isPlayerNumber(value.scorerNumber)) &&
      (value.assistNumber === undefined || isPlayerNumber(value.assistNumber)) &&
      (value.side !== 'against' || (value.scorerNumber === undefined && value.assistNumber === undefined))
  }
  return value.kind === 'substitution' &&
    isPlayerNumber(value.playerOut) &&
    isPlayerNumber(value.playerIn) &&
    value.playerOut !== value.playerIn &&
    (value.atSecond === undefined || (Number.isSafeInteger(value.atSecond) && (value.atSecond as number) >= 0))
}

/**
 * Forme d'une session de direct envoyée ou relue : format, phase cohérente avec le nombre de périodes,
 * chronomètre, composition (sans doublon) et actions. Les deux sortes de match ne diffèrent que par
 * la colonne de match acceptée et par la vérification des phases d'un match en une seule période.
 */
function isLiveSessionData(
  value: unknown,
  rules: { isValidSlotColumn: (slotColumn: number) => boolean; checkSinglePeriodPhases: boolean },
): value is LiveMatchSession {
  if (!isRecord(value)) return false
  const format = value.format === undefined ? undefined : isLiveMatchFormat(value.format) ? value.format : null
  if (format === null) return false
  const periods = (format ?? DEFAULT_LIVE_MATCH_FORMAT).periods
  if ((value.phase === 'secondHalftime' || value.phase === 'thirdPeriod') && periods !== 3) return false
  if (rules.checkSinglePeriodPhases && (value.phase === 'halftime' || value.phase === 'secondHalf') && periods < 2) return false

  const players = [
    ...(Array.isArray(value.starters) ? value.starters : []),
    ...(Array.isArray(value.substitutes) ? value.substitutes : []),
  ]
  return typeof value.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.date) &&
    (value.team === 'E1' || value.team === 'E2') &&
    typeof value.slotColumn === 'number' &&
    Number.isSafeInteger(value.slotColumn) &&
    rules.isValidSlotColumn(value.slotColumn) &&
    LIVE_PHASES.includes(String(value.phase)) &&
    typeof value.elapsedSeconds === 'number' &&
    Number.isSafeInteger(value.elapsedSeconds) &&
    value.elapsedSeconds >= 0 &&
    (value.runningSince === null || (
      typeof value.runningSince === 'string' && Number.isFinite(Date.parse(value.runningSince))
    )) &&
    isOptionalDate(value.startedAt) &&
    isOptionalDate(value.historyStartedAt) &&
    Array.isArray(value.starters) &&
    value.starters.length > 0 &&
    value.starters.length <= 8 &&
    value.starters.every(isPlayerNumber) &&
    Array.isArray(value.substitutes) &&
    value.substitutes.length <= 40 &&
    value.substitutes.every(isPlayerNumber) &&
    new Set(players).size === players.length &&
    players.length <= 48 &&
    Array.isArray(value.events) &&
    value.events.length <= 200 &&
    value.events.every(isLiveEvent) &&
    isTimeCorrections(value.timeCorrections) &&
    isOptionalList(value.keepers, (item) => isPlayerNumber(item.number) && Number.isSafeInteger(item.atSecond) && (item.atSecond as number) >= 0) &&
    isOptionalList(value.shootout, (item) => (item.side === 'for' || item.side === 'against') && typeof item.scored === 'boolean' &&
      (item.playerNumber === undefined || isPlayerNumber(item.playerNumber))) &&
    new Set(value.events.map((event) => (event as LiveMatchEvent).id)).size === value.events.length &&
    typeof value.completed === 'boolean' &&
    (!value.completed || value.phase === 'finished')
}

/** Colonne d'un match dans le tableur du calendrier : 2, 6, 10… */
export function isCalendarSlotColumn(slotColumn: number) {
  return slotColumn >= 2 && (slotColumn - 2) % 4 === 0
}

/** Session d'un match du calendrier. */
export function isLiveSession(value: unknown): value is LiveMatchSession {
  return isLiveSessionData(value, { isValidSlotColumn: isCalendarSlotColumn, checkSinglePeriodPhases: false })
}

/** Session d'un match saisi dans un tournoi (sa colonne est remplacée par 0 à l'enregistrement). */
export function isTournamentLiveSession(value: unknown): value is LiveMatchSession {
  return isLiveSessionData(value, { isValidSlotColumn: (slotColumn) => slotColumn >= 0, checkSinglePeriodPhases: true })
}

/** Feuille de match archivée : session validée et identifiant cohérent avec elle. */
export function isLiveMatchHistoryEntry(value: unknown): value is LiveMatchHistoryEntry {
  if (!isRecord(value) || typeof value.id !== 'string' ||
    typeof value.archivedAt !== 'string' || !Number.isFinite(Date.parse(value.archivedAt)) ||
    !isRecord(value.match) || !isLiveSession(value.session)) return false
  const { session, match } = value
  return session.completed &&
    typeof session.historyStartedAt === 'string' &&
    Number.isFinite(Date.parse(session.historyStartedAt)) &&
    value.id === `${session.date}-${session.team}-${session.slotColumn}-${session.historyStartedAt}` &&
    typeof match.opponent === 'string' &&
    typeof match.competition === 'string' &&
    typeof match.homeAway === 'string' &&
    typeof match.kickoffTime === 'string'
}

/** Date réelle au format AAAA-MM-JJ, comprise dans la saison. */
export function isValidMatchDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value &&
    value >= MATCH_SEASON_START &&
    value <= MATCH_SEASON_END
}

/** Date du tableur (ISO ou jour/mois/année) en AAAA-MM-JJ, ou '' si illisible. */
export function dateKey(value: string) {
  const iso = value.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  const dayFirst = value.trim().match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/)
  if (dayFirst) return `${dayFirst[3]}-${dayFirst[2].padStart(2, '0')}-${dayFirst[1].padStart(2, '0')}`
  return ''
}

/** Mêmes joueurs, dans n'importe quel ordre. */
export function sameNumberSet(left: number[], right: number[]) {
  const sortedLeft = [...left].sort((a, b) => a - b)
  const sortedRight = [...right].sort((a, b) => a - b)
  return sortedLeft.length === sortedRight.length &&
    sortedLeft.every((number, index) => number === sortedRight[index])
}

export function sameLineup(
  left: Pick<LiveMatchSession, 'starters' | 'substitutes'>,
  right: Pick<LiveMatchSession, 'starters' | 'substitutes'>,
) {
  return sameNumberSet(left.starters, right.starters) && sameNumberSet(left.substitutes, right.substitutes)
}

/** Les actions sont dans l'ordre, ne dépassent pas le chronomètre, et le bilan du match se calcule. */
export function validateEventTimeline(session: LiveMatchSession, now = Date.now()) {
  const currentMinute = getLiveMinute(session, now)
  let previousMinute = 0
  for (const event of session.events) {
    if (event.minute < previousMinute || event.minute > currentMinute) {
      throw new Error('Les actions doivent être saisies dans l’ordre et ne pas dépasser le chronomètre.')
    }
    previousMinute = event.minute
  }
  calculateLiveMatchSummary(session, now)
}

/** Une réinitialisation renvoie une session vierge : prête, chronomètre à zéro, sans action. */
export function isResetLiveSession(session: LiveMatchSession) {
  return canRefreshLiveMatchLineup(session)
}

/** Coup d'envoi : la première période démarre à l'instant. */
export function isKickoffSession(session: Pick<LiveMatchSession, 'phase' | 'elapsedSeconds' | 'runningSince'>) {
  return session.phase === 'firstHalf' && session.elapsedSeconds === 0 && session.runningSince !== null
}

/** Message à renvoyer si la session ne peut pas être simplement sauvegardée, sinon null. */
export function getSaveBlocker(session: LiveMatchSession) {
  return session.completed || (session.phase === 'finished' && session.runningSince)
    ? 'Termine le chronomètre avant de valider le match.'
    : null
}

/** Message à renvoyer si le match ne peut pas encore être validé, sinon null. */
export function getFinalizeBlocker(session: LiveMatchSession) {
  return session.phase !== 'finished' || session.runningSince
    ? 'Arrête le chronomètre avant de valider le match.'
    : null
}

/** Durée corrigée d'une feuille archivée : au moins jusqu'à la dernière action enregistrée. */
export function getDurationCorrectionError(session: LiveMatchSession, durationMinutes: number) {
  const maxEventMinute = session.events.reduce((max, event) => Math.max(max, event.minute), 0)
  return durationMinutes < maxEventMinute
    ? `La durée corrigée (${durationMinutes} min) ne peut pas être inférieure à la dernière action enregistrée (min ${maxEventMinute}).`
    : null
}
