'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { WifiOff } from 'lucide-react'
import type { MatchSheetEntry } from '@/lib/match-results'
import type { PublicPlayer } from '@/lib/players'
import type { TournamentLiveTarget } from '@/lib/tournaments-shared'
import { LiveMatchClockDisplay } from '@/components/live-match-clock-display'
import { LiveMatchControlButtons } from '@/components/live-match-control-buttons'
import { LiveMatchEventList } from '@/components/live-match-event-list'
import { LiveMatchFinalReview } from '@/components/live-match-final-review'
import { LiveMatchForgottenSubstitutionDialog } from '@/components/live-match-forgotten-substitution'
import { LiveMatchFormatPicker } from '@/components/live-match-format-picker'
import { LiveGoalEntrySection, LiveMobileGoalDialog } from '@/components/live-match-goal-entry'
import { LiveMatchHeader } from '@/components/live-match-header'
import { LiveMatchLineupCorrection } from '@/components/live-match-lineup-correction'
import { LiveMatchLineupPreview } from '@/components/live-match-lineup-preview'
import { LiveMatchMobileActions } from '@/components/live-match-mobile-actions'
import { LiveMatchPlayingTime } from '@/components/live-match-playing-time'
import { SubstitutionEntryForm } from '@/components/live-match-substitution-form'
import { TournamentFormatEditor } from '@/components/live-match-tournament-format'
import { useLiveMatchClock } from '@/components/use-live-match-clock'
import { useLiveMatchControls } from '@/components/use-live-match-controls'
import { useLiveMatchEventEntry } from '@/components/use-live-match-event-entry'
import { useLiveMatchSession } from '@/components/use-live-match-session'
import { getLiveClockState } from '@/lib/live-match-controls'
import { calculateLiveMatchSummary, getLiveMinute, type LiveMatchSession } from '@/lib/live-match-shared'
import { keepScreenAwake } from '@/lib/screen-wake-lock'

/** Les erreurs sont déjà affichées par les hooks : on évite seulement un rejet non géré. */
function run(action: () => Promise<unknown>) {
  return () => void action().catch(() => undefined)
}

