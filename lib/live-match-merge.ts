import { compareLiveEvents, type LiveMatchEvent, type LiveMatchSession } from '@/lib/live-match-shared'

/*
 * Deux éducateurs peuvent saisir le même match. Chaque appareil envoie sa session et la « base » :
 * la dernière version du serveur dont elle est partie. On n'applique au serveur que ce que
 * l'appareil a réellement changé depuis cette base, sans effacer les saisies de l'autre.
 */

const PHASE_ORDER: LiveMatchSession['phase'][] = ['ready', 'firstHalf', 'halftime', 'secondHalf', 'secondHalftime', 'thirdPeriod', 'finished']

export const RESET_CONFLICT = 'Un autre éducateur a réinitialisé ce match.'
export const FINALIZE_CONFLICT = 'Un autre éducateur a modifié le match entre-temps : vérifie le récapitulatif, puis valide à nouveau.'

function eventContent(event: LiveMatchEvent) {
  return JSON.stringify(event.kind === 'goal'
    ? [event.minute, event.side, event.scorerNumber ?? null, event.assistNumber ?? null]
    : [event.minute, event.playerOut, event.playerIn, event.atSecond ?? null])
}

function twinContent(event: LiveMatchEvent) {
  return eventContent(event.kind === 'substitution' ? { ...event, atSecond: undefined } : event)
}

function clock(session: LiveMatchSession) {
  const { phase, elapsedSeconds, runningSince, periodEndSeconds, startedAt, historyStartedAt } = session
  return { phase, elapsedSeconds, runningSince, periodEndSeconds, startedAt, historyStartedAt }
}

function lineup({ starters, substitutes }: LiveMatchSession) {
  return { starters, substitutes }
}

function same(left: unknown, right: unknown) {
  return JSON.stringify(left) === JSON.stringify(right)
}

function mergeEvents(base: LiveMatchEvent[], mine: LiveMatchEvent[], theirs: LiveMatchEvent[]) {
  const baseById = new Map(base.map((event) => [event.id, event]))
  const mineById = new Map(mine.map((event) => [event.id, event]))
  const theirIds = new Set(theirs.map((event) => event.id))

  const events = theirs.flatMap((event) => {
    const before = baseById.get(event.id)
    if (!before) return [event]
    const after = mineById.get(event.id)
    if (!after) return []
    return [eventContent(after) === eventContent(before) ? event : after]
  })

  // Le même but ou le même changement saisi sur les deux appareils ne compte qu'une fois.
  const unmatched = theirs.filter((event) => !baseById.has(event.id) && !mineById.has(event.id))
  for (const event of mine) {
    if (baseById.has(event.id) || theirIds.has(event.id)) continue
    const twin = unmatched.findIndex((other) => other.kind === event.kind && twinContent(other) === twinContent(event))
    if (twin >= 0) unmatched.splice(twin, 1)
    else events.push(event)
  }

  // Le tri est stable : à la même minute, l'ordre de saisie est conservé.
  return events.sort(compareLiveEvents)
}

/** Gardiens et tirs au but : on reporte seulement les ajouts et les retraits de cet appareil. */
function mergeById<T extends { id: string }>(base: T[] = [], mine: T[] = [], theirs: T[] = []) {
  const baseIds = new Set(base.map((item) => item.id))
  const mineIds = new Set(mine.map((item) => item.id))
  const theirIds = new Set(theirs.map((item) => item.id))
  return [
    ...theirs.filter((item) => !baseIds.has(item.id) || mineIds.has(item.id)),
    ...mine.filter((item) => !baseIds.has(item.id) && !theirIds.has(item.id)),
  ]
}

export function mergeLiveSessions(
  base: LiveMatchSession,
  mine: LiveMatchSession,
  theirs: LiveMatchSession,
): LiveMatchSession {
  if (theirs.phase === 'ready' && base.phase !== 'ready') throw new Error(RESET_CONFLICT)

  // Chronomètre : celui qui l'a changé l'emporte ; s'ils l'ont fait tous les deux, le plus avancé,
  // et dans la même période le geste le plus récent.
  const takeMyClock = !same(clock(mine), clock(base)) && (
    same(clock(theirs), clock(base)) ||
    PHASE_ORDER.indexOf(mine.phase) > PHASE_ORDER.indexOf(theirs.phase) ||
    (mine.phase === theirs.phase && (mine.clockChangedAt ?? '') > (theirs.clockChangedAt ?? ''))
  )

  return {
    ...theirs,
    ...(takeMyClock ? { ...clock(mine), clockChangedAt: mine.clockChangedAt } : {}),
    ...(same(lineup(mine), lineup(base)) ? {} : lineup(mine)),
    ...(same(mine.format, base.format) ? {} : { format: mine.format }),
    ...(same(mine.timeCorrections, base.timeCorrections) ? {} : { timeCorrections: mine.timeCorrections }),
    events: mergeEvents(base.events, mine.events, theirs.events),
    ...(mine.keepers || theirs.keepers
      ? { keepers: mergeById(base.keepers, mine.keepers, theirs.keepers).sort((left, right) => left.atSecond - right.atSecond) }
      : {}),
    ...(mine.shootout || theirs.shootout ? { shootout: mergeById(base.shootout, mine.shootout, theirs.shootout) } : {}),
    completed: mine.completed,
  }
}

/** La fusion a-t-elle apporté quelque chose que l'appareil n'avait pas ? */
export function hasRemoteChanges(mine: LiveMatchSession, merged: LiveMatchSession) {
  return !same(clock(mine), clock(merged)) ||
    !same(lineup(mine), lineup(merged)) ||
    !same(mine.timeCorrections, merged.timeCorrections) ||
    !same(mine.keepers ?? [], merged.keepers ?? []) ||
    !same(mine.shootout ?? [], merged.shootout ?? []) ||
    !same(mine.events.map(eventContent), merged.events.map(eventContent))
}

const queues = new Map<string, Promise<unknown>>()

/**
 * Fait passer un par un les enregistrements d'un même match sur cette instance du serveur,
 * pour qu'aucun ne fusionne avec une version en train d'être remplacée.
 */
export function withMatchLock<T>(key: string, task: () => Promise<T>): Promise<T> {
  const result = (queues.get(key) ?? Promise.resolve()).then(task, task)
  const settled = result.catch(() => undefined)
  queues.set(key, settled)
  void settled.then(() => { if (queues.get(key) === settled) queues.delete(key) })
  return result
}
