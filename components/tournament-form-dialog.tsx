'use client'

import { LoaderCircle, Plus } from 'lucide-react'
import { TournamentDialogOverlay } from '@/components/tournament-dialog-parts'
import type { TournamentForm } from '@/components/use-tournament-form'
import type { PublicPlayer } from '@/lib/players'
import { addDays } from '@/lib/tournament-display'

const TEXT_INPUT = 'h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm font-normal'
const SELECT_INPUT = 'h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm font-semibold'
const TIME_INPUT = 'h-10 rounded-lg border border-border bg-background px-3 text-sm font-normal'

function TournamentDatesFields({ form }: { form: TournamentForm }) {
  const dayButton = (selected: boolean) =>
    `rounded px-1.5 py-0.5 text-[10px] font-black ${selected ? 'bg-[#172554] text-amber-300' : 'bg-muted text-muted-foreground'}`
  return (
    <>
      <div className="grid min-w-0 gap-1 text-xs font-bold">
        <span>Date de début</span>
        <input
          required
          type="date"
          value={form.startDate}
          onChange={(event) => form.changeStartDate(event.target.value)}
          className={TEXT_INPUT}
        />
      </div>
      <div className="grid min-w-0 gap-1 text-xs font-bold">
        <div className="flex items-center justify-between">
          <span>Date de fin</span>
          <span className="flex gap-1">
            <button type="button" onClick={() => form.setEndDate(form.startDate)} className={dayButton(form.endDate === form.startDate)}>
              1 jour
            </button>
            <button type="button" onClick={() => form.setEndDate(addDays(form.startDate, 1))} className={dayButton(form.endDate === addDays(form.startDate, 1))}>
              2 jours
            </button>
          </span>
        </div>
        <input
          required
          type="date"
          min={form.startDate}
          value={form.endDate}
          onChange={(event) => form.setEndDate(event.target.value)}
          className={TEXT_INPUT}
        />
      </div>
    </>
  )
}