/** Écran plein du match en direct : chronomètre, score, temps de jeu, buts, remplacements et récapitulatif. */
export function LiveMatchConsole({
  match,
  players,
  starters,
  substitutes,
  tournamentTarget = null,
  onClose,
  onFinalized,
}: {
  match: MatchSheetEntry
  players: PublicPlayer[]
  starters: number[]
  substitutes: number[]
  tournamentTarget?: TournamentLiveTarget | null
  onClose: () => void
  onFinalized: () => void
}) {
  const live = useLiveMatchSession({ match, starters, substitutes, tournamentTarget })
  const { session, now, loading, saving, error, setError, offlineNotice } = live
  const { soundEnabled, setSoundEnabled, unlockAudio } = useLiveMatchClock(session, live.setNow)
  const clock = getLiveClockState(session, now)
  const entry = useLiveMatchEventEntry({ live, players, currentMatchMinute: clock.currentMatchMinute })
  const controls = useLiveMatchControls({
    live,
    match,
    tournamentTarget,
    unlockAudio,
    onReset: entry.resetEntry,
    onFinalized,
  })
  const [mounted, setMounted] = useState(false)
  const [showReview, setShowReview] = useState(false)
  const [forgottenSubstitutionOpen, setForgottenSubstitutionOpen] = useState(false)
  const [mobileSubstitutionRequest, setMobileSubstitutionRequest] = useState(0)
  const [mobileGoalOpen, setMobileGoalOpen] = useState(false)

  // L'écran reste allumé du coup d'envoi à la fin du match, pauses comprises.
  const matchInProgress = Boolean(session && session.phase !== 'ready' && session.phase !== 'finished' && !session.completed)
  useEffect(() => {
    if (matchInProgress) return keepScreenAwake()
  }, [matchInProgress])

  useEffect(() => {
    setMounted(true)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || saving) return
      if (forgottenSubstitutionOpen) {
        setForgottenSubstitutionOpen(false)
        return
      }
      onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [forgottenSubstitutionOpen, onClose, saving])

  const summaryState = useMemo(() => {
    if (!session) return { summary: null, error: '' }
    try {
      return { summary: calculateLiveMatchSummary(session, now), error: '' }
    } catch (summaryError) {
      return {
        summary: null,
        error: summaryError instanceof Error ? summaryError.message : 'Impossible de calculer le récapitulatif du match.',
      }
    }
  }, [now, session])
  const summary = summaryState.summary

  const applyLineupCorrection = async (correctedSession: LiveMatchSession) => {
    calculateLiveMatchSummary(correctedSession, now)
    await live.persistSession(correctedSession)
  }

  if (!mounted) return null

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-match-title"
      className="fixed inset-0 z-[90] overflow-y-auto bg-[#101c41] text-white"
    >
      <LiveMatchHeader
        match={match}
        tournamentTarget={tournamentTarget}
        offlineNotice={offlineNotice}
        remoteUpdateNotice={live.remoteUpdateNotice}
        saving={saving}
        onClose={onClose}
      />

      {/* La marge du bas laisse défiler au-dessus de la fenêtre des saisies en attente. */}
      <main className={`mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-4 ${offlineNotice ? 'pb-72 sm:pb-56' : 'pb-28 sm:pb-10'}`}>
        {loading ? (
          <p role="status" className="rounded-2xl bg-white/5 p-6 text-center text-sm text-white/70">Chargement du match…</p>
        ) : !session ? (
          <p role="alert" className="rounded-2xl border border-red-300/30 bg-red-500/10 p-4 text-sm">{error || 'Le match ne peut pas être chargé.'}</p>
        ) : (
          <>
            <section className="rounded-3xl border border-white/10 bg-gradient-to-br from-[#1e3a8a] to-[#172554] p-5 text-center shadow-xl">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300">
                {clock.periodTitle}
              </p>
              {session.phase === 'ready' && tournamentTarget && (
                <TournamentFormatEditor
                  format={clock.format}
                  playersOnPitch={tournamentTarget.playersOnPitch}
                  saving={saving}
                  onChange={(format) => {
                    live.localReadyFormatRef.current = true
                    live.setSession({ ...session, format })
                  }}
                />
              )}
              {session.phase === 'ready' && !tournamentTarget && (
                <LiveMatchFormatPicker live={live} currentFormat={clock.format} />
              )}
              <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2">
                <div className="min-w-0 text-center">
                  <p className="min-h-8 text-xs font-bold leading-tight text-white/65">ESG</p>
                  <p className="text-5xl font-black tabular-nums">{summary?.goalsFor ?? 0}</p>
                </div>
                <span className="pt-8 text-2xl font-black text-white/35">–</span>
                <div className="min-w-0 text-center">
                  <p className="min-h-8 break-words text-xs font-bold leading-tight text-white/65">{match.opponent || 'Adversaire'}</p>
                  <p className="text-5xl font-black tabular-nums">{summary?.goalsAgainst ?? 0}</p>
                </div>
              </div>
              {session.phase === 'ready' && !tournamentTarget && (
                <LiveMatchLineupPreview
                  starters={session.starters}
                  substitutes={session.substitutes}
                  players={players}
                  refreshNotice={controls.lineupRefreshNotice}
                />
              )}
              <LiveMatchClockDisplay
                elapsedSeconds={clock.elapsedSeconds}
                isPeriodOvertime={clock.isPeriodOvertime}
                overtimeSeconds={clock.overtimeSeconds}
                showSoundToggle={session.phase !== 'finished'}
                soundEnabled={soundEnabled}
                onToggleSound={() => {
                  unlockAudio()
                  setSoundEnabled((enabled) => !enabled)
                }}
              />

              {summary && summary.players.length > 0 && (
                <LiveMatchPlayingTime
                  summary={summary}
                  players={players}
                  onPitch={entry.onPitch}
                  tournamentContext={live.tournamentContext}
                  maximumMatchMinute={clock.maximumMatchMinute}
                  playersOnPitch={clock.format.playersOnPitch}
                  elapsedSeconds={clock.elapsedSeconds}
                >
                  {session.phase !== 'ready' && !session.completed && (
                    <LiveMatchLineupCorrection
                      session={session}
                      players={players}
                      officialLineup={live.officialLineup}
                      saving={saving}
                      onApply={applyLineupCorrection}
                      onError={setError}
                    />
                  )}
                </LiveMatchPlayingTime>
              )}
              <LiveMatchControlButtons
                session={session}
                format={clock.format}
                saving={saving}
                isPeriodOvertime={clock.isPeriodOvertime}
                canEndCurrentPeriod={clock.canEndCurrentPeriod}
                onStart={run(controls.startOrResume)}
                onPause={run(controls.pause)}
                onEndPeriod={run(controls.endPeriod)}
                onFinish={run(controls.finishMatch)}
                onReset={run(controls.resetMatch)}
              />
              <p className="mt-3 text-[11px] text-white/55">
                {clock.format.periods === 1
                  ? `1 période de ${clock.format.minutesPerPeriod} min · sauvegarde automatique`
                  : `${clock.format.periods} périodes de ${clock.format.minutesPerPeriod} min · ${clock.maximumMatchMinute} min au total · sauvegarde automatique`}
              </p>
              {offlineNotice && (
                <div className="mt-3 flex items-center justify-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/10 px-3 py-1.5 text-[11px] font-bold text-amber-200">
                  <WifiOff className="size-3.5 shrink-0" />
                  <span>Mode hors-ligne · sauvegardé sur l’appareil (sync auto dès connexion)</span>
                </div>
              )}
            </section>

            {session.phase !== 'ready' && !session.completed && session.phase !== 'finished' && (
              <>
                <LiveGoalEntrySection
                  {...entry.goalEntryProps}
                  onAddGoal={(side) => void entry.addGoal(side).catch(() => undefined)}
                />
                <div className="hidden sm:block">
                  <SubstitutionEntryForm
                    title="Remplacement"
                    badge="Entrées libres"
                    buttonLabel="Valider le remplacement"
                    {...entry.substitutionFormProps}
                    onSave={run(entry.addSubstitution)}
                    openRequest={mobileSubstitutionRequest}
                  />
                </div>
              </>
            )}

            <LiveMatchEventList
              session={session}
              players={players}
              opponent={match.opponent || ''}
              currentMinute={getLiveMinute(session, now)}
              saving={saving}
              {...entry.eventEditing}
            />

            {session.phase === 'finished' && summary && (
              <LiveMatchFinalReview
                summary={summary}
                summaryError={summaryState.error}
                players={players}
                completed={Boolean(session.completed)}
                showReview={showReview}
                saving={saving}
                isTournament={Boolean(tournamentTarget)}
                onToggleReview={() => {
                  const nextShowReview = !showReview
                  setShowReview(nextShowReview)
                  if (!nextShowReview) setForgottenSubstitutionOpen(false)
                }}
                onOpenForgottenSubstitution={() => setForgottenSubstitutionOpen(true)}
                onFinalize={run(controls.finalize)}
                timeCorrections={session.timeCorrections ?? {}}
                onCorrectTime={(number, seconds) => void entry.correctPlayingTime(number, seconds).catch(() => undefined)}
              />
            )}
          </>
        )}

        {error && !forgottenSubstitutionOpen && <p role="alert" className="rounded-xl border border-rose-300/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-100">{error}</p>}
        {saving && <p role="status" className="text-center text-xs font-semibold text-white/60">Sauvegarde…</p>}
      </main>
      {session && session.phase !== 'ready' && !session.completed && (
        <LiveMatchMobileActions
          showActions={session.phase !== 'finished'}
          saving={saving}
          onGoalFor={() => setMobileGoalOpen(true)}
          onGoalAgainst={() => void entry.addGoal('against').catch(() => undefined)}
          onSubstitution={() => setMobileSubstitutionRequest(Date.now())}
        />
      )}
      {mobileGoalOpen && session && typeof document !== 'undefined' && (
        <LiveMobileGoalDialog
          {...entry.goalEntryProps}
          onClose={() => setMobileGoalOpen(false)}
          onSave={() => {
            void entry.addGoal('for')
              .then((added) => {
                if (added) setMobileGoalOpen(false)
              })
              .catch((saveError) => setError(saveError instanceof Error ? saveError.message : 'Impossible d’enregistrer le but.'))
          }}
        />
      )}
      {session && showReview && forgottenSubstitutionOpen && session.phase === 'finished' && !session.completed && (
        <LiveMatchForgottenSubstitutionDialog saving={saving} onClose={() => setForgottenSubstitutionOpen(false)}>
          <SubstitutionEntryForm
            buttonLabel="Ajouter ce changement"
            {...entry.substitutionFormProps}
            onSave={() => {
              void entry.addSubstitution().then((added) => {
                if (added) setForgottenSubstitutionOpen(false)
              }).catch(() => undefined)
            }}
          />
          {error && <p role="alert" className="mt-3 rounded-xl border border-rose-300/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-100">{error}</p>}
        </LiveMatchForgottenSubstitutionDialog>
      )}
    </div>,
    document.body,
  )
}
