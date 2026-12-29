'use client'

import { useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { CallupPlayerDialog } from '@/components/callup-player-dialog'
import { DashboardHeader } from '@/components/dashboard-header'
import { DashboardLiveMatches } from '@/components/dashboard-live-matches'
import { DashboardLogin } from '@/components/dashboard-login'
import { DashboardMatchesTab } from '@/components/dashboard-matches-tab'
import { DashboardMobileNav, DashboardSideNav } from '@/components/dashboard-navigation'
import { DashboardPlanningTab } from '@/components/dashboard-planning-tab'
import { DashboardStatsTab, type StatsSection } from '@/components/dashboard-stats-tab'
import { EducatorProfilePhotoDialog } from '@/components/educator-profile-photo-dialog'
import { useActiveLiveMatches } from '@/components/use-active-live-matches'
import { canManage, useEducatorSession } from '@/components/use-educator-session'
import { useMatchCalendarFocus } from '@/components/use-match-calendar-focus'
import type { CohesionDay } from '@/lib/cohesion'
import type { Convocation } from '@/lib/convocations'
import { buildDashboardTabs, type TabKey } from '@/lib/dashboard-navigation'
import type { TeamMatchResults } from '@/lib/match-results'
import type { MatchDayPlayer, PublicPlayer } from '@/lib/players'
import type { PlayerStats as PlayerStat } from '@/lib/stats'
import type { PlanningEvent } from '@/lib/team-planning-shared'
import type { TrainingAttendanceSession } from '@/lib/training-attendance'

type WhatsAppPrefill = { templateId: string; date: string; requestId: number }

const PositionBreakdown = dynamic(() => import('@/components/position-breakdown').then((module) => module.PositionBreakdown), {
  loading: () => <p role="status" className="p-4 text-sm text-muted-foreground">Chargement de l’effectif…</p>,
})
const EducatorRoster = dynamic(() => import('@/components/educator-roster').then((module) => module.EducatorRoster), {
  loading: () => <p role="status" className="p-4 text-sm text-muted-foreground">Chargement de l’espace éducateurs…</p>,
})
const WhatsAppMessageCenter = dynamic(() => import('@/components/whatsapp-message-center').then((module) => module.WhatsAppMessageCenter), {
  loading: () => <p role="status" className="p-4 text-sm text-muted-foreground">Chargement des messages WhatsApp…</p>,
})
const TournamentManager = dynamic(() => import('@/components/tournament-manager').then((module) => module.TournamentManager), {
  loading: () => <p role="status" className="p-4 text-sm text-muted-foreground">Chargement des tournois…</p>,
})

const MAIN_CLASS = 'relative z-20 mx-auto flex max-w-7xl flex-col gap-4 px-4 pt-6 pb-[calc(8rem+env(safe-area-inset-bottom))] md:gap-6 md:px-6 md:pt-8 md:pb-[calc(8rem+env(safe-area-inset-bottom))] xl:pb-8'

/** Écran principal : bandeau, connexion, navigation entre onglets et directs en cours. */
export function DashboardTabs({
  players,
  teamTrainingRate,
  rosterPlayers,
  matchDayPlayers,
  convocations,
  matchesPlayed,
  convocationDates,
  matchResults,
  tournamentEvents,
  trainingAttendance,
  trainingAttendanceError,
  cohesionDays,
  cohesionEvents,
  matchDataErrors,
  dataLoadErrors,
  updatedAt,
  children,
}: {
  players: PlayerStat[]
  teamTrainingRate: number | null
  rosterPlayers: PublicPlayer[]
  matchDayPlayers: MatchDayPlayer[]
  convocations: Convocation[]
  matchesPlayed: number
  convocationDates: string[]
  matchResults: TeamMatchResults
  tournamentEvents: PlanningEvent[]
  trainingAttendance: TrainingAttendanceSession[]
  trainingAttendanceError: boolean
  cohesionDays: CohesionDay[]
  cohesionEvents: PlanningEvent[]
  matchDataErrors: string[]
  dataLoadErrors: string[]
  updatedAt: string | null
  children: ReactNode
}) {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<TabKey>('matches')
  /** Tournoi choisi dans les rendez-vous : l'onglet Tournois n'affiche alors que lui. */
  const [focusedTournamentId, setFocusedTournamentId] = useState<string | null>(null)
  if (focusedTournamentId && activeTab !== 'tournaments') setFocusedTournamentId(null)
  const [statsSection, setStatsSection] = useState<StatsSection>('team')
  const [whatsAppPrefill, setWhatsAppPrefill] = useState<WhatsAppPrefill | null>(null)
  const [statsPlayerNumber, setStatsPlayerNumber] = useState<number | null>(null)
  const [returnToMatchesAfterLogin, setReturnToMatchesAfterLogin] = useState(false)
  const [profilePhotoOpen, setProfilePhotoOpen] = useState(false)
  const [profilePhotoRevision, setProfilePhotoRevision] = useState(0)

  const session = useEducatorSession({
    // Un lecteur n'a pas accès aux onglets de gestion : il revient aux fiches joueurs.
    onLoggedIn: (identity) => {
      if (identity.role === 'reader' && (activeTab === 'educator' || activeTab === 'tournaments')) setActiveTab('roster')
    },
  })
  const { educatorAccess, educatorIdentity, applicationSession } = session
  const isManager = canManage(educatorIdentity)
  const live = useActiveLiveMatches(educatorAccess === 'authenticated')
  const matchCalendar = useMatchCalendarFocus(activeTab === 'matches' && applicationSession === 'authenticated')
  const tabs = buildDashboardTabs(isManager)

  const header = (
    <DashboardHeader
      educatorIdentity={educatorIdentity}
      applicationSession={applicationSession}
      updatedAt={updatedAt}
      photoRevision={profilePhotoRevision}
      logoutPending={session.logout.pending}
      logoutError={session.logout.error}
      onOpenProfilePhoto={() => setProfilePhotoOpen(true)}
      onLogout={() => void session.logout.submit()}
    />
  )

  if (applicationSession !== 'authenticated') {
    return (
      <>
        {header}
        <main className={MAIN_CLASS}>
          <DashboardLogin applicationSession={applicationSession} login={session.login} />
        </main>
      </>
    )
  }

  return (
    <>
      {header}
      <main className={MAIN_CLASS}>
        <section className={`overflow-hidden rounded-2xl border-border bg-card xl:grid xl:grid-cols-[220px_minmax(0,1fr)] xl:border xl:shadow-sm ${activeTab === 'planning' ? 'max-xl:bg-transparent' : 'border shadow-sm'}`}>
          <DashboardSideNav tabs={tabs} activeTab={activeTab} onSelect={setActiveTab} />

          <div className={`min-w-0 ${activeTab === 'planning' ? 'xl:p-5' : 'p-3 sm:p-4 md:p-5'}`}>
            {dataLoadErrors.length > 0 && (
              <div role="status" className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-foreground">
                <p className="font-bold">Certaines données n’ont pas pu être chargées.</p>
                <p className="mt-1 text-muted-foreground">
                  Indisponibles : {dataLoadErrors.join(', ')}. Les panneaux concernés peuvent être incomplets ; actualise la page pour réessayer.
                </p>
              </div>
            )}
            {activeTab === 'stats' && (
              <DashboardStatsTab
                section={statsSection}
                onSectionChange={setStatsSection}
                players={players}
                teamTrainingRate={teamTrainingRate}
                rosterPlayers={rosterPlayers}
                convocations={convocations}
                matchResults={matchResults}
                trainingAttendance={trainingAttendance}
                cohesionDays={cohesionDays}
                cohesionEvents={cohesionEvents}
                matchDataErrors={matchDataErrors}
                onOpenPlayer={setStatsPlayerNumber}
              />
            )}
            {activeTab === 'stats' && (
              // La fiche s'ouvre par-dessus les statistiques : à la fermeture, on est resté au même endroit.
              <CallupPlayerDialog
                player={rosterPlayers.find((player) => player.number === statsPlayerNumber) ?? null}
                playerStats={players}
                trainingAttendance={trainingAttendance}
                convocations={convocations}
                matchEntries={matchResults.entries}
                matchesPlayed={matchesPlayed}
                onClose={() => setStatsPlayerNumber(null)}
              />
            )}
            {activeTab === 'matches' && (
              <DashboardMatchesTab
                calendar={matchCalendar}
                matchResults={matchResults}
                tournamentEvents={tournamentEvents}
                convocations={convocations}
                convocationDates={convocationDates}
                rosterPlayers={rosterPlayers}
                matchDayPlayers={matchDayPlayers}
                players={players}
                matchesPlayed={matchesPlayed}
                trainingAttendance={trainingAttendance}
                trainingAttendanceError={trainingAttendanceError}
                canManageMatches={educatorAccess === 'authenticated'}
                onOpenTournaments={(tournamentId) => {
                  setFocusedTournamentId(tournamentId)
                  setActiveTab('tournaments')
                }}
                onConnect={() => {
                  setReturnToMatchesAfterLogin(true)
                  setActiveTab('educator')
                }}
              />
            )}
            {activeTab === 'planning' && (
              <DashboardPlanningTab
                canManage={isManager}
                canTakeAttendance={educatorAccess === 'authenticated' && educatorIdentity !== null}
                matchResults={matchResults}
                tournamentEvents={tournamentEvents}
                rosterPlayers={rosterPlayers}
                trainingAttendance={trainingAttendance}
                trainingAttendanceError={trainingAttendanceError}
                onPrepareCancellation={(date) => {
                  setWhatsAppPrefill({ templateId: 'tpl-annulation', date, requestId: Date.now() })
                  setActiveTab('whatsapp')
                }}
              />
            )}
            {activeTab === 'tournaments' && isManager && (
              <TournamentManager
                focusedTournamentId={focusedTournamentId}
                onShowAll={() => setFocusedTournamentId(null)}
                players={rosterPlayers}
                convocations={convocations}
                liveRefreshToken={live.tournamentRefreshToken}
                onOpenMatches={() => setActiveTab('matches')}
                onLaunchLive={live.openTournament}
              />
            )}
            {activeTab === 'whatsapp' && educatorIdentity && (
              <WhatsAppMessageCenter prefill={whatsAppPrefill} />
            )}
            {activeTab === 'roster' && (
              <PositionBreakdown
                players={rosterPlayers}
                stats={players}
                convocations={convocations}
                matchesPlayed={matchesPlayed}
                matchResults={matchResults}
                trainingAttendance={trainingAttendance}
                canManageChallenges={isManager}
              />
            )}
            {activeTab === 'educator' && (
              <div className="flex flex-col gap-4">
                <EducatorRoster
                  initialEducator={educatorIdentity}
                  photoRevision={profilePhotoRevision}
                  onSessionStatusChange={session.handleEducatorAccessChange}
                  onEducatorChange={session.handleEducatorChange}
                  onLoginSuccess={educatorAccess === 'authenticated' ? undefined : () => {
                    if (!returnToMatchesAfterLogin) return
                    setReturnToMatchesAfterLogin(false)
                    setActiveTab('matches')
                  }}
                />
              </div>
            )}
          </div>
        </section>

        <DashboardMobileNav tabs={tabs} activeTab={activeTab} onSelect={setActiveTab} />

        <DashboardLiveMatches
          live={live}
          players={rosterPlayers}
          showError={educatorAccess === 'authenticated'}
          onSheetMatchFinalized={() => router.refresh()}
        />

        {profilePhotoOpen && educatorIdentity && (
          <EducatorProfilePhotoDialog
            username={educatorIdentity.username}
            revision={profilePhotoRevision}
            onPhotoChange={() => setProfilePhotoRevision((revision) => revision + 1)}
            onClose={() => setProfilePhotoOpen(false)}
          />
        )}
        {children}
      </main>
    </>
  )
}
