import type { TournamentItem, TournamentMatchFormPayload } from '@/lib/tournament-display'
import type { TournamentMatchProgress, TournamentPlayerMatchStat } from '@/lib/tournaments-shared'

/** Ligne d'un joueur : a joué ou non, titulaire ou remplaçant, et ses statistiques. */
export type PlayerMatchEntry = { goals: number; assists: number; minutes: number; seconds?: number; played: boolean; starter: boolean
  /** Temps mis de côté quand on décoche le joueur, pour le retrouver si on le recoche. Jamais enregistré. */
  setAsideTime?: { minutes: number; seconds?: number }
}

const EMPTY_ENTRY: PlayerMatchEntry = { goals: 0, assists: 0, minutes: 0, played: true, starter: false }

/**
 * Lignes joueurs au départ du formulaire : les convoqués sont cochés comme ayant joué ;
 * pour un match déjà saisi, seuls ceux qui ont joué restent cochés, avec leur rôle
 * (titulaire ou remplaçant) et leurs stats.
 */
export function buildInitialPlayerEntries(
  convokedPlayers: number[],
  match: Pick<TournamentMatchProgress, 'playedPlayers' | 'starters' | 'substitutes' | 'players'> | null,
) {
  const map = new Map<number, PlayerMatchEntry>()
  for (const number of convokedPlayers) map.set(number, { ...EMPTY_ENTRY })
  if (!match) return map

  const playedSet = new Set([...match.playedPlayers, ...match.starters, ...match.substitutes])
  for (const number of playedSet) {
    if (!map.has(number)) map.set(number, { ...EMPTY_ENTRY })
  }
  if (match.playedPlayers.length > 0 || match.starters.length > 0) {
    for (const [number, entry] of map.entries()) entry.played = playedSet.has(number)
  }
  for (const stat of match.players) {
    map.set(stat.number, { goals: stat.goals, assists: stat.assists, minutes: stat.minutes, ...(stat.seconds === undefined ? {} : { seconds: stat.seconds }), played: true, starter: false })
  }
  for (const number of match.starters) {
    const entry = map.get(number)
    if (entry) entry.starter = true
  }
  return map
}

/** Coche ou décoche « a joué » : un joueur décoché n'a aucun temps, mais le retrouve si on le recoche. */
export function togglePlayedEntry(entry: PlayerMatchEntry): PlayerMatchEntry {
  const { setAsideTime, ...rest } = entry
  if (!entry.played) return { ...rest, ...setAsideTime, played: true }
  return {
    ...rest,
    played: false,
    starter: false,
    minutes: 0,
    seconds: undefined,
    setAsideTime: { minutes: entry.minutes, seconds: entry.seconds },
  }
}

/** Applique une composition (ex. celle du match précédent) : ses joueurs jouent, les autres non. */
export function applyLineupToEntries(
  entries: Map<number, PlayerMatchEntry>,
  lineup: { starters: number[]; substitutes: number[] },
) {
  const next = new Map<number, PlayerMatchEntry>()
  for (const [number, entry] of entries) next.set(number, { ...entry, played: false, starter: false })
  for (const number of [...lineup.starters, ...lineup.substitutes]) {
    const entry = next.get(number) ?? { ...EMPTY_ENTRY }
    next.set(number, { ...entry, played: true, starter: lineup.starters.includes(number) })
  }
  return next
}

/** Nombre de titulaires cochés. */
export function countStarters(entries: Map<number, PlayerMatchEntry>) {
  let total = 0
  for (const entry of entries.values()) if (entry.played && entry.starter) total += 1
  return total
}

export function countAttributedGoals(entries: Map<number, PlayerMatchEntry>) {
  let total = 0
  for (const entry of entries.values()) total += entry.goals
  return total
}

/**
 * Joueurs qui ont joué, composition et statistiques des seuls joueurs qui ont marqué, passé ou des minutes.
 * Sans aucun titulaire choisi, la composition reste vide : on ne sait pas qui a commencé.
 */
export function collectPlayerStats(entries: Map<number, PlayerMatchEntry>) {
  const players: TournamentPlayerMatchStat[] = []
  const playedPlayers: number[] = []
  const starters: number[] = []
  const bench: number[] = []
  for (const [number, entry] of entries.entries()) {
    const hasStats = entry.goals > 0 || entry.assists > 0 || entry.minutes > 0 || (entry.seconds ?? 0) > 0
    if (entry.played || hasStats) {
      playedPlayers.push(number)
      if (entry.starter) starters.push(number)
      else bench.push(number)
    }
    if (hasStats) players.push({ number, minutes: entry.minutes, ...(entry.seconds === undefined ? {} : { seconds: entry.seconds }), goals: entry.goals, assists: entry.assists })
  }
  return { players, playedPlayers, starters, substitutes: starters.length > 0 ? bench : [] }
}

