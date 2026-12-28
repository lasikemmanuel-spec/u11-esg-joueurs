'use client'

import { LoaderCircle, Save, X } from 'lucide-react'
import { TournamentDialogOverlay, useCloseOnEscape } from '@/components/tournament-dialog-parts'
import { TournamentMatchPlayerStats } from '@/components/tournament-match-player-stats'
import { TournamentMatchScore } from '@/components/tournament-match-score'
import { useTournamentMatchForm, type TournamentMatchForm } from '@/components/use-tournament-match-form'
import type { PublicPlayer } from '@/lib/players'
import {
  displayShortDate,
  type TournamentItem,
  type TournamentMatchFormPayload,
} from '@/lib/tournament-display'
import { TOURNAMENT_STAGE_PRESETS, type TournamentMatchProgress } from '@/lib/tournaments-shared'

function StagePicker({ form }: { form: TournamentMatchForm }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-black">Phase du tournoi</p>
      <div className="flex flex-wrap gap-1.5">
        {TOURNAMENT_STAGE_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => form.setStage(preset)}
            className={`min-h-8 rounded-full border px-3 text-xs font-bold transition ${
              form.stage === preset
                ? 'border-[#172554] bg-[#172554] text-amber-300 dark:border-amber-300 dark:bg-amber-300 dark:text-[#172554]'
                : 'border-border bg-background text-muted-foreground hover:bg-muted'
            }`}
          >
            {preset}
          </button>
        ))}
      </div>
      <input
        type="text"
        maxLength={60}
        value={form.stage}
        onChange={(event) => form.setStage(event.target.value)}
        placeholder="Ou saisis une phase personnalisée (ex. Poule B)"
        className="mt-2 h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
      />
    </div>
  )
}

function DayAndDuration({ form, tournament }: { form: TournamentMatchForm; tournament: TournamentItem }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <p className="mb-1 text-xs font-bold">Jour du match</p>
        {form.days.length > 1 && form.days.length <= 4 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {form.days.map((day, index) => (
              <button
                key={day}
                type="button"
                onClick={() => form.setDate(day)}
                className={`min-h-8 rounded-lg border px-2.5 text-xs font-bold ${
                  form.date === day
                    ? 'border-sky-600 bg-sky-600 text-white'
                    : 'border-border bg-background hover:bg-muted'
                }`}
              >
                Jour {index + 1} · {displayShortDate(day)}
              </button>
            ))}
          </div>
        )}
        <input
          required
          type="date"
          min={tournament.startDate}
          max={tournament.endDate}
          value={form.date}
          onChange={(event) => form.setDate(event.target.value)}
          className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
        />
      </div>

      <div className="rounded-xl border border-border bg-muted/30 p-3">
        <p className="text-xs font-black">Durée de ce match</p>
        <p className="text-[11px] text-muted-foreground">Peut différer d’un match à l’autre</p>
        <div className="mt-2 flex items-center gap-2">
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-background p-1 border border-border">
            {([1, 2, 3] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => form.setPeriods(p)}
                className={`min-h-8 rounded-md px-2 text-xs font-black ${
                  form.periods === p ? 'bg-[#172554] text-amber-300' : 'text-muted-foreground hover:bg-muted'
                }`}
              >
                {p}P
              </button>
            ))}
          </div>
          <span className="text-xs font-bold text-muted-foreground">×</span>
          <label className="flex items-center gap-1.5 text-xs font-bold">
            <input
              required
              type="number"
              min={1}
              max={60}
              value={form.minutesPerPeriod}
              onChange={(event) => form.setMinutesPerPeriod(event.target.value)}
              className="h-10 w-16 rounded-lg border border-border bg-background px-2 text-center font-mono text-sm font-black"
            />
            <span>min</span>
          </label>
        </div>
      </div>
    </div>
  )
}

