import { getMatchResults } from '@/lib/match-results'
import { actionError, getRosterNumbers, syncTournamentFirstKickoff, type TournamentActionResult } from '@/lib/tournament-actions'
import { isFirstTournamentMatch } from '@/lib/tournament-agenda'
import { entryMatchKey } from '@/lib/tournament-dashboard'
import {
  applyTournamentMatchUpdate,
  isMatchReference,
  normalizeDate,
  parseMatchFields,
  parseMatchResult,
  parseMatchUpdate,
  stringField,
  type RequestBody,
} from '@/lib/tournament-request'
import {
  addTournamentMatch,
  addTournamentMatches,
  deleteTournamentMatch,
  getTournaments,
  updateTournamentMatch,
} from '@/lib/tournaments-store'
import { tournamentMatchKey } from '@/lib/tournaments-shared'

/** Si ce match est le premier du tournoi, son heure devient celle du tournoi dans l'Agenda. */
async function syncKickoffIfFirstMatch(tournamentId: string, matchId: string, kickoffTime: string) {
  const tournament = (await getTournaments({ cacheForSeconds: 0 })).find((item) => item.id === tournamentId)
  if (tournament && isFirstTournamentMatch(tournament, matchId)) {
    await syncTournamentFirstKickoff(tournament, kickoffTime)
  }
}

export async function addMatchToTournament(body: RequestBody): Promise<TournamentActionResult> {
  const tournamentId = stringField(body, 'tournamentId')
  const requestedTeam = body.team === 'E1' || body.team === 'E2' ? body.team : null
  const fields = parseMatchFields(body, 'Poule')
  if (!tournamentId || !fields) return actionError('Vérifie l’adversaire, la date, la phase et la durée du match.')

  const tournament = (await getTournaments()).find((item) => item.id === tournamentId)
  if (!tournament) return actionError('Tournoi introuvable. Actualise la page.', 404)
  const team = requestedTeam ?? (tournament.team === 'both' ? null : tournament.team)
  if (!team || (tournament.team !== 'both' && team !== tournament.team)) {
    return actionError('Choisis l’équipe du match.')
  }
  if (fields.date < tournament.startDate || fields.date > tournament.endDate) {
    return actionError('La date du match doit être comprise dans les dates du tournoi.')
  }

  const created = await addTournamentMatch({ tournamentId, team, ...fields, stage: fields.stage || 'Poule' })
  await syncKickoffIfFirstMatch(tournamentId, created.id, created.kickoffTime)
  return { body: { ok: true, match: created }, status: 201 }
}

export async function updateTournamentMatchFromRequest(body: RequestBody): Promise<TournamentActionResult> {
  const tournamentId = stringField(body, 'tournamentId')
  const matchId = stringField(body, 'matchId')
  if (!tournamentId || !matchId) return actionError('Vérifie les informations du match.')
  const result = parseMatchResult(body)
  const guests = (await getTournaments())?.find((item) => item.id === tournamentId)?.guests
  const update = parseMatchUpdate(body, result, await getRosterNumbers(guests))

  const updated = await updateTournamentMatch(tournamentId, matchId, (current, tournament) =>
    applyTournamentMatchUpdate(current, tournament, update),
  )
  await syncKickoffIfFirstMatch(tournamentId, matchId, updated.kickoffTime)
  return { body: { ok: true, match: updated } }
}

export async function deleteTournamentMatchFromRequest(body: RequestBody): Promise<TournamentActionResult> {
  const tournamentId = stringField(body, 'tournamentId')
  const matchId = stringField(body, 'matchId')
  if (!tournamentId || !matchId) return actionError('Match invalide.')
  const deleted = await deleteTournamentMatch(tournamentId, matchId)
  if (!deleted) return actionError('Match introuvable. Actualise la page.', 404)
  return { body: { ok: true } }
}

/** Rattache au tournoi des matchs existants du calendrier. */
export async function linkCalendarMatches(body: RequestBody): Promise<TournamentActionResult> {
  const tournamentId = stringField(body, 'tournamentId')
  if (!tournamentId || !Array.isArray(body.matches) || !body.matches.every(isMatchReference)) {
    return actionError('Sélection de matchs invalide.')
  }
  const tournament = (await getTournaments()).find((item) => item.id === tournamentId)
  if (!tournament) return actionError('Tournoi introuvable. Actualise la page.', 404)
  const { entries } = await getMatchResults()
  const references = body.matches.map((value) => ({
    ...value,
    date: normalizeDate(value.date),
  })) as Array<{ date: string; team: 'E1' | 'E2'; slotColumn: number }>
  if (references.some((item) =>
    (tournament.team !== 'both' && item.team !== tournament.team) || item.date < tournament.startDate || item.date > tournament.endDate,
  )) {
    return actionError('Les matchs doivent appartenir à la même équipe et aux dates du tournoi.')
  }
  const availableKeys = new Set(entries.filter((entry) => entry.resultLabel !== 'Annulé').map(entryMatchKey))
  if (references.some((item) => !availableKeys.has(tournamentMatchKey(item)))) {
    return actionError('Un match sélectionné n’existe plus dans le calendrier. Actualise la page.', 409)
  }
  const addedMatches = await addTournamentMatches(tournamentId, references)
  return { body: { ok: true, matches: addedMatches } }
}
