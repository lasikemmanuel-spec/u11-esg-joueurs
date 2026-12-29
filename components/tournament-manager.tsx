'use client'

import { requiredSquad, withGuests } from '@/lib/tournaments-shared'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronUp, LoaderCircle, Plus, RefreshCw, Trophy } from 'lucide-react'
import { TournamentCard } from '@/components/tournament-card'
import { buildPlayerTimePayload } from '@/lib/tournament-match-form'
import { TournamentConvocationDialog } from '@/components/tournament-convocation-dialog'
import { TournamentFormDialog } from '@/components/tournament-form-dialog'
import { TournamentLineupDialog } from '@/components/tournament-lineup-dialog'
import { TournamentMatchFormDialog } from '@/components/tournament-match-form-dialog'
import { useTournamentForm } from '@/components/use-tournament-form'
import { useTournaments } from '@/components/use-tournaments'
import type { Convocation } from '@/lib/convocations'
import type { PublicPlayer } from '@/lib/players'
import {
  buildLiveTarget,
  comparePlayersByName,
  findPreviousLineup,
  getAttachableCalendarMatches,
  isLineupReady,
  rosterName,
  sortTournamentsForDisplay,
  teamLabel,
  todayKey,
  type TournamentItem,
} from '@/lib/tournament-display'
import type { TournamentLiveTarget, TournamentMatchProgress } from '@/lib/tournaments-shared'

type Props = {
  /** Tournoi (ou événement du planning) à afficher seul. */
  focusedTournamentId?: string | null
  onShowAll?: () => void
  players: PublicPlayer[]
  convocations?: Convocation[]
  liveRefreshToken?: number
  onOpenMatches: () => void
  onLaunchLive: (target: TournamentLiveTarget) => void
}

type MatchDialogState = { tournament: TournamentItem; match: TournamentMatchProgress | null; date?: string }
type LineupDialogState = { tournament: TournamentItem; match: TournamentMatchProgress }