/** Ajout d'un match au tournoi, ou modification et saisie du résultat d'un match existant. */
export function TournamentMatchFormDialog({
  tournament,
  match,
  defaultDate,
  players,
  previousLineup,
  saving,
  onClose,
  onSave,
}: {
  tournament: TournamentItem
  match: TournamentMatchProgress | null
  defaultDate?: string
  players: PublicPlayer[]
  previousLineup: { starters: number[]; substitutes: number[] } | null
  saving: boolean
  onClose: () => void
  onSave: (payload: TournamentMatchFormPayload) => Promise<void>
}) {
  const form = useTournamentMatchForm({ tournament, match, defaultDate, players, previousLineup, onSave })
  useCloseOnEscape(onClose, saving)

  return (
    <TournamentDialogOverlay labelledBy="tournament-match-dialog-title" saving={saving} onClose={onClose}>
      <section className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-3 sm:px-5">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-amber-600 dark:text-amber-300">
              {tournament.name}
            </p>
            <h3 id="tournament-match-dialog-title" className="text-lg font-black">
              {match ? `Match ${match.matchNumber} · Modifier / Saisir le résultat` : 'Ajouter un match au tournoi'}
            </h3>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Fermer"
            className="grid size-10 shrink-0 place-items-center rounded-full border border-border bg-background hover:bg-muted disabled:opacity-50"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </header>

        <form onSubmit={(event) => void form.handleSubmit(event)} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          <StagePicker form={form} />

          <div className="grid gap-3 sm:grid-cols-2">
            {tournament.team === 'both' && (
              <label className="grid gap-1 text-xs font-bold">
                Équipe
                <select value={form.team} onChange={(event) => form.setTeam(event.target.value as 'E1' | 'E2')} className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-semibold">
                  <option value="E1">Équipe 1</option>
                  <option value="E2">Équipe 2</option>
                </select>
              </label>
            )}
            <label className="grid gap-1 text-xs font-bold">
              Adversaire
              <input
                required
                maxLength={100}
                value={form.opponent}
                onChange={(event) => form.setOpponent(event.target.value)}
                placeholder="Ex. Cysoing, Orchies…"
                className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-normal"
              />
            </label>
            <label className="grid gap-1 text-xs font-bold">
              Heure (optionnel)
              <input
                type="time"
                value={form.kickoffTime}
                onChange={(event) => form.setKickoffTime(event.target.value)}
                className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-normal"
              />
            </label>
          </div>

          <DayAndDuration form={form} tournament={tournament} />

          <div className="rounded-2xl border border-border bg-muted/25 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex min-h-8 cursor-pointer items-center gap-2 text-xs font-black">
                <input
                  type="checkbox"
                  checked={form.hasResult}
                  onChange={(event) => form.setHasResult(event.target.checked)}
                  className="size-4 accent-[#1e3a8a]"
                />
                Renseigner le résultat (buts & passes)
              </label>
              {form.hasResult && (
                <span className="text-[11px] font-bold text-muted-foreground">
                  {form.periods * (Number(form.minutesPerPeriod) || 0)} min prévues
                </span>
              )}
            </div>

            {form.hasResult && (
              <div className="mt-3 space-y-4">
                <TournamentMatchScore form={form} />

                {form.isLiveRecorded && (
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs font-semibold text-sky-900 dark:text-sky-200">
                    <input
                      type="checkbox"
                      checked={form.editLiveStats}
                      onChange={(event) => form.setEditLiveStats(event.target.checked)}
                      className="size-4 accent-[#1e3a8a]"
                    />
                    Ce match vient du mode Direct (minutes et composition enregistrées). Coche ici seulement si tu veux remplacer manuellement la composition, le temps de jeu, les buts et les passes.
                  </label>
                )}
              </div>
            )}
          </div>

          {form.hasResult && (!form.isLiveRecorded || form.editLiveStats) && (
            <TournamentMatchPlayerStats
              form={form}
              hasConvokedPlayers={tournament.convokedPlayers.length > 0}
              showStats={form.hasResult}
            />
          )}

          {form.formError && (
            <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-bold text-destructive">
              {form.formError}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-10 rounded-xl border border-border px-4 text-xs font-bold hover:bg-muted disabled:opacity-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-amber-300 px-4 text-sm font-black text-[#172554] hover:bg-amber-200 disabled:opacity-50"
            >
              {saving ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Save aria-hidden="true" className="size-4" />}
              {match ? 'Enregistrer le match' : 'Ajouter le match'}
            </button>
          </div>
        </form>
      </section>
    </TournamentDialogOverlay>
  )
}
