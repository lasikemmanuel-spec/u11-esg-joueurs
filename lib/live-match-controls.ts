import {
  compareLiveEvents,
  DEFAULT_LIVE_MATCH_FORMAT,
  getLiveElapsedSeconds,
  getLiveMatchFormat,
  getLiveMinute,
  getLiveMinuteAtSecond,
  getLivePeriodTargetSeconds,
  type LiveMatchFormat,
  type LiveMatchSession,
} from '@/lib/live-match-shared'
import type { TournamentLiveContext } from '@/lib/tournaments-shared'

type Phase = LiveMatchSession['phase']

function currentPeriodNumber(phase: Phase) {
  return phase === 'thirdPeriod' ? 3 : phase === 'secondHalf' ? 2 : 1
}

/** Ce que le chronomètre affiche à un instant donné : temps écoulé, période, temps additionnel. */
export function getLiveClockState(session: LiveMatchSession | null, now: number) {
  const format = session ? getLiveMatchFormat(session) : DEFAULT_LIVE_MATCH_FORMAT
  const elapsedSeconds = session ? getLiveElapsedSeconds(session, now) : 0
  const periodTargetSeconds = session ? getLivePeriodTargetSeconds(session) : null
  const isPeriodOvertime = Boolean(
    session &&
      session.phase !== 'ready' &&
      session.phase !== 'halftime' &&
      session.phase !== 'secondHalftime' &&
      session.phase !== 'finished' &&
      periodTargetSeconds !== null &&
      elapsedSeconds >= periodTargetSeconds,
  )
  const canEndCurrentPeriod = Boolean(
    session &&
      ((session.phase === 'firstHalf' && format.periods >= 2) ||
        (session.phase === 'secondHalf' && format.periods === 3)),
  )

  let periodTitle = ''
  if (session) {
    if (session.phase === 'finished') periodTitle = 'Fin du match'
    else if (session.phase === 'halftime' || session.phase === 'secondHalftime') {
      periodTitle = `Pause après la période ${session.phase === 'halftime' ? 1 : 2}`
    } else {
      periodTitle = `Période ${currentPeriodNumber(session.phase)}${isPeriodOvertime ? ' · Temps additionnel' : ''}`
    }
  }

  return {
    format,
    elapsedSeconds,
    maximumMatchMinute: format.periods * format.minutesPerPeriod,
    currentMatchMinute: session ? getLiveMinute(session, now) : 1,
    isPeriodOvertime,
    overtimeSeconds: isPeriodOvertime && periodTargetSeconds !== null ? elapsedSeconds - periodTargetSeconds : 0,
    canEndCurrentPeriod,
    periodTitle,
  }
}

/** Le chronomètre peut partir : avant le match, à une pause ou quand il est arrêté. */
export function canStartLiveClock(session: Pick<LiveMatchSession, 'phase' | 'runningSince'>) {
  return session.phase === 'ready' ||
    session.phase === 'halftime' ||
    (session.runningSince === null && session.phase !== 'finished')
}

export function getStartButtonLabel(phase: Phase, periods: LiveMatchFormat['periods']) {
  if (phase === 'ready') return periods === 1 ? 'Démarrer le match' : 'Démarrer la période 1'
  if (phase === 'halftime') return 'Démarrer la période 2'
  if (phase === 'secondHalftime') return 'Démarrer la période 3'
  return 'Reprendre'
}

/** Lance ou relance le chronomètre ; au coup d'envoi, note l'heure de début du match. */
export function startLiveSession(session: LiveMatchSession, now: number, nowIso: string): LiveMatchSession {
  const phase: Phase = session.phase === 'ready'
    ? 'firstHalf'
    : session.phase === 'halftime'
      ? 'secondHalf'
      : session.phase === 'secondHalftime'
        ? 'thirdPeriod'
        : session.phase
  const startedAt = session.startedAt ?? (session.phase === 'ready' ? nowIso : undefined)
  const historyStartedAt = session.historyStartedAt ?? (session.phase === 'ready' ? startedAt : undefined)
  return {
    ...session,
    ...(startedAt ? { startedAt } : {}),
    ...(historyStartedAt ? { historyStartedAt } : {}),
    phase,
    elapsedSeconds: getLiveElapsedSeconds(session, now),
    runningSince: nowIso,
  }
}

export function pauseLiveSession(session: LiveMatchSession, now: number): LiveMatchSession {
  return { ...session, elapsedSeconds: getLiveElapsedSeconds(session, now), runningSince: null }
}

/** Arrête la période en cours et passe à la pause ; rien à faire s'il n'y a pas de période suivante. */
export function endLivePeriod(session: LiveMatchSession, now: number): LiveMatchSession | null {
  const format = getLiveMatchFormat(session)
  const elapsed = getLiveElapsedSeconds(session, now)
  if (session.phase === 'firstHalf') {
    return { ...session, elapsedSeconds: elapsed, runningSince: null, phase: 'halftime', periodEndSeconds: [elapsed] }
  }
  if (session.phase === 'secondHalf' && format.periods === 3) {
    const firstEnd = session.periodEndSeconds?.[0] ?? format.minutesPerPeriod * 60
    return { ...session, elapsedSeconds: elapsed, runningSince: null, phase: 'secondHalftime', periodEndSeconds: [firstEnd, elapsed] }
  }
  return null
}

export function finishLiveSession(session: LiveMatchSession, now: number): LiveMatchSession {
  return { ...session, elapsedSeconds: getLiveElapsedSeconds(session, now), runningSince: null, phase: 'finished' }
}

/**
 * Corrige un événement : sa minute, et pour un but de l'ESG le buteur et le passeur
 * (vides = non renseignés). La chronologie est retriée.
 */
export function editLiveEvent(
  session: LiveMatchSession,
  eventId: string,
  edit: {
    minute: number
    scorerNumber: string
    assistNumber: string
    /** Pour un changement : heure exacte et joueurs ; la minute en découle. */
    substitution?: { atSecond: number; playerOut: number; playerIn: number }
  },
): LiveMatchSession {
  const events = session.events
    .map((event) => {
      if (event.id !== eventId) return event
      if (event.kind === 'substitution') {
        if (edit.substitution) {
          return { ...event, ...edit.substitution, minute: getLiveMinuteAtSecond(session, edit.substitution.atSecond) }
        }
        // Une minute corrigée à la main remplace l'horodatage exact.
        return edit.minute === event.minute ? event : { ...event, minute: edit.minute, atSecond: undefined }
      }
      if (event.side !== 'for') return { ...event, minute: edit.minute }
      return {
        ...event,
        minute: edit.minute,
        scorerNumber: edit.scorerNumber ? Number(edit.scorerNumber) : undefined,
        assistNumber: edit.assistNumber ? Number(edit.assistNumber) : undefined,
      }
    })
    .sort(compareLiveEvents)
  return { ...session, events }
}

export function tournamentFormat(context: Pick<TournamentLiveContext, 'periods' | 'minutesPerPeriod' | 'playersOnPitch'>): LiveMatchFormat {
  return { periods: context.periods, minutesPerPeriod: context.minutesPerPeriod, playersOnPitch: context.playersOnPitch }
}

export function isSameLiveFormat(left: LiveMatchFormat, right: LiveMatchFormat) {
  return left.periods === right.periods &&
    left.minutesPerPeriod === right.minutesPerPeriod &&
    (left.playersOnPitch ?? 8) === (right.playersOnPitch ?? 8)
}
