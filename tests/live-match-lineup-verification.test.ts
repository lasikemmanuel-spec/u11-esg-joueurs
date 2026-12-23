import { describe, expect, it, vi } from 'vitest'
import { verifyLiveMatchLineup } from '@/lib/live-match-lineup-verification'
import { createLiveMatchSession } from '@/lib/live-match-shared'
import type { TournamentLiveContext, TournamentLiveTarget } from '@/lib/tournaments-shared'

const match = { date: '2026-12-20', team: 'E1' as const, slotColumn: 2 }
const session = createLiveMatchSession({
  ...match,
  starters: [1, 2, 3, 4, 5],
  substitutes: [6],
  format: { periods: 2, minutesPerPeriod: 25 },
})
const context: TournamentLiveContext = {
  id: 't-1',
  name: 'Tournoi de Noël',
  surface: 'indoor',
  playersOnPitch: 5,
  periods: 1,
  minutesPerPeriod: 12,
  matchNumber: 1,
  previousPlayerTotals: [],
}
const target: TournamentLiveTarget = {
  tournamentId: 't-1',
  matchId: 'm-1',
  tournamentName: 'Tournoi de Noël',
  stage: 'Poule',
  location: 'Genech',
  surface: 'indoor',
  playersOnPitch: 5,
  periods: 1,
  minutesPerPeriod: 12,
  matchNumber: 1,
  date: '2026-12-20',
  team: 'E1',
  opponent: 'Cysoing',
  kickoffTime: '14:00',
  starters: [],
  substitutes: [],
}

function respond(body: object, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch
}

describe('match du calendrier', () => {
  it('lit la feuille officielle du match', async () => {
    const fetcher = respond({ officialLineup: { starters: [1, 2, 3, 4, 5, 6, 7, 8], substitutes: [9] }, tournamentContext: null })

    const result = await verifyLiveMatchLineup({ session, match, tournamentTarget: null, keepLocalFormat: false, fetcher })

    expect(fetcher).toHaveBeenCalledWith('/api/educators/live-match?date=2026-12-20&team=E1&slotColumn=2', { cache: 'no-store' })
    expect(result).toEqual({
      tournamentContext: null,
      lineup: { starters: [1, 2, 3, 4, 5, 6, 7, 8], substitutes: [9] },
      format: { periods: 2, minutesPerPeriod: 25 },
    })
  })

  it('exige une feuille avec titulaires et remplaçants', async () => {
    const result = await verifyLiveMatchLineup({ session, match, tournamentTarget: null, keepLocalFormat: false, fetcher: respond({}) })

    expect(result).toEqual({ error: 'Enregistre d’abord les titulaires et remplaçants sur la feuille officielle.' })
  })

  it('applique le format du tournoi quand le match en fait partie', async () => {
    const fetcher = respond({ officialLineup: { starters: [1, 2, 3, 4, 5], substitutes: [6, 7] }, tournamentContext: context })

    expect(await verifyLiveMatchLineup({ session, match, tournamentTarget: null, keepLocalFormat: false, fetcher })).toMatchObject({
      tournamentContext: context,
      format: { periods: 1, minutesPerPeriod: 12, playersOnPitch: 5 },
    })
  })

  it.each([
    ['un nombre de titulaires différent du tournoi', { starters: [1, 2, 3, 4], substitutes: [] }, 'se joue à 5 sur le terrain'],
    ['trop de remplaçants en salle', { starters: [1, 2, 3, 4, 5], substitutes: [6, 7, 8, 9] }, '3 remplaçants maximum'],
  ])('refuse %s, en gardant le contexte du tournoi', async (_label, officialLineup, error) => {
    const result = await verifyLiveMatchLineup({
      session, match, tournamentTarget: null, keepLocalFormat: false, fetcher: respond({ officialLineup, tournamentContext: context }),
    })

    expect(result).toMatchObject({ tournamentContext: context })
    expect('error' in result && result.error).toContain(error)
  })

  it('relaie le refus du serveur sans toucher au contexte du tournoi', async () => {
    const result = await verifyLiveMatchLineup({
      session, match, tournamentTarget: null, keepLocalFormat: false, fetcher: respond({ error: 'Session expirée.' }, 401),
    })

    expect(result).toEqual({ error: 'Session expirée.' })
  })

  it('signale une panne réseau', async () => {
    const fetcher = vi.fn(async () => { throw new Error('Failed to fetch') }) as unknown as typeof fetch

    expect(await verifyLiveMatchLineup({ session, match, tournamentTarget: null, keepLocalFormat: false, fetcher })).toEqual({
      error: 'Failed to fetch',
    })
  })
})

describe('match de tournoi', () => {
  it('reprend la composition du tournoi et son format', async () => {
    const fetcher = respond({ officialLineup: { starters: [1, 2, 3], substitutes: [4] }, tournamentContext: context })

    const result = await verifyLiveMatchLineup({ session, match, tournamentTarget: target, keepLocalFormat: false, fetcher })

    expect(fetcher).toHaveBeenCalledWith('/api/educators/tournaments/live?tournamentId=t-1&matchId=m-1', { cache: 'no-store' })
    expect(result).toEqual({
      tournamentContext: context,
      lineup: { starters: [1, 2, 3], substitutes: [4] },
      format: { periods: 1, minutesPerPeriod: 12, playersOnPitch: 5 },
    })
  })

  it('garde la composition du direct quand le tournoi n’en a pas, et le format choisi juste avant', async () => {
    const result = await verifyLiveMatchLineup({
      session, match, tournamentTarget: target, keepLocalFormat: true, fetcher: respond({ tournamentContext: context }),
    })

    expect(result).toMatchObject({
      lineup: { starters: [1, 2, 3, 4, 5], substitutes: [6] },
      format: { periods: 2, minutesPerPeriod: 25 },
    })
  })

  it('refuse plus de titulaires que le tournoi n’en autorise', async () => {
    const fetcher = respond({ officialLineup: { starters: [1, 2, 3, 4, 5, 6], substitutes: [] }, tournamentContext: context })

    expect(await verifyLiveMatchLineup({ session, match, tournamentTarget: target, keepLocalFormat: false, fetcher })).toEqual({
      tournamentContext: context,
      error: 'Ce tournoi autorise 5 titulaires maximum sur le terrain.',
    })
  })

  it('exige au moins un titulaire', async () => {
    const empty = { ...session, starters: [], substitutes: [] }

    expect(await verifyLiveMatchLineup({
      session: empty, match, tournamentTarget: target, keepLocalFormat: false, fetcher: respond({ tournamentContext: null }),
    })).toEqual({ tournamentContext: null, error: 'Sélectionne au moins 1 titulaire avant de démarrer le direct.' })
  })
})