export function TournamentManager({
  focusedTournamentId = null,
  onShowAll,
  players,
  convocations = [],
  liveRefreshToken = 0,
  onOpenMatches,
  onLaunchLive,
}: Props) {
  const [matchDialog, setMatchDialog] = useState<MatchDialogState | null>(null)
  const [lineupDialog, setLineupDialog] = useState<LineupDialogState | null>(null)
  const [convocationTournament, setConvocationTournament] = useState<TournamentItem | null>(null)
  const [selectedCalendarKeys, setSelectedCalendarKeys] = useState<Record<string, string[]>>({})
  const [openTournamentId, setOpenTournamentId] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  // Le formulaire de création s'ouvre tout seul quand il n'y a encore aucun tournoi.
  const tournaments = useTournaments({ refreshToken: liveRefreshToken, onLoadedEmpty: () => setFormOpen(true) })
  const { data, loading, saving, error } = tournaments
  const form = useTournamentForm({
    formOpen,
    setFormOpen,
    tournaments: data?.tournaments ?? [],
    convocations,
    setSaving: tournaments.setSaving,
    setError: tournaments.setError,
    reload: tournaments.load,
    // Le tournoi créé s'ouvre directement sur sa première étape : les convocations.
    onCreated: (tournamentId) => {
      onShowAll?.()
      setOpenTournamentId(tournamentId)
    },
  })

  // Le jour d'un tournoi, son écran s'ouvre directement (une seule fois : on peut ensuite le fermer).
  const autoOpened = useRef(false)
  useEffect(() => {
    if (!data || autoOpened.current) return
    autoOpened.current = true
    const focused = data.tournaments.find((tournament) =>
      tournament.id === focusedTournamentId || tournament.agendaEventId === focusedTournamentId)
    if (focused) {
      setOpenTournamentId(focused.id)
      return
    }
    const today = todayKey()
    const current = data.tournaments.find((tournament) => tournament.startDate <= today && tournament.endDate >= today)
    if (current) setOpenTournamentId(current.id)
  }, [data, focusedTournamentId])

  // Sans correspondance (tournoi pas encore créé depuis le planning), toute la liste reste affichée.
  const focusedTournaments = data?.tournaments.filter((tournament) =>
    tournament.id === focusedTournamentId || tournament.agendaEventId === focusedTournamentId) ?? []
  const shownTournaments = focusedTournaments.length ? focusedTournaments : data?.tournaments ?? []

  const sortedPlayers = useMemo(() => [...players].sort(comparePlayersByName), [players])
  const playerMap = useMemo(
    () => new Map(withGuests(players, data?.tournaments.flatMap((item) => item.guests ?? [])).map((p) => [p.number, p])),
    [data, players],
  )
  const playerName = useCallback((number: number) => rosterName(playerMap.get(number), number), [playerMap])

  const removeTournament = (tournament: TournamentItem) => {
    const matchWarning = tournament.matches.length
      ? ` Ses ${tournament.matches.length} match(s) enregistré(s) dans ce tournoi seront aussi supprimés.`
      : ''
    if (!window.confirm(`Supprimer « ${tournament.name} » pour ${teamLabel(tournament.team)} ?${matchWarning}`)) return
    void tournaments.removeTournament(tournament.id, () => {
      if (form.editingTournamentId === tournament.id) form.close()
    })
  }

  const removeMatch = (tournament: TournamentItem, match: TournamentMatchProgress) => {
    if (!window.confirm(`Supprimer le match ${match.matchNumber} (${match.stage || 'Match'} vs ${match.opponent || 'adversaire'}) ?`)) {
      return
    }
    void tournaments.removeMatch(tournament.id, match.id)
  }

  /** Le direct s'ouvre si la compo est prête ou s'il a déjà commencé ; sinon on passe d'abord par la compo. */
  const openLive = (tournament: TournamentItem, match: TournamentMatchProgress) => {
    if (match.isLiveInProgress || match.isLiveAwaitingValidation || isLineupReady(match, requiredSquad(tournament))) {
      onLaunchLive(buildLiveTarget(tournament, match))
      return
    }
    setLineupDialog({ tournament, match })
  }

  const saveLineup = async (
    tournament: TournamentItem,
    match: TournamentMatchProgress,
    starters: number[],
    substitutes: number[],
  ) => {
    await tournaments.saveLineup(tournament, match.id, starters, substitutes)
    setLineupDialog(null)
    await tournaments.load()
  }

  const saveLineupAndLaunch = async (
    tournament: TournamentItem,
    match: TournamentMatchProgress,
    starters: number[],
    substitutes: number[],
  ) => {
    await tournaments.saveLineup(tournament, match.id, starters, substitutes)
    setLineupDialog(null)
    onLaunchLive(buildLiveTarget(tournament, match, starters, substitutes))
  }

  return (
    <section className="space-y-5" aria-labelledby="tournaments-title">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d4af37]/40 bg-gradient-to-r from-[#172554] to-[#1e3a8a] p-4 text-white shadow-sm sm:p-5">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-amber-300/15 text-amber-300">
            <Trophy aria-hidden="true" />
          </span>
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">ES Genech · U11</p>
            <h2 id="tournaments-title" className="text-xl font-black">Tournois</h2>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={form.toggleCreate}
            disabled={saving}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-amber-300 px-3 text-xs font-black text-[#172554] hover:bg-amber-200 disabled:opacity-50"
          >
            {form.formOpen && !form.isEditing ? <ChevronUp aria-hidden="true" className="size-4" /> : <Plus aria-hidden="true" className="size-4" />}
            {form.formOpen && !form.isEditing ? 'Fermer le formulaire' : 'Nouveau tournoi'}
          </button>
          <button
            type="button"
            onClick={() => void tournaments.load()}
            disabled={loading || saving}
            className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-bold hover:bg-white/15 disabled:opacity-50"
          >
            {loading ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <RefreshCw aria-hidden="true" className="size-4" />}
            Actualiser
          </button>
        </div>
      </header>

      {error && (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm font-semibold text-destructive">
          {error}
        </p>
      )}

      {form.formOpen && (
        <TournamentFormDialog
          form={form}
          error={error}
          saving={saving}
          players={sortedPlayers}
          canImportConvocations={convocations.length > 0}
        />
      )}

      {loading && !data ? (
        <p role="status" className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Chargement des tournois…
        </p>
      ) : data?.tournaments.length ? (
        <div className="space-y-4">
          {focusedTournaments.length > 0 && (
            <button type="button" onClick={onShowAll} className="text-sm font-bold text-primary underline underline-offset-4">
              Voir tous les tournois
            </button>
          )}
          {sortTournamentsForDisplay(shownTournaments).map((tournament, index) => {
            const isOpen = openTournamentId === tournament.id
            return (
              <TournamentCard
                key={tournament.id}
                tournament={tournament}
                index={index}
                isOpen={isOpen}
                saving={saving}
                attachableMatches={getAttachableCalendarMatches(tournament, data.availableMatches)}
                selectedCalendarKeys={selectedCalendarKeys[tournament.id] ?? []}
                playerName={playerName}
                onToggle={() => setOpenTournamentId(isOpen ? null : tournament.id)}
                onEdit={() => form.startEdit(tournament)}
                onRemove={() => removeTournament(tournament)}
                onToggleFinished={() => void tournaments.setFinished(tournament.id, !tournament.finished)}
                onEditConvocations={() => setConvocationTournament(tournament)}
                onAddMatch={(date) => setMatchDialog({ tournament, match: null, date })}
                onEditLineup={(match) => setLineupDialog({ tournament, match })}
                onEditMatch={(match) => setMatchDialog({ tournament, match })}
                onOpenLive={(match) => openLive(tournament, match)}
                onLaunchWithLineup={(match, starters, substitutes) => saveLineupAndLaunch(tournament, match, starters, substitutes)}
                onRemoveMatch={(match) => removeMatch(tournament, match)}
                onSaveTime={(match, number, seconds) => tournaments.saveMatch(tournament.id, buildPlayerTimePayload(match, number, seconds), () => {})}
                onCalendarSelectionChange={(keys) => setSelectedCalendarKeys((current) => ({ ...current, [tournament.id]: keys }))}
                onAttachCalendarMatches={() => void tournaments.attachCalendarMatches(
                  tournament.id,
                  selectedCalendarKeys[tournament.id] ?? [],
                  () => setSelectedCalendarKeys((current) => ({ ...current, [tournament.id]: [] })),
                )}
                onOpenMatches={onOpenMatches}
              />
            )
          })}
        </div>
      ) : !loading ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center">
          <Trophy aria-hidden="true" className="mx-auto size-8 text-amber-500" />
          <p className="mt-2 text-sm font-black">Aucun tournoi enregistré</p>
          <p className="mt-1 text-xs text-muted-foreground">Crée le tournoi, convoque les joueurs, puis ajoute les matchs.</p>
        </div>
      ) : null}

      {matchDialog && (
        <TournamentMatchFormDialog
          tournament={matchDialog.tournament}
          match={matchDialog.match}
          defaultDate={matchDialog.date}
          players={withGuests(players, matchDialog.tournament.guests)}
          previousLineup={findPreviousLineup(matchDialog.tournament.matches, matchDialog.match?.id ?? null)}
          saving={saving}
          onClose={() => setMatchDialog(null)}
          onSave={(payload) => tournaments.saveMatch(matchDialog.tournament.id, payload, () => setMatchDialog(null))}
        />
      )}

      {convocationTournament && (
        <TournamentConvocationDialog
          tournament={convocationTournament}
          players={players}
          saving={saving}
          onClose={() => setConvocationTournament(null)}
          onSave={(numbers, guests) => tournaments.saveConvocations(convocationTournament.id, numbers, guests, () => setConvocationTournament(null))}
        />
      )}

      {lineupDialog && (
        <TournamentLineupDialog
          tournament={lineupDialog.tournament}
          match={lineupDialog.match}
          players={withGuests(players, lineupDialog.tournament.guests)}
          previousLineup={findPreviousLineup(
            lineupDialog.tournament.matches.filter((item) => item.team === lineupDialog.match.team),
            lineupDialog.match.id,
          )}
          saving={saving}
          onClose={() => setLineupDialog(null)}
          onSave={(starters, substitutes) => saveLineup(lineupDialog.tournament, lineupDialog.match, starters, substitutes)}
          onLaunch={(starters, substitutes) => saveLineupAndLaunch(lineupDialog.tournament, lineupDialog.match, starters, substitutes)}
        />
      )}
    </section>
  )
}