export type MatchFormFields = {
  matchId?: string
  team: 'E1' | 'E2'
  date: string
  stage: string
  kickoffTime: string
  opponent: string
  periods: 1 | 2 | 3
  minutesPerPeriod: string
  hasResult: boolean
  goalsFor: string
  goalsAgainst: string
  hasShootout: boolean
  shootoutFor: string
  shootoutAgainst: string
  isLiveRecorded: boolean
  editLiveStats: boolean
  playersOnPitch: number
  /** Direct lancé : la composition appartient au direct et n'est pas envoyée. */
  lineupLocked: boolean
  entries: Map<number, PlayerMatchEntry>
}

export function isDrawScore(fields: Pick<MatchFormFields, 'hasResult' | 'goalsFor' | 'goalsAgainst'>) {
  return fields.hasResult &&
    fields.goalsFor.trim() !== '' &&
    fields.goalsAgainst.trim() !== '' &&
    Number(fields.goalsFor) === Number(fields.goalsAgainst)
}

/** Vérifie le formulaire d'un match et prépare l'envoi, ou renvoie le message à afficher. */
export function buildMatchPayload(fields: MatchFormFields): { payload: TournamentMatchFormPayload } | { error: string } {
  const parsedMinutes = Number(fields.minutesPerPeriod)
  if (!fields.opponent.trim()) return { error: 'Indique le nom de l’adversaire.' }
  if (!Number.isSafeInteger(parsedMinutes) || parsedMinutes < 1 || parsedMinutes > 60) {
    return { error: 'La durée par période doit être comprise entre 1 et 60 minutes.' }
  }

  const goalsFor = fields.hasResult ? Number(fields.goalsFor) : null
  const goalsAgainst = fields.hasResult ? Number(fields.goalsAgainst) : null
  if (
    fields.hasResult &&
    (!Number.isSafeInteger(goalsFor) || (goalsFor ?? -1) < 0 ||
      !Number.isSafeInteger(goalsAgainst) || (goalsAgainst ?? -1) < 0)
  ) {
    return { error: 'Le score doit être un nombre entier positif.' }
  }
  const attributedGoals = countAttributedGoals(fields.entries)
  if (fields.hasResult && goalsFor !== null && attributedGoals > goalsFor) {
    return { error: `Tu as attribué ${attributedGoals} buts aux joueurs alors que le score ESG est ${goalsFor}.` }
  }

  const shootout = isDrawScore(fields) && fields.hasShootout
    ? { goalsFor: Math.max(0, Number(fields.shootoutFor) || 0), goalsAgainst: Math.max(0, Number(fields.shootoutAgainst) || 0) }
    : null
  const { players, playedPlayers, starters, substitutes } = collectPlayerStats(fields.entries)
  if (!fields.lineupLocked && starters.length > fields.playersOnPitch) {
    return { error: `Maximum ${fields.playersOnPitch} titulaires sur le terrain pour ce tournoi.` }
  }

  return {
    payload: {
      ...(fields.matchId ? { matchId: fields.matchId } : {}),
      team: fields.team,
      date: fields.date,
      stage: fields.stage.trim() || 'Poule',
      kickoffTime: fields.kickoffTime.trim(),
      opponent: fields.opponent.trim(),
      periods: fields.periods,
      minutesPerPeriod: parsedMinutes,
      goalsFor,
      goalsAgainst,
      shootout,
      playedPlayers,
      ...(fields.lineupLocked ? {} : { starters, substitutes }),
      players,
      editStats: fields.isLiveRecorded ? fields.editLiveStats : true,
    },
  }
}

/**
 * Envoi qui ne corrige que le temps de jeu d'un joueur sur un match : le reste du match est repris tel quel.
 * Après un direct, la composition est renvoyée avec, car la correction remplace l'enregistrement du direct.
 */
export function buildPlayerTimePayload(match: TournamentMatchProgress, number: number, seconds: number): TournamentMatchFormPayload {
  const current = match.players.find((player) => player.number === number) ?? { number, goals: 0, assists: 0 }
  const others = match.players.filter((player) => player.number !== number)
  const keepsRow = seconds > 0 || current.goals > 0 || current.assists > 0
  const inLineup = match.starters.includes(number) || match.substitutes.includes(number)
  const playedOthers = match.playedPlayers.filter((item) => item !== number)
  return {
    matchId: match.id,
    team: match.team,
    date: match.date,
    stage: match.stage,
    kickoffTime: match.kickoffTime,
    opponent: match.opponent,
    periods: match.periods,
    minutesPerPeriod: match.minutesPerPeriod,
    goalsFor: match.goalsFor,
    goalsAgainst: match.goalsAgainst,
    shootout: match.shootout,
    playedPlayers: keepsRow || inLineup ? [...playedOthers, number] : playedOthers,
    ...(match.mode === 'live' ? { starters: match.starters, substitutes: match.substitutes } : {}),
    players: keepsRow
      ? [...others, { number, minutes: Math.round(seconds / 60), seconds, goals: current.goals, assists: current.assists }]
      : others,
    editStats: true,
  }
}

/** Équipe proposée par défaut pour un nouveau match. */
export function defaultMatchTeam(tournament: Pick<TournamentItem, 'team'>, match: Pick<TournamentMatchProgress, 'team'> | null) {
  return match?.team ?? (tournament.team === 'E2' ? 'E2' : 'E1')
}
