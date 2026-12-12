import { NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { getEducatorSession, hasEducatorAccess, isSameOriginRequest } from '@/lib/educator-auth'
import { getMatchLineups } from '@/lib/match-lineups'
import { getMatchResults } from '@/lib/match-results'
import { calculateLiveMatchSummary } from '@/lib/live-match-shared'
import { getSavedLiveMatches } from '@/lib/live-match-store'
import {
  addTournamentMatches,
  createTournament,
  getTournaments,
} from '@/lib/tournaments-store'
import {
  getTournamentPlayersOnPitch,
  isTournamentSurface,
  tournamentMatchKey,
  type Tournament,
  type TournamentMatch,
} from '@/lib/tournaments-shared'

export const runtime = 'nodejs'

function jsonResponse(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store, private', Vary: 'Cookie' },
  })
}

async function authorize(request: Request) {
  try {
    const educator = await getEducatorSession(request)
    if (!educator) return { response: jsonResponse({ error: 'Connexion éducateur requise.' }, 401) }
    if (!hasEducatorAccess(educator)) return { response: jsonResponse({ error: 'Accès réservé aux éducateurs.' }, 403) }
    return { response: null }
  } catch (error) {
    console.error('Erreur de vérification de session pour les tournois:', error)
    const rateLimited = error instanceof Error && error.message.includes('(429)')
    return {
      response: jsonResponse({
        error: rateLimited
          ? 'Google Sheets est temporairement saturé. Réessaie dans quelques instants.'
          : 'La connexion éducateur n’est pas disponible.',
      }, rateLimited ? 429 : 503),
    }
  }
}

function normalizeDate(value: string) {
  const iso = value.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  const french = value.trim().match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/)
  if (french) return `${french[3]}-${french[2].padStart(2, '0')}-${french[1].padStart(2, '0')}`
  return ''
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isMatchReference(value: unknown): value is Omit<TournamentMatch, 'tournamentId' | 'matchNumber'> {
  if (!isRecord(value)) return false
  return typeof value.date === 'string' && Boolean(normalizeDate(value.date)) &&
    (value.team === 'E1' || value.team === 'E2') &&
    typeof value.slotColumn === 'number' && Number.isSafeInteger(value.slotColumn) &&
    value.slotColumn >= 2 && (value.slotColumn - 2) % 4 === 0
}

async function getDashboard() {
  const [tournaments, results, sessions] = await Promise.all([
    getTournaments(),
    getMatchResults(),
    getSavedLiveMatches({ cacheForSeconds: 0 }),
  ])
  const lineups = await getMatchLineups(results.entries, { cacheForSeconds: 0 })
  const entryByKey = new Map(results.entries.map((entry) => [
    tournamentMatchKey({ date: normalizeDate(entry.date), team: entry.team, slotColumn: entry.slotColumn }),
    entry,
  ]))
  const lineupByKey = new Map(lineups.map((lineup) => [tournamentMatchKey(lineup), lineup]))
  const sessionByKey = new Map(sessions.map((session) => [tournamentMatchKey(session), session]))
  const linkedKeys = new Set(tournaments.flatMap((tournament) => tournament.matches.map(tournamentMatchKey)))
  const availableMatches = results.entries
    .filter((entry) => entry.date && entry.resultLabel !== 'Annulé' && !linkedKeys.has(tournamentMatchKey({
      date: normalizeDate(entry.date), team: entry.team, slotColumn: entry.slotColumn,
    })))
    .map((entry) => ({
      date: normalizeDate(entry.date),
      team: entry.team,
      slotColumn: entry.slotColumn,
      opponent: entry.opponent,
      competition: entry.competition,
      kickoffTime: entry.kickoffTime,
    }))

  const tournamentViews = tournaments.map((tournament) => {
    const playerTotals = new Map<number, { minutes: number; targetMinutes: number; goals: number; assists: number }>()
    const matches = tournament.matches.flatMap((match) => {
      const key = tournamentMatchKey(match)
      const entry = entryByKey.get(key)
      if (!entry) return []
      const lineup = lineupByKey.get(key)
      const session = sessionByKey.get(key)
      const summary = session ? calculateLiveMatchSummary(session) : null
      const eligiblePlayers = session
        ? [...session.starters, ...session.substitutes]
        : [...(lineup?.starters ?? []), ...(lineup?.substitutes ?? [])]
      const elapsedSeconds = summary?.elapsedSeconds ?? 0
      const targetPerPlayer = eligiblePlayers.length > 0
        ? (elapsedSeconds / 60 * tournament.playersOnPitch) / eligiblePlayers.length
        : 0
      for (const number of eligiblePlayers) {
        const total = playerTotals.get(number) ?? { minutes: 0, targetMinutes: 0, goals: 0, assists: 0 }
        total.targetMinutes += targetPerPlayer
        playerTotals.set(number, total)
      }
      for (const player of summary?.players ?? []) {
        const total = playerTotals.get(player.number) ?? { minutes: 0, targetMinutes: 0, goals: 0, assists: 0 }
        total.minutes += player.minutes
        total.goals += player.goals
        total.assists += player.assists
        playerTotals.set(player.number, total)
      }
      return [{
        ...match,
        opponent: entry.opponent,
        resultLabel: entry.resultLabel,
        goalsFor: entry.goalsFor,
        goalsAgainst: entry.goalsAgainst,
        starters: session?.starters ?? lineup?.starters ?? [],
        substitutes: session?.substitutes ?? lineup?.substitutes ?? [],
        elapsedSeconds,
        players: summary?.players ?? [],
      }]
    })
    return {
      ...tournament,
      matches,
      playerTotals: [...playerTotals.entries()]
        .map(([number, total]) => ({ number, ...total }))
        .sort((a, b) => b.minutes - a.minutes || a.number - b.number),
    }
  })

  return { tournaments: tournamentViews, availableMatches }
}