/** Sélection des joueurs à la création du tournoi, avec import depuis le calendrier des matchs. */
function TournamentPlayersFieldset({
  form,
  players,
  canImportConvocations,
}: {
  form: TournamentForm
  players: PublicPlayer[]
  canImportConvocations: boolean
}) {
  return (
    <fieldset className="mt-4 rounded-xl border border-border p-3">
      <legend className="px-1 text-xs font-black">
        Joueurs convoqués pour ce tournoi ({form.convokedPlayers.length})
      </legend>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {canImportConvocations && (
            <button
              type="button"
              onClick={form.importConvocationsForDate}
              className="rounded-lg border border-sky-600/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-500/20 dark:text-sky-200"
            >
              Importer convoqués du calendrier
            </button>
          )}
          {form.convokedPlayers.length > 0 && (
            <button
              type="button"
              onClick={() => form.setConvokedPlayers([])}
              className="text-[11px] font-bold text-muted-foreground underline hover:text-foreground"
            >
              Tout décocher
            </button>
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4">
        {players.map((player) => {
          const selected = form.convokedPlayers.includes(player.number)
          return (
            <button
              key={player.number}
              type="button"
              aria-pressed={selected}
              onClick={() => form.toggleConvokedPlayer(player.number)}
              className={`flex min-h-9 items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs font-bold transition ${
                selected
                  ? 'border-[#172554] bg-[#172554] text-amber-300 dark:border-amber-300 dark:bg-amber-300 dark:text-[#172554]'
                  : 'border-border bg-background text-foreground hover:bg-muted'
              }`}
            >
              <span className="truncate">{player.firstName} {player.lastName[0]}.</span>
              <span className="text-[10px] opacity-70">{player.position || ''}</span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

function AgendaFieldset({ form }: { form: TournamentForm }) {
  return (
    <fieldset className="mt-4 rounded-xl border border-border p-3">
      <legend className="px-1 text-xs font-black">Agenda</legend>
      <label className="flex min-h-9 items-center gap-2 text-xs font-semibold">
        <input
          type="checkbox"
          checked={form.addToAgenda}
          onChange={(event) => form.setAddToAgenda(event.target.checked)}
          className="size-4 accent-[#1e3a8a]"
        />
        Ajouter aussi le tournoi à l’onglet Agenda
      </label>
      {form.addToAgenda && (
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="grid gap-1 text-xs font-bold">
            Rendez-vous
            <input type="time" required value={form.meetingTime} onChange={(event) => form.setMeetingTime(event.target.value)} className={TIME_INPUT} />
          </label>
          <label className="grid gap-1 text-xs font-bold">
            Début
            <input type="time" required value={form.startTime} onChange={(event) => form.setStartTime(event.target.value)} className={TIME_INPUT} />
          </label>
          <label className="grid gap-1 text-xs font-bold">
            Fin
            <input type="time" required value={form.endTime} onChange={(event) => form.setEndTime(event.target.value)} className={TIME_INPUT} />
          </label>
        </div>
      )}
    </fieldset>
  )
}

function ScheduleFieldset({ form }: { form: TournamentForm }) {
  return (
    <fieldset className="mt-4 rounded-xl border border-border p-3">
      <legend className="px-1 text-xs font-black">Horaires</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-xs font-bold">
          Heure de rendez-vous
          <input type="time" value={form.meetingTime} onChange={(event) => form.setMeetingTime(event.target.value)} className={TIME_INPUT} />
        </label>
        {form.firstMatchId ? (
          <label className="grid gap-1 text-xs font-bold">
            Heure du 1er match
            <input type="time" value={form.firstMatchTime} onChange={(event) => form.setFirstMatchTime(event.target.value)} className={TIME_INPUT} />
          </label>
        ) : <p className="self-center text-xs text-muted-foreground">Ajoute un match pour renseigner son heure.</p>}
      </div>
    </fieldset>
  )
}

/** Création ou modification d'un tournoi. */
export function TournamentFormDialog({
  form,
  error,
  saving,
  players,
  canImportConvocations,
}: {
  form: TournamentForm
  error: string
  saving: boolean
  players: PublicPlayer[]
  canImportConvocations: boolean
}) {
  return (
    <TournamentDialogOverlay labelledBy="tournament-form-title" saving={saving} onClose={form.close}>
      <form onSubmit={(event) => void form.submit(event)} className="max-h-[92dvh] w-full max-w-4xl min-w-0 overflow-y-auto rounded-3xl border border-border bg-card p-4 shadow-2xl sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="tournament-form-title" className="text-base font-black">
            {form.isEditing ? 'Modifier le tournoi' : 'Créer un tournoi'}
          </h3>
          <button
            type="button"
            onClick={form.close}
            className="text-xs font-bold text-muted-foreground underline hover:text-foreground"
          >
            Annuler
          </button>
        </div>
        {error && <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm font-semibold text-destructive">{error}</p>}

        <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
          <label className="grid min-w-0 gap-1 text-xs font-bold sm:col-span-2">
            Nom du tournoi
            <input
              required
              maxLength={100}
              value={form.name}
              onChange={(event) => form.setName(event.target.value)}
              placeholder="Ex. Tournoi de Genech"
              className={TEXT_INPUT}
            />
          </label>
          <label className="grid min-w-0 gap-1 text-xs font-bold sm:col-span-2">
            Adresse <span className="font-normal text-muted-foreground">(facultative)</span>
            <input
              maxLength={140}
              value={form.address}
              onChange={(event) => form.setAddress(event.target.value)}
              placeholder="N° et rue, complexe sportif…"
              className={TEXT_INPUT}
            />
          </label>
          <label className="grid min-w-0 gap-1 text-xs font-bold sm:col-span-2">
            Ville
            <input
              required
              maxLength={80}
              value={form.city}
              onChange={(event) => form.setCity(event.target.value)}
              placeholder="Ex. Genech"
              className={TEXT_INPUT}
            />
          </label>

          <label className="grid gap-1 text-xs font-bold">
            Nombre d’équipes dans le tournoi
            <select
              value={form.team === 'both' ? '2' : '1'}
              onChange={(event) => {
                if (event.target.value === '2') form.setTeam('both')
                else form.setTeam((current) => current === 'E2' ? 'E2' : 'E1')
              }}
              className={SELECT_INPUT}
            >
              <option value="1">1 équipe</option>
              <option value="2">2 équipes</option>
            </select>
          </label>
          {form.team === 'both' && (
            <p className="flex min-h-10 items-center rounded-lg border border-sky-500/25 bg-sky-500/10 px-3 text-sm font-bold text-sky-900 dark:text-sky-100">
              Équipes : Équipe 1 + Équipe 2
            </p>
          )}
          <label className="grid gap-1 text-xs font-bold">
            Terrain
            <select
              value={form.surface}
              onChange={(event) => form.changeSurface(event.target.value as 'indoor' | 'outdoor')}
              className={SELECT_INPUT}
            >
              <option value="indoor">Salle · 5 sur le terrain</option>
              <option value="outdoor">Extérieur · 8 sur le terrain</option>
            </select>
          </label>

          <TournamentDatesFields form={form} />

          <label className="grid min-w-0 gap-1 text-xs font-bold">
            Durée par défaut · Périodes
            <select
              value={form.periods}
              onChange={(event) => form.setPeriods(Number(event.target.value) as 1 | 2 | 3)}
              className={SELECT_INPUT}
            >
              <option value={1}>1 période (ex. 1 × 10 min)</option>
              <option value={2}>2 périodes</option>
              <option value={3}>3 périodes</option>
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-xs font-bold">
            Minutes par période (défaut)
            <input
              required
              type="number"
              min={1}
              max={60}
              value={form.minutesPerPeriod}
              onChange={(event) => form.setMinutesPerPeriod(event.target.value)}
              className={TEXT_INPUT}
            />
          </label>
          <label className="grid min-w-0 gap-1 text-xs font-bold sm:col-span-2">
            Classement final (optionnel)
            <input
              maxLength={80}
              value={form.finalRanking}
              onChange={(event) => form.setFinalRanking(event.target.value)}
              placeholder="Ex. Vainqueur, Finaliste, 3e / 16…"
              className={TEXT_INPUT}
            />
          </label>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">Durée modifiable pour chaque match.</p>

        {form.isEditing ? (
          <ScheduleFieldset form={form} />
        ) : (
          <>
            <TournamentPlayersFieldset form={form} players={players} canImportConvocations={canImportConvocations} />
            <AgendaFieldset form={form} />
          </>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-amber-300 px-4 text-sm font-black text-[#172554] hover:bg-amber-200 disabled:opacity-50"
          >
            {saving ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Plus aria-hidden="true" className="size-4" />}
            {form.isEditing ? 'Enregistrer les modifications' : 'Créer le tournoi'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={form.close}
            className="min-h-10 rounded-lg border border-border px-4 text-xs font-bold hover:bg-muted disabled:opacity-50"
          >
            Annuler
          </button>
        </div>
      </form>
    </TournamentDialogOverlay>
  )
}
