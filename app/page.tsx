import { DashboardTabs } from '@/components/dashboard-tabs'
import { ClubCrest } from '@/components/club-crest'
import { DataQualityPanel } from '@/components/data-quality-panel'
import { ScrollToTopButton } from '@/components/scroll-to-top-button'
import Link from 'next/link'
import { headers } from 'next/headers'
import { getEducatorSession } from '@/lib/educator-auth'
import { withSheetReadBatching } from '@/lib/google-sheets'
import { getRoster, withPlayerDisplayNames, type MatchDayPlayer, type PublicPlayer, type Roster } from '@/lib/players'
import { getStats, type StatsData } from '@/lib/stats'
import { withMatchSheetMinutes } from '@/lib/playing-time'
import { getConvocations, type ConvocationsData } from '@/lib/convocations'
import { getMatchResults, type TeamMatchResults } from '@/lib/match-results'
import { getCohesionDays, type CohesionDay } from '@/lib/cohesion'
import { getTournamentsMissingFromAgenda } from '@/lib/tournament-agenda'
import { getTournaments } from '@/lib/tournaments-store'
import { getTrainingAttendance, type TrainingAttendanceSession } from '@/lib/training-attendance'
import { calculateTrainingAttendanceRate, getTrainingAttendanceCounts } from '@/lib/training-attendance-metrics'
import { getTeamPlanningEvents } from '@/lib/team-planning'
import type { PlanningEvent } from '@/lib/team-planning-shared'

export const dynamic = 'force-dynamic'

const fallbackRoster: Roster = {
  club: 'ES Genech',
  title: 'Liste des joueurs',
  players: [],
  fetchedAt: '',
}

const fallbackStats: StatsData = {
  players: [],
  teamTrainingRate: null,
}

const fallbackConvocations: ConvocationsData = {
  players: [],
  matchesPlayed: 0,
  matchDates: [],
}

const fallbackMatchResults: TeamMatchResults = {
  E1: [],
  E2: [],
  matchTypes: {
    E1: [],
    E2: [],
  },
  entries: [],
}

const fallbackCohesionDays: CohesionDay[] = []
const fallbackTrainingAttendance: TrainingAttendanceSession[] = []