export async function GET(request: Request) {
  const denied = await authorize(request)
  if (denied.response) return denied.response
  try {
    return jsonResponse(await getDashboard())
  } catch (error) {
    console.error('Erreur de lecture des tournois:', error)
    const rateLimited = error instanceof Error && error.message.includes('(429)')
    return jsonResponse({
      error: rateLimited
        ? 'Google Sheets est temporairement saturé. Réessaie dans quelques instants.'
        : error instanceof Error ? error.message : 'Impossible de charger les tournois.',
    }, rateLimited ? 429 : 500)
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return jsonResponse({ error: 'Requête non autorisée.' }, 403)
  const denied = await authorize(request)
  if (denied.response) return denied.response
  if (Number(request.headers.get('content-length') ?? 0) > 24_000) {
    return jsonResponse({ error: 'Les données du tournoi sont trop volumineuses.' }, 413)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ error: 'Requête invalide.' }, 400)
  }
  if (!isRecord(body)) return jsonResponse({ error: 'Requête invalide.' }, 400)

  try {
    if (body.action === 'create') {
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      const surface = body.surface
      const team = body.team
      const startDate = typeof body.startDate === 'string' ? body.startDate : ''
      const endDate = typeof body.endDate === 'string' ? body.endDate : ''
      const periods = body.periods
      const minutesPerPeriod = body.minutesPerPeriod
      if (
        !name || name.length > 100 || !isTournamentSurface(surface) ||
        (team !== 'E1' && team !== 'E2') || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate ||
        (periods !== 2 && periods !== 3) || typeof minutesPerPeriod !== 'number' ||
        !Number.isSafeInteger(minutesPerPeriod) || minutesPerPeriod < 1 || minutesPerPeriod > 60
      ) return jsonResponse({ error: 'Vérifie le nom, les dates, l’équipe et le format du tournoi.' }, 400)
      const tournament: Tournament = {
        id: crypto.randomUUID(),
        name,
        surface,
        team,
        startDate,
        endDate,
        periods,
        minutesPerPeriod,
        playersOnPitch: getTournamentPlayersOnPitch(surface),
        createdAt: new Date().toISOString(),
      }
      await createTournament(tournament)
      revalidateTag('google-sheet', { expire: 0 })
      return jsonResponse({ ok: true, tournament }, 201)
    }

    if (body.action === 'addMatches') {
      const tournamentId = typeof body.tournamentId === 'string' ? body.tournamentId : ''
      if (!tournamentId || !Array.isArray(body.matches) || !body.matches.every(isMatchReference)) {
        return jsonResponse({ error: 'Sélection de matchs invalide.' }, 400)
      }
      const tournaments = await getTournaments()
      const tournament = tournaments.find((item) => item.id === tournamentId)
      if (!tournament) return jsonResponse({ error: 'Tournoi introuvable. Actualise la page.' }, 404)
      const { entries } = await getMatchResults()
      const references = body.matches.map((value) => ({
        ...value,
        date: normalizeDate(value.date),
      })) as Array<{ date: string; team: 'E1' | 'E2'; slotColumn: number }>
      if (references.some((item) => item.team !== tournament.team || item.date < tournament.startDate || item.date > tournament.endDate)) {
        return jsonResponse({ error: 'Les matchs doivent appartenir à la même équipe et aux dates du tournoi.' }, 400)
      }
      const availableKeys = new Set(entries
        .filter((entry) => entry.resultLabel !== 'Annulé')
        .map((entry) => tournamentMatchKey({ date: normalizeDate(entry.date), team: entry.team, slotColumn: entry.slotColumn })))
      if (references.some((item) => !availableKeys.has(tournamentMatchKey(item)))) {
        return jsonResponse({ error: 'Un match sélectionné n’existe plus dans le calendrier. Actualise la page.' }, 409)
      }
      const addedMatches = await addTournamentMatches(tournamentId, references)
      revalidateTag('google-sheet', { expire: 0 })
      return jsonResponse({ ok: true, matches: addedMatches })
    }
    return jsonResponse({ error: 'Action de tournoi inconnue.' }, 400)
  } catch (error) {
    console.error('Erreur d’enregistrement du tournoi:', error)
    const rateLimited = error instanceof Error && error.message.includes('(429)')
    return jsonResponse({
      error: rateLimited
        ? 'Google Sheets est temporairement saturé. Réessaie dans quelques instants.'
        : error instanceof Error ? error.message : 'Impossible d’enregistrer le tournoi.',
    }, rateLimited ? 429 : 500)
  }
}
