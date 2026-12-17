'use client'

import { createPortal } from 'react-dom'
import { Save, X } from 'lucide-react'
import { LivePlayerPickerField, type LivePlayerPickerOption } from '@/components/live-player-picker'

type GoalEntryProps = {
  currentMatchMinute: number
  minuteValue: string | number
  saving: boolean
  scorerNumber: string
  assistNumber: string
  activePlayerOptions: LivePlayerPickerOption[]
  assistPlayerOptions: LivePlayerPickerOption[]
  onMinuteChange: (minute: string) => void
  onScorerChange: (number: string) => void
  onAssistChange: (number: string) => void
}

/** Saisie d'un but sur grand écran. */
export function LiveGoalEntrySection({
  currentMatchMinute,
  minuteValue,
  saving,
  scorerNumber,
  assistNumber,
  activePlayerOptions,
  assistPlayerOptions,
  onMinuteChange,
  onScorerChange,
  onAssistChange,
  onAddGoal,
}: GoalEntryProps & { onAddGoal: (side: 'for' | 'against') => void }) {
  return (
    <section className="hidden rounded-2xl border border-white/10 bg-white/[0.05] p-4 sm:block">
    <div className="mb-3 flex items-center justify-between gap-3">
      <h3 className="font-black">Ajouter un but</h3>
      <label className="flex items-center gap-2 text-xs font-bold text-white/70">
        Minute
        <input
          type="number"
          min={1}
          max={currentMatchMinute}
          value={minuteValue}
          onChange={(event) => onMinuteChange(event.target.value)}
          className="h-9 w-16 rounded-lg border border-white/15 bg-[#101c41] px-2 text-center text-sm text-white"
        />
      </label>
    </div>
    <div className="grid gap-2 sm:grid-cols-2">
      <LivePlayerPickerField
        label="Buteur ESG (facultatif)"
        dialogTitle="Choisir le buteur"
        dialogSubtitle={`${activePlayerOptions.length} joueur${activePlayerOptions.length > 1 ? 's' : ''} sur le terrain`}
        emptyLabel="Choisir le buteur"
        emptyOptionLabel="Non renseigné (buteur inconnu)"
        value={scorerNumber}
        options={activePlayerOptions}
        disabled={saving}
        onChange={onScorerChange}
      />
      <LivePlayerPickerField
        label="Passeur (facultatif)"
        dialogTitle="Choisir le passeur"
        dialogSubtitle={`${assistPlayerOptions.length} joueur${assistPlayerOptions.length > 1 ? 's' : ''} sur le terrain`}
        emptyLabel="Sans passe décisive"
        value={assistNumber}
        options={assistPlayerOptions}
        disabled={saving}
        onChange={onAssistChange}
      />
    </div>
    <div className="mt-3 grid grid-cols-2 gap-2">
      <button type="button" disabled={saving} onClick={() => onAddGoal('for')} className="min-h-11 rounded-xl bg-emerald-400 px-3 text-sm font-black text-emerald-950 disabled:opacity-50">+ But ESG</button>
      <button type="button" disabled={saving} onClick={() => onAddGoal('against')} className="min-h-11 rounded-xl bg-rose-400/15 px-3 text-sm font-black text-rose-100 disabled:opacity-50">+ But adverse</button>
    </div>
    </section>
  )
}

/** Saisie d'un but ESG sur téléphone, en plein écran. */
export function LiveMobileGoalDialog({
  currentMatchMinute,
  minuteValue,
  saving,
  scorerNumber,
  assistNumber,
  activePlayerOptions,
  assistPlayerOptions,
  onMinuteChange,
  onScorerChange,
  onAssistChange,
  onClose,
  onSave,
}: GoalEntryProps & { onClose: () => void; onSave: () => void }) {
  return createPortal(
  <div
    role="dialog"
    aria-modal="true"
    aria-label="Ajouter un but ESG"
    onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose()
    }}
    className="fixed inset-0 z-[150] flex items-end justify-center bg-[#07102a]/80 p-2 backdrop-blur-sm sm:hidden"
  >
    <section className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-3xl border-2 border-white/15 bg-[#101c41] text-white shadow-2xl">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#14234e] px-4 py-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-300">But ESG</p>
          <h3 className="mt-1 text-xl font-black">Ajouter un but</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          aria-label="Fermer"
          className="grid size-11 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-50"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <label className="flex items-center gap-3 text-sm font-black text-white/80">
          Minute
          <input
            type="number"
            min={1}
            max={currentMatchMinute}
            value={minuteValue}
            onChange={(event) => onMinuteChange(event.target.value)}
            disabled={saving}
            className="h-12 w-20 rounded-xl border border-white/15 bg-[#09142f] px-3 text-center text-base font-black text-white"
          />
        </label>

        <LivePlayerPickerField
          label="Buteur ESG"
          dialogTitle="Choisir le buteur"
          dialogSubtitle={`${activePlayerOptions.length} joueur${activePlayerOptions.length > 1 ? 's' : ''} sur le terrain`}
          emptyLabel="Choisir le buteur"
          emptyOptionLabel="Buteur inconnu"
          value={scorerNumber}
          options={activePlayerOptions}
          disabled={saving}
          onChange={onScorerChange}
        />
        <LivePlayerPickerField
          label="Passeur décisif"
          dialogTitle="Choisir le passeur"
          dialogSubtitle={`${assistPlayerOptions.length} joueur${assistPlayerOptions.length > 1 ? 's' : ''} disponible${assistPlayerOptions.length > 1 ? 's' : ''}`}
          emptyLabel="Sans passe décisive"
          value={assistNumber}
          options={assistPlayerOptions}
          disabled={saving}
          onChange={onAssistChange}
        />
      </div>

      <footer className="shrink-0 border-t border-white/10 bg-[#14234e] p-3">
        <button
          type="button"
          disabled={saving}
          onClick={onSave}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 text-base font-black text-emerald-950 shadow-lg disabled:opacity-50"
        >
          <Save aria-hidden="true" className="size-5" />
          Enregistrer le but
        </button>
      </footer>
    </section>
  </div>,
    document.body,
  )
}