export default async function Page() {
  let educator: Awaited<ReturnType<typeof getEducatorSession>> = null
  try {
    educator = await getEducatorSession(
      new Request('https://localhost', { headers: await headers() }),
    )
  } catch (error) {
    console.error('Impossible de vérifier la session éducateur:', error)
  }
  // Les onglets lus ensemble partent en un seul appel Google Sheets (values:batchGet).
  const [rosterResult, statsResult, convocationsResult, matchResultsResult, cohesionResult, trainingAttendanceResult, planningEventsResult, savedTournaments] = await withSheetReadBatching(() => Promise.all([
    educator ? getRoster().then((data) => ({ data, error: false })).catch((error) => {
      console.error('Impossible de charger l’effectif:', error)
      return { data: fallbackRoster, error: true }
    }) : { data: fallbackRoster, error: false },
    educator ? getStats().then((data) => ({ data, error: false })).catch((error) => {
      console.error('Impossible de charger les statistiques joueurs:', error)
      return { data: fallbackStats, error: true }
    }) : { data: fallbackStats, error: false },
    educator ? getConvocations().then((data) => ({ data, error: false })).catch((error) => {
      console.error('Impossible de charger les convocations:', error)
      return { data: fallbackConvocations, error: true }
    }) : { data: fallbackConvocations, error: false },
    educator ? getMatchResults().then((data) => ({ data, error: false })).catch((error) => {
      console.error('Impossible de charger les résultats des matchs:', error)
      return { data: fallbackMatchResults, error: true }
    }) : { data: fallbackMatchResults, error: false },
    educator ? getCohesionDays().then((data) => ({ data, error: false })).catch((error) => {
      console.error('Impossible de charger les journées de cohésion:', error)
      return { data: fallbackCohesionDays, error: true }
    }) : { data: fallbackCohesionDays, error: false },
    educator ? getTrainingAttendance().then((data) => ({ data, error: false })).catch((error) => {
      console.error('Impossible de charger les présences aux entraînements:', error)
      return { data: fallbackTrainingAttendance, error: true }
    }) : { data: fallbackTrainingAttendance, error: false },
    educator ? getTeamPlanningEvents({ cacheForSeconds: 30 }).then((events) => ({
      data: events.filter((event) => event.type === 'tournament' || event.type === 'cohesion'),
      error: false,
    })).catch((error) => {
      console.error('Impossible de charger les tournois et journées de cohésion planifiés:', error)
      return { data: [] as PlanningEvent[], error: true }
    }) : { data: [] as PlanningEvent[], error: false },
    educator ? getTournaments({ cacheForSeconds: 15 }).catch((error) => {
      console.error('Impossible de charger les tournois:', error)
      return []
    }) : [],
  ]))
  const roster = rosterResult.data
  const agendaTournamentEvents = planningEventsResult.data.filter((event) => event.type === 'tournament')
  const tournamentEvents = [
    ...agendaTournamentEvents,
    ...getTournamentsMissingFromAgenda(savedTournaments, agendaTournamentEvents),
  ]
  const cohesionEvents = planningEventsResult.data.filter((event) => event.type === 'cohesion')
  const trainingAttendance = trainingAttendanceResult.data
  const hasTrainingCancellation = trainingAttendance.some((session) => session.cancellation)
  const rawStats = hasTrainingCancellation
    ? (() => {
      let presents = 0
      let countedSessions = 0
      const players = statsResult.data.players.map((player) => {
        const counts = getTrainingAttendanceCounts(trainingAttendance, player.number)
        presents += counts.presents
        countedSessions += counts.countedSessions
        return {
          ...player,
          trainingRate: calculateTrainingAttendanceRate(counts.presents, counts.countedSessions),
        }
      })
      return {
        players,
        teamTrainingRate: calculateTrainingAttendanceRate(presents, countedSessions),
      }
    })()
    : statsResult.data
  const convocations = convocationsResult.data
  const matchResults = matchResultsResult.data
  const publicPlayers: PublicPlayer[] = withPlayerDisplayNames(roster.players).map(
    ({ number, lastName, firstName, position, transferStatus }) => ({
      number,
      lastName,
      firstName,
      position,
      transferStatus,
    }),
  )
  // Les statistiques du classeur portent le nom complet : on affiche le même nom que l'effectif.
  const displayNameByNumber = new Map(publicPlayers.map((player) => [player.number, player.firstName]))
  const stats = {
    ...rawStats,
    players: withMatchSheetMinutes(rawStats.players, matchResults.entries).map((player) => ({
      ...player,
      name: displayNameByNumber.get(player.number) ?? player.name,
    })),
  }
  const matchDayPlayers: MatchDayPlayer[] = educator
    ? roster.players.map(({ number, position }) => ({
      number,
      position,
      licenseNumber: null,
    }))
    : []
  const matchDataErrors = [
    ...(convocationsResult.error ? ['convocations'] : []),
    ...(matchResultsResult.error ? ['scores'] : []),
    ...(cohesionResult.error ? ['cohesion'] : []),
  ]
  const dataLoadErrors = [
    ...(rosterResult.error ? ['effectif'] : []),
    ...(statsResult.error ? ['statistiques'] : []),
    ...(convocationsResult.error ? ['convocations'] : []),
    ...(matchResultsResult.error ? ['résultats des matchs'] : []),
    ...(cohesionResult.error ? ['journées de cohésion'] : []),
    ...(trainingAttendanceResult.error ? ['présences aux entraînements'] : []),
  ]
  const dataQuality = {
    noPosition: roster.players.filter((player) => !player.position).length,
    noTransfer: roster.players.filter((player) => !player.transferStatus).length,
  }

  const updatedAt = rosterResult.error || !roster.fetchedAt
    ? null
    : new Intl.DateTimeFormat('fr-FR', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Europe/Paris',
    }).format(new Date(roster.fetchedAt))

  return (
    <div className="relative isolate min-h-dvh bg-muted/40">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center">
        <ClubCrest className="size-[min(72vw,28rem)] opacity-[0.32]" />
      </div>

      <DashboardTabs
        players={stats.players}
        teamTrainingRate={stats.teamTrainingRate}
        rosterPlayers={publicPlayers}
        matchDayPlayers={matchDayPlayers}
        convocations={convocations.players}
        matchesPlayed={convocations.matchesPlayed}
        convocationDates={convocations.matchDates}
        matchResults={matchResults}
        tournamentEvents={tournamentEvents}
        trainingAttendance={trainingAttendance}
        trainingAttendanceError={trainingAttendanceResult.error}
        cohesionDays={cohesionResult.data}
        cohesionEvents={cohesionEvents}
        matchDataErrors={matchDataErrors}
        dataLoadErrors={dataLoadErrors}
        updatedAt={updatedAt}
      >
        {educator && <DataQualityPanel {...dataQuality} />}
      </DashboardTabs>
      <ScrollToTopButton />
      {/* Sur mobile, la marge du bas garde le lien au-dessus de la barre de navigation fixe. */}
      {educator && (
        <footer className="relative z-10 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-2 text-center xl:pb-6">
          <Link
            href="/confidentialite"
            className="text-xs text-muted-foreground/60 underline underline-offset-2 hover:text-muted-foreground"
          >
            🔒 Politique de confidentialité &amp; RGPD
          </Link>
        </footer>
      )}
    </div>
  )
}
