'use client'

import { ChevronDown, ChevronUp, Save } from 'lucide-react'
import { PlanningDialogCloseButton, PlanningDialogHeader } from '@/components/team-planning-parts'
import { EVENT_FORM_INPUT_CLASS } from '@/components/team-planning-styles'
import type { PlanningEventForm } from '@/components/use-planning-event-form'
import { addDays, formatWeekday, getEventEndDate } from '@/lib/team-planning-display'
import { MAX_WEEKLY_RECURRENCE_EVENTS, type PlanningEventFields } from '@/lib/team-planning-shared'

export function PlanningEventFormDialog({
  form,
  onSelectMatch,
}: {
  form: PlanningEventForm
  /** Un nouveau match se saisit dans la feuille de match, pas dans l'agenda. */
  onSelectMatch: (date: string, team: 'E1' | 'E2') => void
}) {
  const {
    draft,
    editingEvent,
    editingSeries,
    formMinimized,
    repeatUntil,
    repeatWeekly,
    saveError,
    saving,
    updateDraft,
  } = form
  const title = editingSeries ? 'Modifier toute la série' : editingEvent ? 'Modifier l’événement' : 'Nouvel événement'

  return (
    <div
      className={[
        'fixed inset-0 z-[100] flex justify-center bg-[#08132f]/65 backdrop-blur-sm transition-all duration-300',
        formMinimized ? 'pointer-events-none items-end' : 'items-end p-0 sm:items-center sm:p-4',
      ].join(' ')}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving && !formMinimized) form.close()
      }}
    >
      {formMinimized && (
        <button
          type="button"
          onClick={() => form.setFormMinimized(false)}
          className="pointer-events-auto mb-24 mr-4 ml-auto inline-flex items-center gap-2 rounded-2xl border-2 border-[#d4af37] bg-gradient-to-r from-[#172554] via-[#1e3a8a] to-[#172554] px-4 py-3 text-sm font-black text-[#d4af37] shadow-2xl ring-2 ring-[#d4af37]/30 transition hover:-translate-y-1 hover:shadow-[#d4af37]/30 sm:hidden"
          aria-label="Rouvrir le formulaire"
        >
          <ChevronUp aria-hidden="true" className="size-5 text-[#d4af37]" />
          <span>{editingEvent ? 'Modifier l’événement' : 'Nouvel événement'}</span>
        </button>
      )}

      <form
        onSubmit={form.submit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="planning-event-form-title"
        className={[
          'flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden border border-[#d4af37]/60 bg-card shadow-2xl transition-all duration-300 sm:rounded-3xl',
          formMinimized ? 'hidden rounded-t-3xl sm:flex' : 'rounded-t-3xl',
        ].join(' ')}
      >
        <PlanningDialogHeader titleId="planning-event-form-title" title={title}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => form.setFormMinimized(true)}
              aria-label="Réduire le formulaire"
              title="Réduire"
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 transition hover:bg-white/20 disabled:opacity-50 sm:hidden"
            >
              <ChevronDown aria-hidden="true" className="size-5" />
            </button>
            <PlanningDialogCloseButton label="Fermer la fenêtre" onClick={form.close} disabled={saving} />
          </div>
        </PlanningDialogHeader>

        <div className="grid min-h-0 grid-cols-1 gap-3 overflow-y-auto p-4 text-[#172554] dark:text-amber-200 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-semibold">
            Type
            <select
              value={draft.type}
              onChange={(event) => {
                const type = event.target.value as PlanningEventFields['type']
                if (type === 'match' && !editingEvent) {
                  onSelectMatch(draft.date, draft.team === 'E2' ? 'E2' : 'E1')
                  return
                }
                updateDraft('type', type)
                updateDraft('tournamentFormat', type === 'tournament' ? draft.tournamentFormat : '')
                updateDraft('endDate', type === 'tournament'
                  ? draft.endDate || draft.date
                  : getEventEndDate(draft.date, type, draft.startTime, draft.endTime))
              }}
              className={EVENT_FORM_INPUT_CLASS}
            >
              <option value="training">Entraînement</option>
              <option value="match">Match</option>
              <option value="tournament">Tournoi</option>
              <option value="meeting">Réunion</option>
              <option value="cohesion">Journée de cohésion</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Titre
            <input
              required
              maxLength={100}
              value={draft.title}
              onChange={(event) => updateDraft('title', event.target.value)}
              placeholder="Ex. Match contre l’ES..."
              className={EVENT_FORM_INPUT_CLASS}
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Équipe
            <select
              value={draft.team}
              onChange={(event) => updateDraft('team', event.target.value as PlanningEventFields['team'])}
              className={EVENT_FORM_INPUT_CLASS}
            >
              <option value="E1">Équipe 1</option>
              <option value="E2">Équipe 2</option>
              <option value="both">Groupe U11</option>
              <option value="educators">Éducateurs</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            {draft.type === 'tournament' ? 'Date de début' : 'Date'}
            <input
              required
              type="date"
              value={draft.date}
              disabled={editingSeries}
              onChange={(event) => {
                const date = event.target.value
                const endDate = date && draft.type === 'tournament' && draft.endDate >= date
                  ? draft.endDate
                  : getEventEndDate(date, draft.type, draft.startTime, draft.endTime)
                updateDraft('date', date)
                updateDraft('endDate', endDate)
                if (date) {
                  const minDate = addDays(date, 7)
                  const maxDate = addDays(date, MAX_WEEKLY_RECURRENCE_EVENTS * 7 - 1)
                  form.setRepeatUntil((current) =>
                    current < minDate || current > maxDate ? addDays(date, 28) : current,
                  )
                }
              }}
              className={EVENT_FORM_INPUT_CLASS}
            />
            {editingSeries && (
              <span className="text-xs font-normal text-muted-foreground">
                Le jour et la date de chaque occurrence restent inchangés.
              </span>
            )}
          </label>
          {draft.type === 'tournament' && (
            <label className="grid gap-1 text-sm font-semibold">
              Format du tournoi
              <select
                required
                value={draft.tournamentFormat}
                onChange={(event) => updateDraft('tournamentFormat', event.target.value as PlanningEventFields['tournamentFormat'])}
                className={EVENT_FORM_INPUT_CLASS}
              >
                <option value="">Choisir un format</option>
                <option value="futsal">Futsal</option>
                <option value="football8">Foot à 8 extérieur</option>
              </select>
            </label>
          )}
          {draft.type === 'tournament' && (
            <label className="grid gap-1 text-sm font-semibold">
              Date de fin
              <input
                required
                type="date"
                min={draft.date || undefined}
                value={draft.endDate}
                onChange={(event) => updateDraft('endDate', event.target.value)}
                className={EVENT_FORM_INPUT_CLASS}
              />
            </label>
          )}
          {!editingEvent && (
            <fieldset className="grid gap-3 rounded-xl border border-border bg-muted/20 p-3 sm:col-span-2">
              <legend className="px-1 text-sm font-bold">Récurrence</legend>
              <label className="flex min-h-8 items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={repeatWeekly}
                  onChange={(event) => {
                    const checked = event.target.checked
                    form.setRepeatWeekly(checked)
                    if (checked && draft.date && repeatUntil < addDays(draft.date, 7)) {
                      form.setRepeatUntil(addDays(draft.date, 28))
                    }
                  }}
                  className="size-4 accent-primary"
                />
                {draft.date ? `Répéter chaque ${formatWeekday(draft.date)}` : 'Répéter chaque semaine'}
              </label>
              {repeatWeekly && (
                <div className="grid gap-1">
                  <label htmlFor="planning-recurrence-end" className="text-sm font-semibold">
                    Jusqu’au (inclus)
                  </label>
                  <input
                    id="planning-recurrence-end"
                    required
                    type="date"
                    min={draft.date ? addDays(draft.date, 7) : undefined}
                    max={draft.date
                      ? addDays(draft.date, MAX_WEEKLY_RECURRENCE_EVENTS * 7 - 1)
                      : undefined}
                    value={repeatUntil}
                    onChange={(event) => form.setRepeatUntil(event.target.value)}
                    className={EVENT_FORM_INPUT_CLASS}
                  />
                  <p className="text-xs text-muted-foreground">
                    Le même jour et les mêmes horaires seront repris chaque semaine. Chaque occurrence reste modifiable séparément (52 maximum).
                  </p>
                </div>
              )}
            </fieldset>
          )}
          <label className="grid gap-1 text-sm font-semibold">
            Heure de rendez-vous <span className="font-normal text-muted-foreground">(facultative)</span>
            <input
              type="time"
              value={draft.meetingTime}
              onChange={(event) => updateDraft('meetingTime', event.target.value)}
              className={EVENT_FORM_INPUT_CLASS}
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Début
            <input
              required
              type="time"
              value={draft.startTime}
              onChange={(event) => {
                const startTime = event.target.value
                updateDraft('startTime', startTime)
                if (draft.type !== 'tournament') {
                  updateDraft('endDate', getEventEndDate(draft.date, draft.type, startTime, draft.endTime))
                }
              }}
              className={EVENT_FORM_INPUT_CLASS}
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Fin
            <input
              required
              type="time"
              value={draft.endTime}
              onChange={(event) => {
                const endTime = event.target.value
                updateDraft('endTime', endTime)
                if (draft.type !== 'tournament') {
                  updateDraft('endDate', getEventEndDate(draft.date, draft.type, draft.startTime, endTime))
                }
              }}
              className={EVENT_FORM_INPUT_CLASS}
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold sm:col-span-2">
            Lieu
            <input
              required
              maxLength={160}
              value={draft.location}
              onChange={(event) => updateDraft('location', event.target.value)}
              placeholder="Stade, adresse…"
              className={EVENT_FORM_INPUT_CLASS}
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Statut
            <select
              value={draft.status}
              onChange={(event) => updateDraft('status', event.target.value as PlanningEventFields['status'])}
              className={EVENT_FORM_INPUT_CLASS}
            >
              <option value="confirmed">Confirmé</option>
              <option value="postponed">Reporté</option>
              <option value="cancelled">Annulé</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold sm:col-span-2">
            Consignes <span className="font-normal text-muted-foreground">(facultatives)</span>
            <textarea
              maxLength={600}
              rows={3}
              value={draft.notes}
              onChange={(event) => updateDraft('notes', event.target.value)}
              className="min-h-20 w-full rounded-lg border border-[#d4af37]/60 bg-background px-3 py-2 text-sm font-normal text-foreground outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
            />
          </label>
          {saveError && <p role="alert" className="text-xs font-semibold text-destructive sm:col-span-2">{saveError}</p>}
        </div>
        <footer className="flex shrink-0 gap-2 border-t border-[#172554]/10 dark:border-amber-400/20 bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={form.close}
            disabled={saving}
            className="min-h-11 flex-1 rounded-xl border border-[#172554]/15 dark:border-amber-400/30 px-4 text-sm font-bold text-[#172554] dark:text-amber-200 disabled:opacity-50"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-11 flex-[1.5] items-center justify-center gap-2 rounded-xl bg-[#172554] px-4 text-sm font-black text-white shadow-md transition hover:bg-blue-900 disabled:opacity-50"
          >
            <Save aria-hidden="true" className="size-4 text-[#d4af37]" />
            {saving
              ? 'Enregistrement…'
              : editingSeries
                ? 'Enregistrer toute la série'
                : editingEvent
                  ? 'Enregistrer'
                  : 'Ajouter au planning'}
          </button>
        </footer>
      </form>
    </div>
  )
}
